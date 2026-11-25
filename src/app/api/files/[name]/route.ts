import { privateUploadDir } from '@/lib/upload-storage'
import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { canRead } from '@/lib/audience'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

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
  for (const root of [privateUploadDir(), path.join(process.cwd(), 'public', 'uploads')]) {
    try {
      const bytes = await readFile(path.join(/* turbopackIgnore: true */ root, name))
      return attachment(bytes)
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }
  const backup = await db.documentBackup.findUnique({ where: { documentId: document.id }, select: {bytes: true} })
  return backup ? attachment(backup.bytes) : new Response(null, { status: 404 })
}
