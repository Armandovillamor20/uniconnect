export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return
  const { publishDue } = await import('./lib/publication')
  const state = globalThis as typeof globalThis & { publicationTimer?: NodeJS.Timeout }
  if (state.publicationTimer) return
  let running = false
  async function tick() {
    if (running) return
    running = true
    try { await publishDue() } catch (error) { console.error('Scheduled publication failed', error) }
    finally { running = false }
  }
  state.publicationTimer = setInterval(tick, 30000)
  state.publicationTimer.unref()
  void tick()
}
