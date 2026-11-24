import { NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const user = await getAuthUser()
  if (!user || !['SUPER_ADMIN', 'ADMIN'].includes(user.role)) return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  try {
    const students = await db.user.findMany({
      where: { role: 'STUDENT' },
      select: { isActive: true, id: true, name: true, email: true, studentId: true, verifiedStudentId: true, department: true, program: true, yearLevel: true, registrationProof: { select: { revision: true } } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
    return NextResponse.json({ students })
  } catch (error) {
    console.error('Student list error:', error)
    return NextResponse.json({ error: 'Unable to load students' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const actor = await getAuthUser()
  if (!actor || !['SUPER_ADMIN', 'ADMIN'].includes(actor.role)) return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  const { id, approve, revision } = await req.json()
  if (!Number.isSafeInteger(id) || typeof approve !== 'boolean') return NextResponse.json({ error: 'Invalid review' }, { status: 400 })
  const student = await db.user.findFirst({ where: { id, role: 'STUDENT' } })
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  const campusId = student.studentId?.trim().toUpperCase()
  if (approve && !campusId) return NextResponse.json({ error: 'Student ID required' }, { status: 400 })
  try {
    if (!approve) {
      await db.user.update({ where: { id }, data: { verified: false, verifiedStudentId: null } })
      return NextResponse.json({ verifiedStudentId: null })
    }
    if (typeof revision !== 'string' || !revision) {
      return NextResponse.json({ error: 'Review the current COR photo before approving' }, { status: 400 })
    }
    const approved = await db.$transaction(async tx => {
      // Acquire the same lock as the upload before checking which photo was reviewed.
      await tx.user.update({ where: { id }, data: { updatedAt: new Date() } })
      const proof = await tx.registrationProof.findUnique({ where: { studentId: id }, select: { revision: true } })
      if (proof?.revision !== revision) return false
      await tx.user.update({ where: { id }, data: { verified: true, verifiedStudentId: campusId } })
      return true
    })
    if (!approved) return NextResponse.json({ error: 'The COR photo changed. Refresh the list and review the latest photo.' }, { status: 409 })
    return NextResponse.json({ verifiedStudentId: approve ? campusId : null })
  } catch (error) {
    if ((error as {code?:string}).code === 'P2002') return NextResponse.json({ error: 'Another approved account uses this student ID' }, { status: 409 })
    throw error
  }
}
