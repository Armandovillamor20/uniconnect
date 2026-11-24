
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, hashPassword, generateToken } from '@/lib/auth'

// CORS configuration for local Flutter Web development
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

// Handle browser CORS preflight requests
export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  })
}

// Handle student login
export async function POST(req: Request) {
  const headers = getCorsHeaders(req)

  try {
    const { email, password } = await req.json()

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Missing email or password' },
        { status: 400, headers }
      )
    }

    const user = await db.user.findUnique({
      where: { email: String(email).trim().toLowerCase() },
    })

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401, headers }
      )
    }

    if (!user.isActive) {
      return NextResponse.json({ error: 'Your account is inactive. Contact an administrator to reactivate it.' }, { status: 403, headers })
    }

    if (!user.passwordHash.startsWith('scrypt:')) {
      await db.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash }, data: { passwordHash: await hashPassword(password) } })
    }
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
          program: user.program,
          yearLevel: user.yearLevel,
          department: user.department,
          officeName: user.officeName,
          studentId: user.studentId,
        },
      },
      {
        status: 200,
        headers,
      }
    )
  } catch (error) {
    console.error('Login error:', error)

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers }
    )
  }
}
