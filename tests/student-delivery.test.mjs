import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { canRead } from '../src/lib/audience.ts'
import { bestPassage, searchTerms } from '../src/lib/passages.ts'

test('campus-wide posts and targeted posts follow the student review policy', () => {
  const all = { status: 'PUBLISHED', targetPrograms: null, targetYearLevels: null, targetDepartments: null }
  const reader = { role: 'STUDENT', program: ' bscs ', yearLevel: '2', department: 'CCS' }
  const targeted = { ...all, targetPrograms: 'BSCS,BSIT', targetYearLevels: '2', targetDepartments: 'CCS' }
  assert.ok(canRead(all, reader))
  assert.ok(canRead(targeted, { ...reader, verified: false }))
  assert.equal(canRead(targeted, { ...reader, verified: false, department: 'Other' }), false)
  assert.ok(canRead(targeted, { ...reader, verified: true }))
  assert.equal(canRead(targeted, { ...reader, verified: true, yearLevel: '3' }), false)
  assert.equal(canRead({ ...all, status: 'DRAFT' }, reader), false)
  assert.equal(canRead(null, reader), false)
})

test('unverified students can read feedback on a matching post but cannot comment or rate it', async () => {
  const post = { status: 'PUBLISHED', targetDepartments: 'CITE', targetPrograms: null, targetYearLevels: null }
  const route = loadTs('src/app/api/announcements/[id]/feedback/route.ts', {
    'next/server': { NextResponse: Response }, '@/lib/audience': { canRead },
    '@/lib/auth': { getAuthUser: async () => ({ role: 'STUDENT', verified: false, department: 'CITE' }) },
    '@/lib/db': { db: { announcement: { findUnique: async () => post }, feedback: { findMany: async () => [] } } },
    '@/lib/ids': await import('../src/lib/ids.ts'), '@/lib/ai': {}, '@/lib/moderation': {},
  })
  const params = { params: Promise.resolve({ id: '1' }) }
  assert.equal((await route.GET(null, params)).status, 200)
  for (const body of [{ type: 'COMMENT', comment: 'Thanks' }, { type: 'REACTION', reaction: '5' }]) {
    assert.equal((await route.POST({ json: async () => body }, params)).status, 403)
  }
})

test('retrieval finds a late deadline and rejects unrelated text', () => {
  const content = 'Campus orientation details. '.repeat(300) + 'The bursary deadline is July 21.'
  const match = bestPassage(1, 'Student memo', content, searchTerms('When is the bursary deadline?'))
  assert.match(match.excerpt, /July 21/)
  assert.equal(bestPassage(1, 'Student memo', content, searchTerms('Bus timetable')), null)
})

const require = createRequire(import.meta.url)
function loadTs(file, dependencies) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, require: key => dependencies[key] ?? require(key), Response, Request, URL, Date, Buffer, process, console })
  return exports
}

test('inbox open rate counts each delivered notice once and distinguishes zero opens from no deliveries', async () => {
  const notices = [
    { channel: 'IN_APP', status: 'SENT', readAt: null },
    { channel: 'IN_APP', status: 'DELIVERED', readAt: null },
    { channel: 'IN_APP', status: 'SENT', readAt: null },
    { channel: 'IN_APP', status: 'FAILED', readAt: null },
    { channel: 'PUSH', status: 'SENT', readAt: new Date() },
  ]
  const empty = { count: async () => 0, findMany: async () => [], groupBy: async () => [] }
  const { GET } = loadTs('src/app/api/analytics/route.ts', {
    'next/server': { NextResponse: Response },
    '@/lib/auth': { getAuthUser: async () => ({ role: 'ADMIN' }) },
    '@/lib/db': { db: {
      announcement: empty, user: empty, announcementView: empty, feedback: empty, category: empty,
      notification: { aggregate: async ({ where, _count }) => {
        assert.ok(_count._all && _count.readAt)
        const delivered = notices.filter(n => n.channel === where.channel && where.status.in.includes(n.status))
        return { _count: { _all: delivered.length, readAt: delivered.filter(n => n.readAt).length } }
      } },
    } },
  })
  const metric = async () => (await (await GET()).json()).summary.notificationOpens
  assert.deepEqual(await metric(), { delivered: 3, opened: 0, percent: 0 })
  notices[1].readAt = new Date()
  assert.deepEqual(await metric(), { delivered: 3, opened: 1, percent: 33.3 })
  notices.length = 0
  assert.deepEqual(await metric(), { delivered: 0, opened: 0, percent: null })
})

