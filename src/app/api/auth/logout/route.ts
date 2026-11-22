import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

export async function POST() {
  const user = await getAuthUser()
  if (user) await db.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } })
  return Response.json({ success: true })
}
