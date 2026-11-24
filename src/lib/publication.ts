import type { Prisma } from '@prisma/client'
import { db } from './db'
import { matchesAudience } from './audience'

export async function publish(tx: Prisma.TransactionClient, id: number) {
  const publishedAt = new Date()
  const claim = await tx.announcement.updateMany({
    where: { id, publishedAt: null, status: 'PUBLISHED' }, data: { publishedAt },
  })
  if (!claim.count) return
  const announcement = await tx.announcement.findUniqueOrThrow({ where: { id } })
  const students = await tx.user.findMany({ where: { role: 'STUDENT', isActive: true }, select: {
    id: true, role: true, verifiedStudentId: true, program: true, department: true, yearLevel: true,
  } })
  const recipients = students.filter(student => matchesAudience(announcement, { ...student, verified: !!student.verifiedStudentId }))
  if (recipients.length) await tx.notification.createMany({ data: recipients.map(student => ({
    announcementId: id, userId: student.id, channel: 'IN_APP', status: 'SENT',
    message: announcement.title, sentAt: publishedAt,
  })) })
  await tx.announcement.update({ where: { id }, data: { audienceSize: recipients.length } })
}

export async function publishDue() {
  const now = new Date()
  const due = await db.announcement.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }], select: { id: true }, take: 100 })
  for (const { id } of due) {
    await db.$transaction(async tx => {
      const changed = await tx.announcement.updateMany({ where: { id, status: 'SCHEDULED', scheduledAt: { lte: now } }, data: { status: 'PUBLISHED' } })
      if (changed.count) await publish(tx, id)
    })
  }
}
