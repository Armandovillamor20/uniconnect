import { canRead } from '@/lib/audience'
import { parseId } from '@/lib/ids'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { analyzeSentiment } from '@/lib/ai'
import { moderateLanguage, moderationMessage } from '@/lib/moderation'

// GET feedback for an announcement
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement || !canRead(announcement, user)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const feedbacks = await db.feedback.findMany({
    where: { announcementId: id },
    include: { user: { select: { id: true, name: true, program: true, yearLevel: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json({ feedbacks })
}

// POST a comment or reaction
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement || !canRead(announcement, user)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (user.role === 'STUDENT' && !user.verified) {
    return NextResponse.json({ error: 'Campus verification is required to comment or react.' }, { status: 403 })
  }

  const body = await req.json()
  const { type, reaction, comment } = body

  if (!type || !['COMMENT', 'REACTION'].includes(type)) {
    return NextResponse.json({ error: 'Invalid feedback type' }, { status: 400 })
  }

  if (type === 'COMMENT' && (typeof comment !== 'string' || !comment.trim())) {
    return NextResponse.json({ error: 'Please enter a comment.' }, { status: 400 })
  }
  if (type === 'COMMENT' && comment.length > 2000) {
    return NextResponse.json({ error: 'Comments must be 2,000 characters or fewer.' }, { status: 400 })
  }
  if (type === 'COMMENT' && await moderateLanguage(comment)) {
    return NextResponse.json({ error: moderationMessage, code: 'LANGUAGE_MODERATION' }, { status: 400 })
  }

  let sentiment: string | null = null
  if (type === 'COMMENT' && comment) {
    try {
      sentiment = await analyzeSentiment(comment)
    } catch {}
  }

  // For reactions, replace existing reaction by same user
  if (type === 'REACTION') {
    await db.feedback.deleteMany({
      where: { announcementId: id, userId: user.id, type: 'REACTION' },
    })
  }

  const feedback = await db.feedback.create({
    data: {
      type,
      reaction: reaction || null,
      comment: type === 'COMMENT' ? comment.trim() : null,
      announcementId: id,
      userId: user.id,
      sentiment,
    },
    include: { user: { select: { id: true, name: true, program: true, yearLevel: true } } },
  })
  return NextResponse.json({ feedback }, { status: 201 })
}
