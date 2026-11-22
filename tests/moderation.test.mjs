import test from 'node:test'
import assert from 'node:assert/strict'
import { containsBlockedLanguage, moderateLanguage } from '../src/lib/moderation.ts'

test('local fallback matches words without blocking normal substrings', () => {
  assert.equal(containsBlockedLanguage('What the SHIT!'), true)
  assert.equal(containsBlockedLanguage('Class assignments are difficult'), false)
  assert.equal(containsBlockedLanguage('Can u send the schedule?'), false)
})

test('AI verdict determines moderation when available', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'test-key'
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"blocked":true}' } }] }), { status: 200 })
    assert.equal(await moderateLanguage('a contextual insult'), true)
    globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"blocked":false}' } }] }), { status: 200 })
    assert.equal(await moderateLanguage('discussion of shit as a word'), false)
    globalThis.fetch = async () => new Response('{}', { status: 429 })
    assert.equal(await moderateLanguage('shit'), true)
    assert.equal(await moderateLanguage('ordinary feedback'), false)
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.GROQ_API_KEY
    else process.env.GROQ_API_KEY = originalKey
  }
})
