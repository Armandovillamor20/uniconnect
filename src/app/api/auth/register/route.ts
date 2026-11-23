
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, generateToken } from '@/lib/auth'

// CORS configuration for Flutter Web
const getCorsHeaders = (request: Request) => {
  const origin = request.headers.get('origin') || ''

  const allowedOrigin =
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/localhost:\d+$/.test(origin)
      ? origin
      : ''

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  }
}

// Handle CORS preflight requests
export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  })
}

// Handle student registration
export async function POST(req: Request) {
  const headers = getCorsHeaders(req)

  try {
    const body = await req.json()

    const {
      email,
      password,
      name,
      studentId,
      program,
      yearLevel,
      department,
      acceptedTerms,
    } = body

    if (acceptedTerms !== true) {
      return NextResponse.json({ error: 'Please agree to the Privacy Policy and Terms and Conditions' }, { status: 400, headers })
    }

    if (!email || !password || !name || !studentId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400, headers }
      )
    }

    if (typeof password !== 'string' || password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400, headers }
      )
    }

    const normalizedEmail = String(email).trim().toLowerCase()

    if (typeof studentId !== 'string' || !/^[0-9]{2}-[0-9]{5}$/.test(studentId)) {
      return NextResponse.json({ error: 'Student ID must use two digits, a hyphen, then five digits (23-01422).' }, { status: 400, headers })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Enter a valid email and name' }, { status: 400, headers })
    }
    const existing = await db.user.findUnique({
      where: { email: normalizedEmail },
    })

    if (existing) {
      return NextResponse.json(
        { error: 'Email already registered' },
        { status: 409, headers }
      )
    }

    // Never accept an administrator role from public registration.
    const user = await db.user.create({
      data: {
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        name,
        role: 'STUDENT',
        studentId,
        program: program || null,
        yearLevel: yearLevel || null,
        department: department || null,
        officeName: null,
      },
    })

    const token = generateToken(user.id, user.sessionVersion)

    return NextResponse.json(
      {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          verified: !!user.verifiedStudentId,
          studentId: user.studentId,
          program: user.program,
          yearLevel: user.yearLevel,
          department: user.department,
          officeName: user.officeName,
        },
      },
      {
        status: 201,
        headers,
      }
    )
  } catch (error) {
    console.error('Registration error:', error)

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers }
    )
  }
}
