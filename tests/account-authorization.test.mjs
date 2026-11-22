import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

function loadAccountRoute(role) {
  const source = readFileSync(new URL('../src/app/api/admin/accounts/route.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const created = []
  const db = { user: {
    findUnique: async () => null,
    create: async ({ data }) => { created.push(data); return { id: 1, ...data } },
  } }
  const exports = {}
  const dependencies = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) } },
    '@/lib/db': { db },
    '@/lib/auth': { getAuthUser: async () => role ? { role } : null, hashPassword: () => 'hashed' },
  }
  vm.runInNewContext(code, { exports, require: name => dependencies[name], console })
  return { post: exports.POST, created }
}

test('only a super admin can create staff accounts', async () => {
  for (const role of [null, 'STUDENT', 'OFFICE', 'ADMIN']) {
    const { post, created } = loadAccountRoute(role)
    const result = await post({ json: async () => ({ name: 'New Admin', email: 'new@example.com', password: 'password123', role: 'ADMIN' }) })
    assert.equal(result.status, 403, `${role} must be denied`)
    assert.equal(created.length, 0)
  }
  const { post, created } = loadAccountRoute('SUPER_ADMIN')
  const result = await post({ json: async () => ({ name: 'New Admin', email: 'new@example.com', password: 'password123', role: 'ADMIN' }) })
  assert.equal(result.status, 201)
  assert.equal(created[0].role, 'ADMIN')
})

test('the account endpoint cannot create another super admin', async () => {
  const { post, created } = loadAccountRoute('SUPER_ADMIN')
  const result = await post({ json: async () => ({ name: 'New', email: 'new@example.com', password: 'password123', role: 'SUPER_ADMIN' }) })
  assert.equal(result.status, 400)
  assert.equal(created.length, 0)
})
