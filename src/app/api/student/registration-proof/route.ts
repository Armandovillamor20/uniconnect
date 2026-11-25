import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { extractMemo } from '@/lib/memo-extraction'

const maxBytes = 8 * 1024 * 1024

export function OPTIONS() {
  return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  } })
}

export async function GET() {
  const user = await getAuthUser()
  if (user?.role !== 'STUDENT') return Response.json({ error: 'Student access required' }, { status: 403 })
  const proof = await db.registrationProof.findUnique({
    where: { studentId: user.id }, select: { submittedAt: true },
  })
  return Response.json({ verified: user.verified, submittedAt: proof?.submittedAt ?? null }, {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

export async function PUT(req: Request) {
  const user = await getAuthUser()
  if (user?.role !== 'STUDENT') return Response.json({ error: 'Student access required' }, { status: 403 })
  if (req.headers.get('content-type') !== 'image/jpeg' || !req.body) {
    return Response.json({ error: 'Upload a JPEG photo of your COR' }, { status: 415 })
  }

  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > maxBytes) {
      await reader.cancel()
      return Response.json({ error: 'The JPEG must be 8 MB or smaller' }, { status: 413 })
    }
    chunks.push(value)
  }

  let jpeg: Buffer
  try {
    const image = sharp(Buffer.concat(chunks), { limitInputPixels: 45_000_000 })
    if ((await image.metadata()).format !== 'jpeg') throw new Error('JPEG required')
    jpeg = await image.rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
  } catch {
    return Response.json({ error: 'Choose a readable JPEG photo (.jpg or .jpeg)' }, { status: 400 })
  }

  if (!user.studentId?.trim()) return Response.json({ error: 'Your profile needs a student ID' }, { status: 400 })

  const campusId = user.studentId.trim().toUpperCase()
  let text: string
  try {
    const result = await extractMemo(jpeg, 'jpg')
    text = (result.text ?? '').normalize('NFKC').toUpperCase().replace(/[‐‑–—]/g, '-').replace(/[ \t]*-[ \t]*/g, '-')
  } catch {
    return Response.json({ error: 'Text recognition is temporarily unavailable. Please try again.' }, { status: 503 })
  }
  if (!/\bCERTIFICATE\s+OF\s+REGISTRATION\b/.test(text) || !text.split(/[^A-Z0-9-]+/).includes(campusId)) {
    return Response.json({ error: 'Could not match the COR heading and your student ID. Upload a clear photo showing both.' }, { status: 422 })
  }
  try {
    const proof = await db.$transaction(async tx => {
      await tx.user.update({
        where: { id: user.id }, data: { verified: true, verifiedStudentId: campusId },
      })
      const data = { revision: randomUUID(), jpeg: new Uint8Array(jpeg), submittedAt: new Date() }
      return tx.registrationProof.upsert({
        where: { studentId: user.id }, create: { studentId: user.id, ...data }, update: data,
        select: { submittedAt: true },
      })
    })
    return Response.json({ verified: true, submittedAt: proof.submittedAt })
  } catch (error) {
    if ((error as {code?: string}).code === 'P2002') return Response.json({ error: 'Another verified account already uses this student ID.' }, { status: 409 })
    throw error
  }
}