test('staff can change student status without deleting accounts or revoking sessions twice on retry', async () => {
  let actor = null
  const student = { id: 1, role: 'STUDENT', isActive: true, sessionVersion: 0 }
  const matches = where => Object.entries(where).every(([key, value]) => student[key] === value)
  const route = loadTs('src/app/api/admin/students/[id]/route.ts', {
    '@/lib/auth': { getAuthUser: async () => actor },
    '@/lib/ids': await import('../src/lib/ids.ts'),
    '@/lib/db': { db: { user: {
      findFirst: async ({ where }) => matches(where) ? student : null,
      updateMany: async ({ where, data }) => {
        assert.equal(where.role, 'STUDENT')
        if (!matches(where)) return { count: 0 }
        student.isActive = data.isActive
        student.sessionVersion += data.sessionVersion.increment
        return { count: 1 }
      },
    } } },
  })
  const set = (id, isActive) => route.PATCH({ json: async () => ({ isActive }) }, { params: Promise.resolve({ id }) })
  assert.equal(route.DELETE, undefined)
  for (actor of [null, { role: 'OFFICE' }, { role: 'STUDENT' }]) assert.equal((await set('1', false)).status, 403)
  actor = { role: 'ADMIN' }
  assert.equal((await set('1', 'false')).status, 400)
  assert.equal((await set('2', false)).status, 404)
  assert.equal((await set('1', false)).status, 200)
  assert.equal((await set('1', false)).status, 200)
  assert.equal(student.isActive, false)
  assert.equal(student.sessionVersion, 1)
  actor = { role: 'SUPER_ADMIN' }
  assert.equal((await set('1', true)).status, 200)
  assert.equal(student.isActive, true)
  assert.equal(student.sessionVersion, 2)
})

test('a readable COR verifies the matching account immediately and an invalid replacement preserves it', async () => {
  const student = { id: 1, studentId: '23-01422', role: 'STUDENT', verified: false, verifiedStudentId: null }
  let actor = student
  let proof
  const db = {
    user: {
      findFirst: async () => student,
      update: async ({ data }) => Object.assign(student, data),
    },
    registrationProof: {
      upsert: async ({ update }) => (proof = update),
      findUnique: async () => proof,
    },
    $transaction: work => work(db),
  }
  const dependencies = { '@/lib/db': { db }, '@/lib/auth': { getAuthUser: async () => actor },
    '@/lib/memo-extraction': await import('../src/lib/memo-extraction.ts') }
  const upload = loadTs('src/app/api/student/registration-proof/route.ts', dependencies)
  const review = loadTs('src/app/api/admin/students/route.ts', dependencies)
  const sample = id => require('sharp')(Buffer.from(`<svg width="850" height="150" xmlns="http://www.w3.org/2000/svg"><rect width="850" height="150" fill="white"/><g font-family="Arial" font-size="36"><text x="24" y="52">CERTIFICATE OF REGISTRATION</text><text x="24" y="110">Student ID: ${id}</text></g></svg>`)).jpeg().toBuffer()
  let jpeg = await sample('23-01423')
  const submit = () => upload.PUT(new Request('http://localhost/test', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg }))
  const approve = revision => review.PATCH({ json: async () => ({ id: student.id, approve: true, revision }) })
  assert.equal((await submit()).status, 422)
  assert.equal(student.verifiedStudentId, null)
  jpeg = await sample(student.studentId)
  assert.equal((await (await submit()).json()).verified, true)
  assert.equal(student.verifiedStudentId, student.studentId)
  const first = proof.revision
  assert.equal((await approve(first)).status, 403)
  actor = { role: 'ADMIN' }
  assert.equal((await approve(first)).status, 200)
  assert.equal(student.verifiedStudentId, student.studentId)
  actor = student
  assert.equal((await (await submit()).json()).verified, true)
  jpeg = await sample('23-99999')
  assert.equal((await submit()).status, 422)
  assert.equal(student.verifiedStudentId, student.studentId)
  actor = { role: 'SUPER_ADMIN' }
  assert.equal((await approve(first)).status, 409)
  assert.equal((await approve(proof.revision)).status, 200)
  assert.equal(student.verified, true)
})

