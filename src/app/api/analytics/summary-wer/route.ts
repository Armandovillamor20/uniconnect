import { createHash } from 'node:crypto'
import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { summaryEdits, summaryWords } from '@/lib/summary-wer'

async function isStaff() {
  const user = await getAuthUser()
  return user && ['ADMIN', 'SUPER_ADMIN', 'OFFICE'].includes(user.role)
}
const select = { id: true, title: true, content: true, documentId: true, aiSummary: true, summaryReview: true } as const
function version(a: {content: string; documentId: number | null; aiSummary: string | null}) {
  return createHash('sha256').update(JSON.stringify([a.documentId, a.content, a.aiSummary])).digest('hex')
}
const error = (message: string, status: number) => Response.json({error: message}, {status})

export async function GET() {
  if (!await isStaff()) return error('Staff access required', 403)
  const memos = await db.announcement.findMany({
    where: {documentId: {not: null}, aiSummary: {not: null}}, select, orderBy: {id: 'desc'},
  })
  let edits = 0, words = 0, reviewed = 0
  const items = memos.filter(a => a.aiSummary?.trim()).map(a => {
    const hash = version(a)
    const review = a.summaryReview
    const current = review?.versionHash === hash
    if (current && review) { edits += review.edits; words += review.referenceWords; reviewed++ }
    return {id: a.id, title: a.title, summary: a.aiSummary, version: hash, reference: review?.referenceText ?? '',
      sourceWords: summaryWords(a.content).length, summaryWords: summaryWords(a.aiSummary!).length,
      stale: Boolean(review && !current), edits: current ? review!.edits : null, words: current ? review!.referenceWords : null}
  })
  return Response.json({items, edits, words, reviewed}, {headers: {'Cache-Control': 'private, no-store'}})
}

export async function PUT(req: Request) {
  if (!await isStaff()) return error('Staff access required', 403)
  const input = await req.json().catch(() => null)
  if (!Number.isSafeInteger(input?.id) || typeof input.reference !== 'string' || input.reference.length > 12000 ||
      typeof input.previous !== 'string') return error('Invalid memo or reference summary', 400)
  const reference = input.reference.trim()
  const words = summaryWords(reference)
  if (!words.length || words.length > 2000) return error('Enter a reference summary of 1–2,000 words', 400)
  const a = await db.announcement.findUnique({where: {id: input.id}, select})
  if (!a?.documentId || !a.aiSummary?.trim()) return error('Memo summary unavailable', 404)
  const hash = version(a)
  if (input.version !== hash || input.previous !== (a.summaryReview?.referenceText ?? '')) return error('Memo or review changed. Reload Analytics and try again.', 409)
  const data = {referenceText: reference, versionHash: hash, edits: summaryEdits(words, summaryWords(a.aiSummary)), referenceWords: words.length}
  if (a.summaryReview) {
    const result = await db.summaryReview.updateMany({where: {announcementId: a.id, referenceText: input.previous, versionHash: a.summaryReview.versionHash}, data})
    if (!result.count) return error('Review changed. Reload Analytics and try again.', 409)
  } else {
    const result = await db.summaryReview.createMany({data: [{announcementId: a.id, ...data}], skipDuplicates: true})
    if (!result.count) return error('Review changed. Reload Analytics and try again.', 409)
  }
  return Response.json({saved: true})
}
