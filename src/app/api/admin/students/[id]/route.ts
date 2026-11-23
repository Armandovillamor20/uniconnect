import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { parseId } from '@/lib/ids'

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthUser()
  if (!actor || !['ADMIN', 'SUPER_ADMIN'].includes(actor.role)) {
    return Response.json({ error: 'Admin access required' }, { status: 403 })
  }
  const id = parseId((await params).id)
  if (id === null) return Response.json({ error: 'Invalid student account ID' }, { status: 400 })

  try {
    const result = await db.user.deleteMany({ where: { id, role: 'STUDENT' } })
    if (!result.count) return Response.json({ error: 'Student account not found' }, { status: 404 })
    return new Response(null, { status: 204 })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2003') {
      return Response.json({ error: 'This account still owns records that prevent deletion.' }, { status: 409 })
    }
    console.error('Student deletion failed:', error)
    return Response.json({ error: 'Unable to delete student account' }, { status: 500 })
  }
}
