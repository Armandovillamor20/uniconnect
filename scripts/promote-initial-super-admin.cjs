/* eslint-disable @typescript-eslint/no-require-imports */
// Run locally once to designate an existing administrator as the first super admin.
require('dotenv').config({ quiet: true })
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

async function main() {
  const email = process.argv[2]?.trim().toLowerCase()
  if (!email) throw new Error('Provide the existing administrator email as the argument.')
  if (await db.user.count({ where: { role: 'SUPER_ADMIN' } })) throw new Error('A super administrator already exists; no account was changed.')
  const account = await db.user.findUnique({ where: { email } })
  if (!account || account.role !== 'ADMIN') throw new Error('No administrator account with that email was found.')
  await db.user.update({ where: { id: account.id }, data: { role: 'SUPER_ADMIN' } })
  console.log(`Promoted ${account.email} to super administrator.`)
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
