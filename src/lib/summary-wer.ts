export function summaryWords(text: string) {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

// Minimum word insertions, deletions and substitutions using one row of memory.
export function summaryEdits(reference: string[], generated: string[]) {
  const row = Array.from({length: generated.length + 1}, (_, index) => index)
  for (let i = 0; i < reference.length; i++) {
    let diagonal = row[0]
    row[0] = i + 1
    for (let j = 1; j < row.length; j++) {
      const above = row[j]
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + Number(reference[i] !== generated[j - 1]))
      diagonal = above
    }
  }
  return row[generated.length]
}