test('password upgrades and session expiry and revocation work for existing accounts', async () => {
  const crypto = require('node:crypto')
  let header = ''
  const account = { id: 12, role: 'STUDENT', sessionVersion: 0, isActive: true }
  const auth = loadTs('src/lib/auth.ts', {
    './ids': await import('../src/lib/ids.ts'),
    './db': { db: { user: { findUnique: async () => account } } },
    'next/headers': { headers: async () => new Headers({ Authorization: header }) },
  })
  const password = randomUUID()
  const legacy = crypto.pbkdf2Sync(password, 'uniconnect-static-salt-v1', 10000, 64, 'sha512').toString('hex')
  assert.ok(await auth.verifyPassword(password, legacy))
  const hash = await auth.hashPassword(password)
  assert.notEqual(hash, await auth.hashPassword(password))
  assert.ok(await auth.verifyPassword(password, hash))
  assert.equal(await auth.verifyPassword('incorrect', hash), false)
  header = 'Bearer ' + auth.generateToken(12, 0)
  assert.equal((await auth.getAuthUser()).id, 12)
  account.isActive = false
  assert.equal(await auth.getAuthUser(), null)
  account.isActive = true
  account.sessionVersion++
  assert.equal(await auth.getAuthUser(), null)
  const clock = Date.now
  try {
    Date.now = () => clock() - 8 * 86400000
    header = 'Bearer ' + auth.generateToken(12, 1)
  } finally { Date.now = clock }
  assert.equal(await auth.getAuthUser(), null)
})

