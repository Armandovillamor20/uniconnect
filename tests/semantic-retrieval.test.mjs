import test from 'node:test'
import assert from 'node:assert/strict'
import { rerankByMeaning } from '../src/lib/semantic-retrieval.ts'

test('reranks candidates using cosine similarity and falls back on service failure', async () => {
  const originalFetch = globalThis.fetch
  const saved = { token: process.env.HF_TOKEN, enabled: process.env.HF_RERANK_ENABLED, model: process.env.HF_EMBEDDING_MODEL }
  process.env.HF_TOKEN = 'test-token'
  process.env.HF_RERANK_ENABLED = 'true'
  process.env.HF_EMBEDDING_MODEL = 'BAAI/bge-small-en-v1.5'
  try {
    globalThis.fetch = async (_url, options) => {
      const { inputs } = JSON.parse(options.body)
      const embedding = inputs.startsWith('Represent this sentence') ? [1, 0] : inputs === 'first' ? [0, 1] : [1, 0]
      return new Response(JSON.stringify(embedding), { status: 200 })
    }
    assert.deepEqual(await rerankByMeaning('question', ['first', 'second'], x => x), ['second', 'first'])
    globalThis.fetch = async () => new Response('unavailable', { status: 503 })
    assert.deepEqual(await rerankByMeaning('question', ['first', 'second'], x => x), ['first', 'second'])
    globalThis.fetch = async () => new Response('[0,0]', { status: 200 })
    assert.deepEqual(await rerankByMeaning('question', ['first', 'second'], x => x), ['first', 'second'])
  } finally {
    globalThis.fetch = originalFetch
    for (const [name, value] of Object.entries({ HF_TOKEN: saved.token, HF_RERANK_ENABLED: saved.enabled, HF_EMBEDDING_MODEL: saved.model })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value
    }
  }
})
