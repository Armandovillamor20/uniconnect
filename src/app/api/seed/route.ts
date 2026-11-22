import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser, hashPassword } from '@/lib/auth'
import { processAnnouncement } from '@/lib/ai'

// POST /api/seed — populate demo data (safe to call repeatedly)
export async function POST() {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Demo seeding is disabled' }, { status: 403 })
  const user = await getAuthUser()
  if (!user || user.role !== 'SUPER_ADMIN') return NextResponse.json({ error: 'Super admin access required' }, { status: 403 })
  const results: string[] = []

  // 1. Categories
  const categoryData = [
    { name: 'Academic', color: '#0f766e' },
    { name: 'Enrollment', color: '#9333ea' },
    { name: 'Events', color: '#ea580c' },
    { name: 'Financial', color: '#dc2626' },
    { name: 'Health & Safety', color: '#0891b2' },
    { name: 'Scholarship', color: '#16a34a' },
    { name: 'Graduation', color: '#ca8a04' },
    { name: 'General', color: '#475569' },
  ]
  for (const c of categoryData) {
    const existing = await db.category.findUnique({ where: { name: c.name } })
    if (!existing) {
      await db.category.create({ data: c })
      results.push(`Created category: ${c.name}`)
    }
  }

  // 2. Demo admin
  let admin = await db.user.findUnique({ where: { email: 'admin@uniconnect.edu' } })
  if (!admin) {
    admin = await db.user.create({
      data: {
        email: 'admin@uniconnect.edu',
        passwordHash: await hashPassword('admin123'),
        name: 'UniConnect Admin',
        role: 'ADMIN',
        officeName: 'Office of the President',
      },
    })
    results.push('Created admin: admin@uniconnect.edu / admin123')
  }

  // 3. Demo office account
  let registrar = await db.user.findUnique({ where: { email: 'registrar@uniconnect.edu' } })
  if (!registrar) {
    registrar = await db.user.create({
      data: {
        email: 'registrar@uniconnect.edu',
        passwordHash: await hashPassword('office123'),
        name: 'Office of the Registrar',
        role: 'OFFICE',
        officeName: 'Office of the Registrar',
      },
    })
    results.push('Created office: registrar@uniconnect.edu / office123')
  }

  // 4. Demo student
  let student = await db.user.findUnique({ where: { email: 'student@uniconnect.edu' } })
  if (!student) {
    student = await db.user.create({
      data: {
        email: 'student@uniconnect.edu',
        passwordHash: await hashPassword('student123'),
        name: 'Juan Dela Cruz',
        role: 'STUDENT',
        studentId: '2021-00123',
        program: 'BSCS',
        yearLevel: '4th Year',
        department: 'College of Computer Studies',
      },
    })
    results.push('Created student: student@uniconnect.edu / student123')
  }

  // 5. Sample announcements (3)
  const existingCount = await db.announcement.count()
  if (existingCount === 0) {
    const samples = [
      {
        title: 'Enrollment Schedule for Second Semester AY 2025-2026',
        content: `To all students of the university, please be informed that enrollment for the Second Semester of Academic Year 2025-2026 will begin on November 10, 2025, and will end on November 21, 2025. All year levels are required to enroll during the designated schedule. First year and second year students may enroll on November 10-12. Third year students on November 13-15. Fourth year students on November 16-18. Late enrollees will be accommodated on November 19-21 with a late enrollment fee of PHP 200. Please proceed to the Office of the Registrar with your completed enrollment form, ID, and previous semester's grades. Online pre-enrollment is available through the student portal starting November 3.`,
        categoryName: 'Enrollment',
        targetPrograms: null,
        targetYearLevels: null,
      },
      {
        title: 'University Founding Anniversary Celebration',
        content: `The university will celebrate its 45th Founding Anniversary on December 1-5, 2025. All students, faculty, and staff are invited to participate in the week-long celebration. Highlights include the parade on December 1 at 7:00 AM starting at the university main gate, academic exhibits on December 2-3 at the gymnasium, talent show on December 4 at 6:00 PM, and the anniversary thanksgiving mass and recognition ceremony on December 5 at 9:00 AM. Classes are suspended on December 5. Students who wish to join the parade should register with their respective college student councils on or before November 25. For inquiries, please contact the Student Affairs Office.`,
        categoryName: 'Events',
        targetPrograms: null,
        targetYearLevels: null,
      },
      {
        title: 'BSCS 4th Year Capstone Project Defense Schedule',
        content: `All Fourth Year BSCS students are required to defend their Capstone Projects on December 8-12, 2025. The schedule of defenses will be posted outside the CS Department office on November 28. Each group is given 30 minutes for presentation and 15 minutes for questions. Required documents to submit before the defense: (1) adviser-approved manuscript, (2) plagiarism report with less than 15% similarity, (3) accomplished defense permit, and (4) system documentation. Groups must come in business casual attire. Late submissions will not be accommodated. Please coordinate with your respective advisers for any concerns.`,
        categoryName: 'Academic',
        targetPrograms: 'BSCS',
        targetYearLevels: '4th Year',
      },
    ]

    for (const s of samples) {
      const category = await db.category.findUnique({ where: { name: s.categoryName } })
      let aiSummary: string | null = null
      let aiKeywords: string | null = null
      let aiCategorySuggestion: string | null = null
      try {
        const ai = await processAnnouncement(s.title, s.content)
        aiSummary = ai.summary
        aiKeywords = ai.keywords.join(', ')
        aiCategorySuggestion = ai.suggestedCategory
      } catch (e: any) {
        results.push(`AI failed for "${s.title}": ${e.message}`)
      }

      await db.announcement.create({
        data: {
          title: s.title,
          content: s.content,
          aiSummary,
          aiKeywords,
          aiCategorySuggestion,
          targetPrograms: s.targetPrograms,
          targetYearLevels: s.targetYearLevels,
          targetDepartments: null,
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishingOffice: 'Office of the Registrar',
          authorId: registrar.id,
          categoryId: category?.id || null,
        },
      })
      results.push(`Created announcement: ${s.title}`)
    }
  }

  return NextResponse.json({ success: true, results })
}
