import crypto from 'crypto'
import { parseId } from './ids'

import { promisify } from 'node:util'
const deriveKey = promisify(crypto.scrypt)
const deriveLegacy = promisify(crypto.pbkdf2)

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex')
  const key = await deriveKey(password, salt, 64) as Buffer
  return ['scrypt', salt, key.toString('hex')].join(':')
}

export async function verifyPassword(password: string, hash: string) {
  if (typeof password !== 'string') return false
  if (/^[a-f0-9]{128}$/.test(hash)) {
    const key = await deriveLegacy(password, 'uniconnect-static-salt-v1', 10000, 64, 'sha512')
    return crypto.timingSafeEqual(key, Buffer.from(hash, 'hex'))
  }
  const parts = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash)
  if (!parts) return false
  const key = await deriveKey(password, parts[1], 64) as Buffer
  return crypto.timingSafeEqual(key, Buffer.from(parts[2], 'hex'))
}

// Set AUTH_SECRET to a persistent, random value when running multiple instances.
const authGlobal = globalThis as typeof globalThis & { uniconnectTokenSecret?: string }
const tokenSecret = process.env.AUTH_SECRET || (authGlobal.uniconnectTokenSecret ??= crypto.randomBytes(32).toString('hex'))

export function generateToken(userId: number, version: number): string {
  const payload = Buffer.from(`${userId}.${version}.${Date.now()}.${crypto.randomBytes(16).toString('hex')}`).toString('base64url')
  const signature = crypto.createHmac('sha256', tokenSecret).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

export interface AuthUser {
  id: number
  email: string
  name: string
  role: string
  program?: string | null
  yearLevel?: string | null
  department?: string | null
  studentId?: string | null
  verified?: boolean
  officeName?: string | null
}

import { db } from './db'
import { headers } from 'next/headers'

export async function getAuthUser(): Promise<AuthUser | null> {
  const h = await headers()
  const auth = h.get('authorization') || h.get('Authorization')
  if (!auth) return null
  const token = auth.replace(/^Bearer\s+/i, '')
  try {
    const [payload, signature, extra] = token.split('.')
    if (!payload || !signature || extra) return null
    const expected = crypto.createHmac('sha256', tokenSecret).update(payload).digest()
    const received = Buffer.from(signature, 'base64url')
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null
    const decoded = Buffer.from(payload, 'base64url').toString('utf-8')
    const [rawId, version, issued, nonce] = decoded.split('.')
    const age = Date.now() - Number(issued)
    if (!nonce || !Number.isFinite(age) || age < 0 || age >= 7 * 86400000) return null
    const userId = parseId(rawId)
    if (userId === null) return null
    const user = await db.user.findUnique({ where: { id: userId } })
    if (!user || !user.isActive || String(user.sessionVersion) !== version) return null
    return {
      id: user.id,
      studentId: user.studentId,
      email: user.email,
      name: user.name,
      role: user.role,
      verified: !!user.verifiedStudentId,
      program: user.program,
      yearLevel: user.yearLevel,
      department: user.department,
      officeName: user.officeName,
    }
  } catch {
    return null
  }
}
