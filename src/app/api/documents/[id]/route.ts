import { privateUploadDir } from '@/lib/upload-storage'
import { parseId } from '@/lib/ids'
import { NextResponse } from 'next/server'
import { readFile, unlink } from 'fs/promises'
import { extractMemo } from '@/lib/memo-extraction'
import path from 'path'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

export const runtime = 'nodejs'

// Older library uploads may predate text recognition.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser()
  if (!user || !['SUPER_ADMIN', 'ADMIN', 'OFFICE'].includes(user.role)) return NextResponse.json({ error: 'Staff access required' }, { status: 403 })
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  const document = await db.document.findUnique({ where: { id } })
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 })
  const filename = /^\/uploads\/([\w.-]+)$/.exec(document.fileUrl)?.[1]
  if (!filename || filename === '.' || filename === '..') return NextResponse.json({ error: 'File unavailable' }, { status: 404 })
  for (const root of [privateUploadDir(), path.join(process.cwd(), 'public', 'uploads')]) {
    try {
      const buffer = await readFile(path.join(/* turbopackIgnore: true */ root, filename))
      const result = await extractMemo(buffer, document.fileType)
      if (result.text) await db.document.update({ where: { id }, data: { extractedText: result.text } })
      return NextResponse.json({ extractedText: result.text, warning: result.warning })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return NextResponse.json({ error: 'Could not read the stored memo. Enter its text manually.' }, { status: 422 })
    }
  }
  return NextResponse.json({ error: 'The stored file is unavailable. Upload the original memo again.' }, { status: 404 })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  try {
    const document = await db.document.findUnique({ where: { id } })
    if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

    // The document relation is nullable; deleting it detaches linked announcements.
    await db.document.delete({ where: { id } })

    const filename = document.fileUrl.match(/^\/uploads\/([a-zA-Z0-9._-]+)$/)?.[1]
    if (!filename || filename === '.' || filename === '..') {
      return NextResponse.json({ warning: 'Document removed, but its file could not be safely removed from storage.' })
    }
    // Older records may point to the same file; do not remove a file still in use.
    if (await db.document.count({ where: { fileUrl: document.fileUrl } })) {
      return NextResponse.json({ success: true })
    }
    try {
      for (const root of [privateUploadDir(), path.join(process.cwd(), 'public', 'uploads')]) {
        try { await unlink(path.join(/* turbopackIgnore: true */ root, filename)) }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error('Could not remove document file:', error)
        return NextResponse.json({ warning: 'Document removed, but its file could not be removed from storage.' })
      }
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Could not delete document:', error)
    return NextResponse.json({ error: 'Could not delete document' }, { status: 500 })
  }
}
