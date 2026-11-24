import { publish, publicationTransactionOptions } from '@/lib/publication'
import { canRead } from '@/lib/audience'
import { parseId } from '@/lib/ids'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { processAnnouncement, announcementAIError } from '@/lib/ai'

// GET /api/announcements/[id]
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
  const announcement = await db.announcement.findUnique({
    where: { id },
    include: {
      category: true,
      author: { select: { id: true, name: true, officeName: true } },
      document: true,
      feedbacks: {
        include: { user: { select: { id: true, name: true, program: true, yearLevel: true } } },
        orderBy: { createdAt: 'desc' },
      },
      _count: { select: { views: true, feedbacks: true } },
    },
  })
  if (!announcement || !canRead(announcement, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  // If student, record a view
  if (user.role === 'STUDENT') {
    try {
      await db.announcementView.upsert({
        where: { announcementId_userId: { announcementId: id, userId: user.id } },
        update: {},
        create: { announcementId: id, userId: user.id },
      })
    } catch {}
  }
  return NextResponse.json({ announcement })
}

// PATCH /api/announcements/[id]  (Admin only)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  const body = await req.json()
  for (const field of ['categoryId', 'documentId']) {
    if (body[field] != null && parseId(body[field]) === null) return NextResponse.json({ error: `Invalid ${field}` }, { status: 400 })
    if (body[field] != null) body[field] = parseId(body[field])
  }
  const existing = await db.announcement.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  // Regenerate AI if content changed
  let aiSummary = existing.aiSummary
  let aiKeywords = existing.aiKeywords
  let aiCategorySuggestion = existing.aiCategorySuggestion
  const newContent = body.content ?? existing.content
  const newTitle = body.title ?? existing.title
  if ((body.content || body.title) && body.regenerateAI !== false) {
    try {
      const ai = await processAnnouncement(newTitle, newContent)
      aiSummary = ai.summary
      aiKeywords = ai.keywords.join(', ')
      aiCategorySuggestion = ai.suggestedCategory
    } catch (error) {
      console.error('AI processing failed:', error)
      if (body.regenerateAI === true) {
        return NextResponse.json({ error: announcementAIError(error) }, { status: 503 })
      }
    }
  }

  const status = body.status ?? existing.status
  const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : existing.scheduledAt
  if (!['DRAFT','PUBLISHED','SCHEDULED','ARCHIVED'].includes(status) || (status === 'SCHEDULED' && !Number.isFinite(scheduledAt?.getTime()))) {
    return NextResponse.json({ error: 'Invalid publication status or schedule' }, { status: 400 })
  }
  const updated = await db.$transaction(async tx => {
    const changed = await tx.announcement.updateMany({
      where: { id, updatedAt: existing.updatedAt },
      data: {
        title: body.title ?? existing.title,
        content: body.content ?? existing.content,
        aiSummary,
        aiKeywords,
        aiCategorySuggestion,
        categoryId: body.categoryId ?? existing.categoryId,
        targetPrograms: body.targetPrograms === undefined ? existing.targetPrograms : body.targetPrograms || null,
        targetYearLevels: body.targetYearLevels === undefined ? existing.targetYearLevels : body.targetYearLevels || null,
        targetDepartments: body.targetDepartments === undefined ? existing.targetDepartments : body.targetDepartments || null,
        status: body.status ?? existing.status,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : existing.scheduledAt,
        publishingOffice: body.publishingOffice ?? existing.publishingOffice,
        documentId: body.documentId !== undefined ? body.documentId : existing.documentId,
      },
    })
    if (!changed.count) return null
    if (status === 'PUBLISHED') await publish(tx, id)
    return tx.announcement.findUniqueOrThrow({ where: { id }, include: { category: true, document: true } })
  }, publicationTransactionOptions)
  if (!updated) return NextResponse.json({ error: 'Announcement changed. Refresh and try again.' }, { status: 409 })
  return NextResponse.json({ announcement: updated })
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  await db.announcement.delete({ where: { id } })
  return NextResponse.json({ success: true })
}

