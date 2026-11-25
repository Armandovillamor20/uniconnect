import { readStoredMemo } from '@/lib/upload-storage'
import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { canRead } from '@/lib/audience'

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const user = await getAuthUser()
  if (!user) return new Response(null, { status: 401 })
  const { name } = await params
  if (!/^[\w-][\w.-]*$/.test(name)) return new Response(null, { status: 404 })
  const documents = await db.document.findMany({ where: { fileUrl: '/uploads/' + name }, include: { announcement: true } })
  const document = documents.find(d => canRead(d.announcement, user))
  if (!document) return new Response(null, { status: 404 })
  const attachment = (bytes: Uint8Array) => new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store',
    'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(document.fileName),
    'X-Content-Type-Options': 'nosniff',
  } })
  const bytes = await readStoredMemo(document)
  return bytes ? attachment(bytes) : new Response(null, { status: 404 })
}
