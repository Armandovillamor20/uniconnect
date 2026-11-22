// Copy a consistent source snapshot into an empty database, remapping all keys.
const { PrismaClient: LegacyClient } = require('../node_modules/.prisma/legacy-id-client')
const { PrismaClient } = require('@prisma/client')
const source = new LegacyClient({ datasources: { db: { url: process.env.SOURCE_DATABASE_URL } } })
const target = new PrismaClient({ datasources: { db: { url: process.env.TARGET_DATABASE_URL } } })
const models = ['user', 'category', 'document', 'announcement', 'feedback', 'announcementView', 'notification', 'faqSession']
const relations = {
  document: { uploadedById: 'user' },
  announcement: { authorId: 'user', categoryId: 'category', documentId: 'document' },
  feedback: { announcementId: 'announcement', userId: 'user' },
  announcementView: { announcementId: 'announcement', userId: 'user' },
  notification: { announcementId: 'announcement', userId: 'user' },
  faqSession: { userId: 'user' },
}
const normalize = row => JSON.stringify(Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))))
async function main() {
  const rows = await source.$transaction(async tx => {
    const result = {}
    for (const model of models) result[model] = await tx[model].findMany({ orderBy: { id: 'asc' } })
    return result
  }, { isolationLevel: 'RepeatableRead', timeout: 120000 })
  const maps = Object.fromEntries(models.map(model => [model, new Map(rows[model].map((row, index) => [row.id, index + 1]))]))
  const converted = {}
  for (const model of models) {
    converted[model] = rows[model].map(row => {
      const result = { ...row, id: maps[model].get(row.id) }
      for (const [field, related] of Object.entries(relations[model] || {})) {
        if (row[field] == null) continue
        result[field] = maps[related].get(row[field])
        if (result[field] == null) throw new Error(`Missing ${model}.${field} reference`)
      }
      return result
    })
  }
  await target.$transaction(async tx => {
    for (const model of models) if (await tx[model].count()) throw new Error(`${model} is not empty`)
    for (const model of models) {
      if (converted[model].length) await tx[model].createMany({ data: converted[model] })
      const actual = await tx[model].findMany()
      if (JSON.stringify(actual.map(normalize).sort()) !== JSON.stringify(converted[model].map(normalize).sort())) throw new Error(`${model} verification failed`)
      console.log(`${model}: ${actual.length} records verified`)
    }
  }, { timeout: 120000 })
}
main().catch(e => { console.error(e); process.exitCode = 1 }).finally(async () => { await source.$disconnect(); await target.$disconnect() })
