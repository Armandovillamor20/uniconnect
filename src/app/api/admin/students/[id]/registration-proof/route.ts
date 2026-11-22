import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { parseId } from '@/lib/ids'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthUser()
  if (!actor || !['ADMIN', 'SUPER_ADMIN'].includes(actor.role)) return new Response(null, { status: 403 })
  const id = parseId((await params).id)
  const revision = new URL(req.url).searchParams.get('revision')
  if (id === null || !revision) return new Response(null, { status: 400 })
  const proof = await db.registrationProof.findFirst({
    where: { studentId: id, revision, student: { role: 'STUDENT' } }, select: { jpeg: true },
  })
  if (!proof) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(proof.jpeg), { headers: {
    'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } })
}
