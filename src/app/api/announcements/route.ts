import { publish, publicationTransactionOptions } from '@/lib/publication'
import { canRead } from '@/lib/audience'
import { parseId } from '@/lib/ids'

import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { processAnnouncement, announcementAIError } from '@/lib/ai'

// ==========================================
// CORS CONFIGURATION
// ==========================================

const getCorsHeaders = (request: Request) => {
  const origin = request.headers.get('origin') || ''

  const allowedOrigin =
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
      ? origin
      : ''

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  }
}

// Handle browser preflight requests
export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  })
}

// ==========================================
// GET ANNOUNCEMENTS
// ==========================================

export async function GET(req: Request) {
  const headers = getCorsHeaders(req)

  try {
    const user = await getAuthUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers }
      )
    }

    const { searchParams } = new URL(req.url)

    const category = searchParams.get('category')
    if (category && parseId(category) === null) return NextResponse.json({ error: 'Invalid category ID' }, { status: 400, headers })
    const status = searchParams.get('status')
    const search = searchParams.get('search')

    // STUDENT ANNOUNCEMENTS
    if (user.role === 'STUDENT') {
      const where: any = {
        status: 'PUBLISHED',
      }

      if (category) {
        where.categoryId = parseId(category)
      }

      if (search) {
        where.OR = [
          { title: { contains: search } },
          { content: { contains: search } },
          { aiSummary: { contains: search } },
        ]
      }

      const all = await db.announcement.findMany({
        where,
        include: {
          category: true,
          author: {
            select: {
              id: true,
              name: true,
              officeName: true,
            },
          },
          _count: {
            select: {
              feedbacks: { where: { type: 'COMMENT' } },
              views: true,
            },
          },
        },
        orderBy: {
          publishedAt: 'desc',
        },
      })

      // Personalized audience targeting
      const personalized = all.filter(a => canRead(a, user))

      return NextResponse.json(
        { announcements: personalized },
        { status: 200, headers }
      )
    }

    // ADMIN AND OFFICE ANNOUNCEMENTS
    if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE') {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403, headers }
      )
    }

    const where: any = {}

    if (status) {
      where.status = status
    }

    if (category) {
      where.categoryId = parseId(category)
    }

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { content: { contains: search } },
      ]
    }

    const announcements = await db.announcement.findMany({
      where,
      include: {
        category: true,
        author: {
          select: {
            id: true,
            name: true,
            officeName: true,
          },
        },
        document: true,
        _count: {
          select: {
            feedbacks: true,
            views: true,
            notifications: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    const staffOffices = await db.user.findMany({
      where: { isActive: true, role: { in: ['SUPER_ADMIN', 'ADMIN', 'OFFICE'] }, officeName: { not: null } },
      distinct: ['officeName'], select: { officeName: true },
    })
    const offices = new Set(['Office of the President', 'Office of the Registrar', 'Student Affairs Office'])
    for (const name of [...staffOffices.map(u => u.officeName), ...announcements.map(a => a.publishingOffice)]) {
      if (name?.trim()) offices.add(name.trim())
    }
    return NextResponse.json(
      { announcements, publishingOffices: [...offices].sort((a, b) => a.localeCompare(b)) },
      { status: 200, headers }
    )
  } catch (error) {
    console.error('GET announcements error:', error)

    return NextResponse.json(
      { error: 'Failed to fetch announcements' },
      { status: 500, headers }
    )
  }
}

// ==========================================
// CREATE ANNOUNCEMENT (ADMIN / OFFICE)
// ==========================================

export async function POST(req: Request) {
  const headers = getCorsHeaders(req)

  try {
    const user = await getAuthUser()

    if (
      !user ||
      (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')
    ) {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403, headers }
      )
    }

    const body = await req.json()

    const {
      title,
      content,
      categoryId,
      targetPrograms,
      targetYearLevels,
      targetDepartments,
      status = 'DRAFT',
      scheduledAt,
      publishingOffice = user.officeName || user.name,
      documentId,
      generateAI = true,
    } = body

    if ((categoryId != null && parseId(categoryId) === null) || (documentId != null && parseId(documentId) === null)) {
      return NextResponse.json({ error: 'Invalid category or document ID' }, { status: 400, headers })
    }

    if (!title || !content) {
      return NextResponse.json(
        { error: 'Title and content are required' },
        { status: 400, headers }
      )
    }

    // AI PROCESSING
    let aiSummary: string | null = null
    let aiKeywords: string | null = null
    let aiCategorySuggestion: string | null = null

    if (generateAI) {
      try {
        const ai = await processAnnouncement(title, content)

        aiSummary = ai.summary
        aiKeywords = ai.keywords.join(', ')
        aiCategorySuggestion = ai.suggestedCategory
      } catch (error) {
        console.error('AI processing failed:', error)
        if (body.generateAI === true) {
          return NextResponse.json({ error: announcementAIError(error) }, { status: 503, headers })
        }
      }
    }

    if (!['DRAFT','SCHEDULED','PUBLISHED','ARCHIVED'].includes(status) ||
        (status === 'SCHEDULED' && (!scheduledAt || !Number.isFinite(Date.parse(scheduledAt))))) {
      return NextResponse.json({ error: 'Choose a valid publication status and schedule' }, { status: 400, headers })
    }
    const announcement = await db.$transaction(async tx => {
      const created = await tx.announcement.create({
        data: {
          title,
          content,
          aiSummary,
          aiKeywords,
          aiCategorySuggestion,
          targetPrograms: targetPrograms || null,
          targetYearLevels: targetYearLevels || null,
          targetDepartments: targetDepartments || null,
          status,
          scheduledAt: scheduledAt
            ? new Date(scheduledAt)
            : null,
          publishingOffice,
          authorId: user.id,
          categoryId: categoryId ? parseId(categoryId) : null,
          documentId: documentId ? parseId(documentId) : null,
        },
        select: { id: true },
      })
      if (status === 'PUBLISHED') await publish(tx, created.id)
      return tx.announcement.findUniqueOrThrow({ where: { id: created.id }, include: { category: true, document: true } })
    }, publicationTransactionOptions)

    return NextResponse.json(
      { announcement },
      { status: 201, headers }
    )
  } catch (error) {
    console.error('POST announcements error:', error)

    return NextResponse.json(
      { error: 'Failed to create announcement' },
      { status: 500, headers }
    )
  }
}
