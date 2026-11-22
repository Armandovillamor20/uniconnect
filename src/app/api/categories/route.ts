import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// GET all categories
export async function GET() {
  const categories = await db.category.findMany({ orderBy: { name: 'asc' } })
  return NextResponse.json({ categories })
}

// POST create category (admin only)
export async function POST(req: Request) {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }
  const { name, color } = await req.json()
  if (!name) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  }
  const category = await db.category.create({ data: { name, color: color || '#0f766e' } })
  return NextResponse.json({ category }, { status: 201 })
}
