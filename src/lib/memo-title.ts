export function memoTitle(text: string, fileName: string): string {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  // Read the memo header before considering letterhead or a filename.
  const header = lines.slice(0, 45)
  for (const [index, line] of header.entries()) {
    const match = /^(?:subject|re|title|paksa)\s*(?:[:–—-]\s*(.*)|$)/i.exec(line)
    if (match) {
      const subject = match[1]?.trim() || header[index + 1]
      if (subject) return subject.slice(0, 191)
    }
  }
  const heading = header.find(line => !/^(?:to|from|date|para|mula)\s*:/i.test(line) &&
    !/^(?:republic of|office of|north eastern mindanao state university|memorandum(?:\s+(?:no\.|number|circular))?\s*[\d .,-]*$|memo$)/i.test(line))
  return (heading || header[0] || fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')).slice(0, 191)
}
