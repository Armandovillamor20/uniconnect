/**
 * OPTIONAL Hugging Face feature-extraction reranking.
 * Fails open: original relevance-sorted candidates are retained if the
 * account/model is unavailable, quota exceeded, or an endpoint times out.
 * This is for retrieval, NOT a generative reranker or a trained model.
 */
function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) return 0
  let dot = 0, aa = 0, bb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    aa += a[i] * a[i]
    bb += b[i] * b[i]
  }
  return aa && bb ? dot / (Math.sqrt(aa) * Math.sqrt(bb)) : 0
}

async function embed(text: string, token: string, model: string): Promise<number[]> {
  const response = await fetch(
    `https://router.huggingface.co/hf-inference/models/${model.split('/').map(encodeURIComponent).join('/')}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs: text.slice(0, 1000), options: { wait_for_model: false } }),
      signal: AbortSignal.timeout(6500),
    },
  )
  if (!response.ok) throw new Error(`Hugging Face HTTP ${response.status}`)
  const data: unknown = await response.json()
  // Feature extraction outputs can be a flat vector or token-level vectors.
  if (!Array.isArray(data) || data.length === 0) throw new Error('Empty embedding')
  if (data.every(x => typeof x === 'number')) return data as number[]
  if (data.every(x => Array.isArray(x) && x.every(y => typeof y === 'number'))) {
    const tokens = data as number[][]
    const width = tokens[0]?.length ?? 0
    if (!width || tokens.some(v => v.length !== width)) throw new Error('Invalid embedding shape')
    return Array.from({ length: width }, (_, i) =>
      tokens.reduce((sum, vec) => sum + vec[i], 0) / tokens.length)
  }
  throw new Error('Unexpected Hugging Face embedding format')
}

export async function rerankByMeaning<T>(
  query: string, candidates: T[], getText: (item: T) => string,
): Promise<T[]> {
  const token = process.env.HF_TOKEN?.trim()
  if (process.env.HF_RERANK_ENABLED !== 'true' || !token || candidates.length < 2) return candidates
  const model = process.env.HF_EMBEDDING_MODEL?.trim() || 'BAAI/bge-small-en-v1.5'
  try {
    const vectors = await Promise.all([
      embed(model.toLowerCase().includes('bge-small-en-v1.5') ? `Represent this sentence for searching relevant passages: ${query}` : query, token, model),
      ...candidates.slice(0, 8).map(item => embed(getText(item), token, model)),
    ])
    const [questionVector, ...documentVectors] = vectors
    if (!questionVector.length || vectors.some(vector => vector.length !== questionVector.length || vector.some(value => !Number.isFinite(value))) || vectors.some(vector => vector.every(value => value === 0))) throw new Error('Incompatible or empty embedding vectors')
    const ordered = candidates.slice(0, 8).map((item, i) => ({ item, score: cosine(questionVector, documentVectors[i]) }))
      .sort((a, b) => b.score - a.score).map(x => x.item)
    return [...ordered, ...candidates.slice(8)]
  } catch (error) {
    console.warn('Hugging Face semantic reranking skipped:', error instanceof Error ? error.message : error)
    return candidates
  }
}

