import path from 'node:path'

export function privateUploadDir() {
  if (process.env.UNICONNECT_UPLOAD_DIR) return path.resolve(process.env.UNICONNECT_UPLOAD_DIR)
  const cwd = process.cwd()
  const standalone = path.join('.next', 'standalone')
  const project = cwd.endsWith(path.sep + standalone) ? path.resolve(/* turbopackIgnore: true */ cwd, '..', '..') : cwd
  return path.join(project, 'storage', 'uploads')
}
