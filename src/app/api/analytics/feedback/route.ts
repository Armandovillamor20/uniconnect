import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { parseId } from '@/lib/ids'

export async function GET(req: Request) {
  const user = await getAuthUser()
  if (!user || !['SUPER_ADMIN', 'ADMIN', 'OFFICE'].includes(user.role)) {
    return Response.json({ error: 'Staff access required' }, { status: 403 })
  }
  const params = new URL(req.url).searchParams
  const type = params.get('type')
  const before = parseId(params.get('before'))
  if ((type !== null && type !== 'COMMENT' && type !== 'REACTION') || (params.has('before') && before === null)) {
    return Response.json({ error: 'Invalid feedback filter' }, { status: 400 })
  }
  const rows = await db.feedback.findMany({
    where: { ...(type && { type }), ...(before && { id: { lt: before } }) },
    orderBy: { id: 'desc' }, take: 51,
    select: { id: true, type: true, comment: true, reaction: true, createdAt: true,
      user: { select: { name: true } }, announcement: { select: { title: true } } },
  })
  const items = rows.slice(0, 50)
  return Response.json({ items, next: rows.length > items.length ? items[items.length - 1].id : null })
}
