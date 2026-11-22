export type Passage = { announcementId: number; label: string; excerpt: string; score: number }

const ignored = new Set('the and for are what when where how does from with about your this that student students university please'.split(' '))
export function searchTerms(question: string) {
  return [...new Set(question.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter(term => term.length >= 3 && !ignored.has(term))
}

export function bestPassage(id: number, title: string, content: string, keywords: string[]): Passage | null {
  const words = content.trim().split(/\s+/u)
  const titleScore = keywords.filter(k => title.toLowerCase().includes(k)).length
  let best: Passage | null = null
  for (let start = 0; start < words.length; start += 65) {
    const excerpt = words.slice(start, start + 85).join(' ')
    if (!excerpt) continue
    const text = excerpt.toLowerCase()
    const score = keywords.filter(k => text.includes(k)).length * 3 + titleScore
    if (score && (!best || score > best.score)) {
      best = { announcementId: id, label: title + ', passage ' + (1 + start / 65), excerpt, score }
    }
    if (start + 85 >= words.length) break
  }
  return best
}
