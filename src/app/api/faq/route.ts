import { canRead } from '@/lib/audience'
import { bestPassage, searchTerms, type Passage } from '@/lib/passages'
import { parseId } from '@/lib/ids'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { faqChat } from '@/lib/ai'
import { rerankByMeaning } from '@/lib/semantic-retrieval'
import { moderateLanguage, moderationMessage } from '@/lib/moderation'

// Keep the same endpoints and JSON response shape expected by Flutter.
export async function GET(req: Request) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const rawSessionId = new URL(req.url).searchParams.get('sessionId')
  const sessionId = rawSessionId ? parseId(rawSessionId) : null
  if (rawSessionId && sessionId === null) return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 })
  if (sessionId) {
    const session = await db.faqSession.findUnique({ where: { id: sessionId } })
    if (!session || session.userId !== user.id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    let messages = JSON.parse(session.messages)
    if (user.role === 'STUDENT') {
      const ids: number[] = [...new Set<number>(messages.flatMap((m: { citations?: { announcementId: number }[] }) =>
        (m.citations ?? []).map(c => c.announcementId)))]
      const rows = await db.announcement.findMany({ where: { id: { in: ids } } })
      const visible = new Set(rows.filter(a => canRead(a, user)).map(a => a.id))
      messages = messages.map((m: { role: string; sources?: string[]; citations?: { announcementId: number }[] }) => {
        if (m.role !== 'assistant' || (!m.sources?.length && !m.citations?.length)) return m
        if (m.citations?.length && m.citations.every(c => visible.has(c.announcementId))) return m
        return { role: 'assistant', content: 'This source is no longer available.', sources: [] }
      })
    }
    return NextResponse.json({ session: { ...session, messages: JSON.stringify(messages) }, messages })
  }
  const sessions = await db.faqSession.findMany({ where: { userId: user.id }, orderBy: { updatedAt: 'desc' },
    select: { id: true, title: true, createdAt: true, updatedAt: true } })
  return NextResponse.json({ sessions })
}

export async function POST(req: Request) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const payload = await req.json()
    const question = typeof payload.question === 'string' ? payload.question.trim() : ''
    const sessionId = payload.sessionId == null ? null : parseId(payload.sessionId)
    if (payload.sessionId != null && sessionId === null) return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 })
    if (!question || question.length > 1000) return NextResponse.json({ error: 'Question must be 1-1000 characters' }, { status: 400 })

    if (await moderateLanguage(question)) return NextResponse.json({ error: moderationMessage, code: 'LANGUAGE_MODERATION' }, { status: 400 })

    let session = sessionId ? await db.faqSession.findFirst({ where: { id: sessionId, userId: user.id } }) : null
    const history: {role:string;content:string}[] = session ? JSON.parse(session.messages) : []
    if (!session) session = await db.faqSession.create({
      data: { userId: user.id, title: question.slice(0,50), messages: '[]' },
    })

    if (/^(hi|hello|hey)[\s!.,?]*$/i.test(question)) {
      const answer = "Hi! I'm UniBot, your university assistant. I can answer questions using official university documents and announcements. Ask me about enrollment, schedules, requirements, or deadlines."
      const updatedMessages = [...history, { role: 'user', content: question }, { role: 'assistant', content: answer, sources: [] }]
      await db.faqSession.update({ where: { id: session.id }, data: { messages: JSON.stringify(updatedMessages) } })
      return NextResponse.json({ sessionId: session.id, answer, sources: [], redirected: false })
    }

    const keywords = searchTerms(question)
    let candidates: Passage[] = []
    let lastId = 0
    while (keywords.length) {
      const batch = await db.announcement.findMany({
        where: { status: 'PUBLISHED', id: { gt: lastId } }, orderBy: { id: 'asc' }, take: 50,
        select: { id: true, status: true, title: true, content: true, targetPrograms: true,
          targetDepartments: true, targetYearLevels: true, publishedAt: true,
          document: { select: { fileName: true, extractedText: true } } },
      })
      for (const a of batch) {
        if (!canRead(a, user)) continue
        const label = a.title + ' (' + (a.publishedAt?.toISOString().slice(0, 10) ?? 'undated') + ')'
        const items = [bestPassage(a.id, label, a.content, keywords)]
        if (a.document?.extractedText) items.push(bestPassage(a.id, a.document.fileName, a.document.extractedText, keywords))
        candidates.push(...items.filter((p): p is Passage => p !== null))
      }
      candidates = candidates.sort((a,b) => b.score - a.score || b.announcementId - a.announcementId).slice(0, 8)
      if (batch.length < 50) break
      lastId = batch[batch.length - 1].id
    }

    const ranked = (await rerankByMeaning(question, candidates, p => p.label + ' ' + p.excerpt)).slice(0, 4)
    const sources = ranked.map((p, i) => (i + 1) + '. ' + p.label)
    const context = { sources, text: ranked.map((p,i) => sources[i] + '\n' + p.excerpt).join('\n\n') }
    const { answer, sources: citedSources, redirected } = await faqChat(question, context, history.filter(m => m.role === 'user'))
    const citations = ranked.flatMap((p,i) => citedSources.includes(sources[i]) ? [{ label: sources[i], excerpt: p.excerpt, announcementId: p.announcementId }] : [])
    const updatedMessages = [...history, { role: 'user', content: question }, { role: 'assistant', content: answer, sources: citedSources, citations }]
    await db.faqSession.update({ where: { id: session.id },
      data: { messages: JSON.stringify(updatedMessages), title: history.length === 0 ? question.slice(0,50) : session.title } })
    return NextResponse.json({ sessionId: session.id, answer, sources: citedSources, citations, redirected })
  } catch (error) {
    console.error('FAQ error:', error)
    return NextResponse.json({ error: 'Unable to process UniBot question. Check backend logs.' }, { status: 500 })
  }
}
