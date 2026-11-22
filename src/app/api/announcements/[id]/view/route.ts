import { canRead } from '@/lib/audience'
import { parseId } from '@/lib/ids'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// Mark announcement as viewed by current student
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (id === null) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement || !canRead(announcement, user)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (user.role !== 'STUDENT') return NextResponse.json({ success: true })
  try {
    await db.announcementView.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      update: {},
      create: { announcementId: id, userId: user.id },
    })
  } catch { return NextResponse.json({ error: 'Could not record view' }, { status: 503 }) }
  return NextResponse.json({ success: true })
}
