type Audience = {
  targetPrograms: string | null
  targetYearLevels: string | null
  targetDepartments: string | null
}
type Reader = { role: string; verified?: boolean; program?: string | null; yearLevel?: string | null; department?: string | null }

export function matchesAudience(a: Audience, reader: Reader) {
  const pairs = [[a.targetPrograms, reader.program], [a.targetYearLevels, reader.yearLevel], [a.targetDepartments, reader.department]]
  return pairs.every(([targets, value]) => !targets?.trim() || (reader.verified === true && !!value &&
    targets.split(',').some(entry => entry.trim().toLowerCase() === value.trim().toLowerCase())))
}

export function canRead(a: (Audience & { status: string }) | null, reader: Reader) {
  if (['ADMIN', 'OFFICE', 'SUPER_ADMIN'].includes(reader.role)) return true
  return reader.role === 'STUDENT' && !!a && a.status === 'PUBLISHED' && matchesAudience(a, reader)
}
