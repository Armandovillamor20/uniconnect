import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { parseId } from '@/lib/ids'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthUser()
  if (!actor || !['ADMIN', 'SUPER_ADMIN'].includes(actor.role)) {
    return Response.json({ error: 'Admin access required' }, { status: 403 })
  }
  const id = parseId((await params).id)
  if (id === null) return Response.json({ error: 'Invalid student account ID' }, { status: 400 })

  const body = await req.json().catch(() => null)
  if (typeof body?.isActive !== 'boolean') return Response.json({ error: 'Choose active or inactive' }, { status: 400 })

  const { isActive } = body
  const where = { id, role: 'STUDENT' }
  const updated = await db.user.updateMany({
    where: { ...where, isActive: !isActive },
    data: { isActive, sessionVersion: { increment: 1 } },
  })
  if (!updated.count && !await db.user.findFirst({ where, select: { id: true } })) {
    return Response.json({ error: 'Student account not found' }, { status: 404 })
  }
  return Response.json({ isActive })
}
