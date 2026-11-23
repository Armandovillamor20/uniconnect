import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser, hashPassword } from '@/lib/auth'
import { colleges } from '@/lib/colleges'

export async function POST(req: Request) {
  const user = await getAuthUser()
  if (!user || user.role !== 'SUPER_ADMIN') return NextResponse.json({ error: 'Super admin access required' }, { status: 403 })
  try {
    const { name, email, password, role, officeName, department } = await req.json()
    if (role === 'ADMIN' && !colleges.includes(department)) {
      return NextResponse.json({ error: 'Choose a designated college for this administrator.' }, { status: 400 })
    }
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || password.length < 8 || !['ADMIN', 'OFFICE'].includes(role) || (role === 'OFFICE' && (typeof officeName !== 'string' || !officeName.trim()))) {
      return NextResponse.json({ error: 'Enter a name, valid email, password of at least 8 characters, and office name if applicable.' }, { status: 400 })
    }
    const normalizedEmail = email.trim().toLowerCase()
    if (await db.user.findUnique({ where: { email: normalizedEmail } })) return NextResponse.json({ error: 'Email already registered' }, { status: 409 })
    const account = await db.user.create({ data: { name: name.trim(), email: normalizedEmail, passwordHash: await hashPassword(password), role, officeName: role === 'OFFICE' ? officeName.trim() : null, department: role === 'ADMIN' ? department : null } })
    return NextResponse.json({ id: account.id, name: account.name, email: account.email, role: account.role, department: account.department }, { status: 201 })
  } catch (error) {
    if ((error as {code?: string})?.code === 'P2002') return NextResponse.json({ error: 'Email already registered' }, { status: 409 })
    console.error('Account creation error:', error)
    return NextResponse.json({ error: 'Unable to create account' }, { status: 500 })
  }
}