test('local MySQL publishes once, enforces targeting, tracks reads and counts a busy feedback day', {
  skip: process.env.UNICONNECT_DB_TEST !== '1',
}, async () => {
  require('dotenv').config({ quiet: true })
  assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname))
  const db = new (require('@prisma/client').PrismaClient)()
  const rollback = new Error('roll back temporary records')
  try {
    await assert.rejects(db.$transaction(async tx => {
      const tag = randomUUID()
      const makeUser = (suffix, approved) => tx.user.create({ data: { name: suffix, role: 'STUDENT', email: tag + suffix + '@example.test',
        passwordHash: 'fixture', program: tag, verifiedStudentId: approved ? tag.toUpperCase() : null } })
      const eligible = await makeUser('approved', true)
      const pending = await makeUser('pending', false)
      const { id } = await tx.announcement.create({ data: { authorId: eligible.id, title: tag, content: 'Temporary test memo',
        publishingOffice: 'Test office', targetPrograms: tag, status: 'SCHEDULED', scheduledAt: new Date(0) } })
      let reader = { ...eligible, verified: true }
      const database = { registrationProof: tx.registrationProof, announcement: tx.announcement, notification: tx.notification,
        announcementView: tx.announcementView, feedback: tx.feedback, user: tx.user, category: tx.category,
        faqSession: tx.faqSession, document: tx.document,
        $transaction: work => work(tx) }
      const dependencies = { './db': { db: database }, '@/lib/db': { db: database },
        './audience': await import('../src/lib/audience.ts'), '@/lib/audience': { canRead },
        '@/lib/auth': { getAuthUser: async () => reader }, '@/lib/ids': await import('../src/lib/ids.ts'),
        'next/server': { NextResponse: Response } }
      const publication = loadTs('src/lib/publication.ts', dependencies)
      const inbox = loadTs('src/app/api/notifications/route.ts', dependencies)
      const view = loadTs('src/app/api/announcements/[id]/view/route.ts', dependencies)
      const stats = loadTs('src/app/api/analytics/route.ts', dependencies)
      // Limit the scheduler scan to this fixture, including when another application uses this database.
      database.announcement = { findMany: args => tx.announcement.findMany({ ...args, where: { ...args.where, id } }) }
      await publication.publishDue()
      await publication.publishDue()
      database.announcement = tx.announcement
      assert.equal((await tx.announcement.findUnique({ where: { id } })).audienceSize, 2)
      const notices = (await (await inbox.GET()).json()).notifications
      assert.equal(notices.length, 1)
      assert.equal(notices[0].readAt, null)
      await inbox.PATCH({ json: async () => ({ id: notices[0].id }) })
      assert.ok((await (await inbox.GET()).json()).notifications[0].readAt)
      const params = { params: Promise.resolve({ id: String(id) }) }
      await view.POST(null, params)
      await view.POST(null, params)
      assert.equal(await tx.announcementView.count({ where: { announcementId: id } }), 1)
      const document = await tx.document.create({ data: { fileName: 'Campus memo', fileUrl: '/uploads/' + tag, fileType: 'txt',
        uploadedById: eligible.id, extractedText: 'Orientation details. '.repeat(400) + 'The ' + tag + ' bursary deadline is July 21.' } })
      await tx.announcement.update({ where: { id }, data: { documentId: document.id } })
      const faq = loadTs('src/app/api/faq/route.ts', { ...dependencies,
        '@/lib/passages': await import('../src/lib/passages.ts'),
        '@/lib/moderation': { moderateLanguage: async () => false },
        '@/lib/semantic-retrieval': { rerankByMeaning: async (_, candidates) => candidates },
        '@/lib/ai': { faqChat: async (_, context) => ({ answer: 'test', sources: context.sources, redirected: !context.sources.length }) },
      })
      const question = { json: async () => ({ question: tag + ' bursary deadline' }) }
      const answer = await (await faq.POST(question)).json()
      assert.ok(answer.citations.some(c => c.announcementId === id && c.excerpt.includes('July 21')))
      reader = { ...pending, verified: false }
      const feedbackRoute = loadTs('src/app/api/announcements/[id]/feedback/route.ts', {
        ...dependencies, '@/lib/ai': { analyzeSentiment: async () => 'neutral' },
        '@/lib/moderation': { moderateLanguage: async () => false },
      })
      const campusPost = await tx.announcement.create({ data: { authorId: eligible.id, title: tag,
        content: 'Campus notice', publishingOffice: 'Test office', status: 'PUBLISHED' } })
      const campusParams = { params: Promise.resolve({ id: String(campusPost.id) }) }
      for (const body of [{ type: 'COMMENT', comment: 'Thanks' }, { type: 'REACTION', reaction: 'like' }]) {
        for (const verified of [true, false]) {
          reader = verified ? { ...eligible, verified } : { ...pending, verified }
          assert.equal((await feedbackRoute.POST({ json: async () => body }, campusParams)).status, verified ? 201 : 403)
        }
      }
      assert.equal((await feedbackRoute.GET(null, campusParams)).status, 200)
      const visible = await (await faq.POST(question)).json()
      assert.ok(visible.citations.some(c => c.announcementId === id))
      const fileRoute = loadTs('src/app/api/files/[name]/route.ts', { ...dependencies,
        '@/lib/upload-storage': { readStoredMemo: async () => Buffer.from('test attachment') },
      })
      const fileArgs = { params: Promise.resolve({ name: tag }) }
      assert.equal((await fileRoute.GET(null, fileArgs)).status, 200)
      assert.equal((await view.POST(null, params)).status, 200)
      assert.ok((await (await inbox.GET()).json()).notifications.some(n => n.announcementId === id))
      reader = { ...reader, role: 'ADMIN' }
      const review = loadTs('src/app/api/admin/students/route.ts', dependencies)
      await tx.user.update({ where: { id: pending.id }, data: { studentId: tag } })
      const approve = revision => review.PATCH({ json: async () => ({ id: pending.id, approve: true, revision }) })
      assert.equal((await approve()).status, 400)
      const upload = loadTs('src/app/api/student/registration-proof/route.ts', { ...dependencies,
        '@/lib/memo-extraction': { extractMemo: async () => ({text: 'Certificate of Registration ' + reader.studentId}) } })
      const photo = loadTs('src/app/api/admin/students/[id]/registration-proof/route.ts', dependencies)
      reader = { ...pending, verified: false }
      reader.studentId = tag
      const jpeg = await require('sharp')({ create: { width: 100, height: 100, channels: 3, background: 'white' } }).jpeg().toBuffer()
      const submit = body => upload.PUT(new Request('http://localhost/test', {
        method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body,
      }))
      assert.equal((await submit('text pretending to be a JPEG')).status, 400)
      assert.equal((await submit(jpeg)).status, 409)
      reader = { ...pending, verified: false }
      const newId = 'NEW-' + tag
      await tx.user.update({ where: { id: pending.id }, data: { studentId: newId } })
      reader.studentId = newId
      assert.equal((await (await submit(jpeg)).json()).verified, true)
      assert.equal((await tx.user.findUnique({ where: { id: pending.id } })).verifiedStudentId, newId.toUpperCase())
      const { revision } = await tx.registrationProof.findUnique({ where: { studentId: pending.id } })
      const fetchPhoto = () => photo.GET(new Request('http://localhost/test?revision=' + revision), {
        params: Promise.resolve({ id: String(pending.id) }),
      })
      assert.equal((await fetchPhoto()).status, 403)
      reader = { ...reader, role: 'ADMIN' }
      assert.equal((await fetchPhoto()).headers.get('content-type'), 'image/jpeg')
      assert.equal((await approve(revision)).status, 200)
      reader = { ...pending, studentId: newId, verified: true }
      assert.equal((await (await submit(jpeg)).json()).verified, true)
      assert.equal((await tx.user.findUnique({ where: { id: pending.id } })).verifiedStudentId, newId.toUpperCase())
      reader = { ...reader, role: 'ADMIN' }
      assert.equal((await fetchPhoto()).status, 404)
      assert.equal((await approve(revision)).status, 409)
      const latest = await tx.registrationProof.findUnique({ where: { studentId: pending.id } })
      assert.equal((await approve(latest.revision)).status, 200)
      assert.equal((await fileRoute.GET(null, fileArgs)).status, 200)

      const total = async () => (await (await stats.GET()).json()).feedbackTrend.reduce((sum, day) => sum + day.count, 0)
      const before = await total()
      await tx.feedback.createMany({ data: Array.from({ length: 101 }, () => ({ type: 'COMMENT', comment: 'test', announcementId: id, userId: eligible.id })) })
      assert.equal(await total(), before + 101)
      const feedbackList = loadTs('src/app/api/analytics/feedback/route.ts', dependencies)
      const page = async query => (await feedbackList.GET(new Request('http://localhost/api/analytics/feedback?' + query))).json()
      const first = await page('type=COMMENT')
      const second = await page('type=COMMENT&before=' + first.next)
      assert.equal(first.items.length, 50)
      assert.equal(second.items.length, 50)
      assert.ok(second.items.every(item => item.type === 'COMMENT' && item.id < first.next))
      const reactions = await page('type=REACTION')
      assert.ok(reactions.items.every(item => item.type === 'REACTION'))
      assert.ok((await page('')).items.length > 0)
      reader = { ...pending, role: 'STUDENT' }
      assert.equal((await feedbackList.GET(new Request('http://localhost/api/analytics/feedback'))).status, 403)
      throw rollback
    }, { timeout: 20000 }), error => error === rollback)
  } finally { await db.$disconnect() }
})
