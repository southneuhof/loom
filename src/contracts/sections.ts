interface Section {
  readonly title: string
  readonly description?: string
  readonly fields: readonly string[]
}

export function assertSections(
  sections: unknown,
  keys: ReadonlySet<string>,
  owner: 'Form' | 'Detail',
  invalidOption: (member: string, expected: string) => never,
): void {
  if (sections === undefined) return
  if (!Array.isArray(sections)) invalidOption('sections', 'an array of section descriptors')
  const used = new Set<string>()
  for (const [index, section] of sections.entries()) {
    const path = `sections[${index}]`
    if (typeof section !== 'object' || section === null || Array.isArray(section)) invalidOption(path, 'a section object')
    for (const member of Object.keys(section)) {
      if (!['title', 'description', 'fields'].includes(member)) invalidOption(`${path}.${member}`, `a ${owner}Section member`)
    }
    if (typeof section.title !== 'string' || section.title.trim().length === 0) invalidOption(`${path}.title`, 'a nonempty string')
    if (section.description !== undefined && typeof section.description !== 'string') invalidOption(`${path}.description`, 'a string')
    if (!Array.isArray(section.fields)) invalidOption(`${path}.fields`, 'an array of field keys')
    for (const key of section.fields) {
      if (typeof key !== 'string' || !keys.has(key)) {
        invalidOption(`${path}.fields`, `declared ${owner.toLowerCase()} field keys (unknown key "${String(key)}")`)
      }
      if (used.has(key)) invalidOption(`${path}.fields`, `unique field keys (duplicate key "${key}")`)
      used.add(key)
    }
  }
}

export function groupSections<T>(entries: readonly T[], keyOf: (entry: T) => string, sections?: readonly Section[]) {
  const groups: { key: string; title?: string; description?: string; entries: readonly T[] }[] = []
  if (!sections?.length) {
    groups.push({ key: 'default', entries })
    return groups
  }

  const remaining = new Map(entries.map((entry) => [keyOf(entry), entry]))
  for (const [index, section] of sections.entries()) {
    const members = section.fields.flatMap((key) => {
      const entry = remaining.get(key)
      remaining.delete(key)
      return entry === undefined ? [] : [entry]
    })
    if (members.length) groups.push({ key: `section-${index}`, title: section.title, description: section.description, entries: members })
  }
  if (remaining.size) groups.push({ key: 'section-remaining', entries: [...remaining.values()] })
  return groups
}
