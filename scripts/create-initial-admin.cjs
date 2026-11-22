/* eslint-disable @typescript-eslint/no-require-imports */
﻿// Bootstrap a new installation's first super administrator.
require('dotenv').config({ quiet: true })
const { PrismaClient } = require('@prisma/client')
const crypto = require('crypto')
const db = new PrismaClient()
async function main() {
  const name = process.env.INITIAL_ADMIN_NAME?.trim()
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.INITIAL_ADMIN_PASSWORD
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 8) throw new Error('Set INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (at least 8 characters).')
  if (await db.user.count({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] } } })) throw new Error('An administrator already exists. Use the promotion script for an existing installation.')
  const salt = crypto.randomBytes(16).toString('hex')
  await db.user.create({ data: { name, email, passwordHash: ['scrypt', salt, crypto.scryptSync(password, salt, 64).toString('hex')].join(':'), role: 'SUPER_ADMIN' } })
  console.log('Initial super administrator created.')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
