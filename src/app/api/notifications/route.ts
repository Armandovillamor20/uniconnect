import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { canRead } from '@/lib/audience'
import { parseId } from '@/lib/ids'

const fields = { id: true, title: true, status: true, targetPrograms: true, targetYearLevels: true, targetDepartments: true } as const

export async function GET() {
  const user = await getAuthUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const rows = await db.notification.findMany({ where: { userId: user.id, channel: 'IN_APP' },
    select: { id: true, readAt: true, createdAt: true, announcement: { select: fields } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })
  return Response.json({ notifications: rows.filter(row => canRead(row.announcement, user)).map(row => ({
    id: row.id, title: row.announcement.title, announcementId: row.announcement.id, readAt: row.readAt, createdAt: row.createdAt,
  })) })
}

export async function PATCH(req: Request) {
  const user = await getAuthUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const id = parseId((await req.json()).id)
  if (id === null) return Response.json({ error: 'Invalid ID' }, { status: 400 })
  const where = { id, userId: user.id, channel: 'IN_APP' }
  const row = await db.notification.findFirst({ where, select: { announcement: { select: fields } } })
  if (!row || !canRead(row.announcement, user)) return Response.json({ error: 'Not found' }, { status: 404 })
  await db.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } })
  return Response.json({ success: true })
}
