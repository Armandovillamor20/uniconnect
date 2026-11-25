import path from 'node:path'
import { access, readFile } from 'node:fs/promises'
import { db } from '@/lib/db'

export function privateUploadDir() {
  if (process.env.UNICONNECT_UPLOAD_DIR) return path.resolve(process.env.UNICONNECT_UPLOAD_DIR)
  const cwd = process.cwd()
  const standalone = path.join('.next', 'standalone')
  const project = cwd.endsWith(path.sep + standalone) ? path.resolve(/* turbopackIgnore: true */ cwd, '..', '..') : cwd
  return path.join(project, 'storage', 'uploads')
}

function uploadPaths(url: string) {
  const name = /^\/uploads\/([\w-][\w.-]*)$/.exec(url)?.[1]
  if (!name) return []
  return [privateUploadDir(), path.join(process.cwd(), 'public', 'uploads')].map(root =>
    path.join(/* turbopackIgnore: true */ root, name))
}

export async function hasStoredMemo(url: string) {
  for (const file of uploadPaths(url)) {
    try { await access(file); return true }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }
  return false
}

export async function readStoredMemo(document: { id: number; fileUrl: string }) {
  for (const file of uploadPaths(document.fileUrl)) {
    try { return await readFile(file) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }
  const backup = await db.documentBackup.findUnique({ where: {documentId: document.id}, select: {bytes: true} })
  return backup ? Buffer.from(backup.bytes) : null
}
