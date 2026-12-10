import type { SchemaIssue } from '../contracts/results'

export type FormPath = SchemaIssue['path']
export type IssueSource = 'control' | 'schema' | 'server'
export type FormIssue = SchemaIssue & { readonly source: IssueSource }
export type IssueIndex = ReadonlyMap<string, readonly FormIssue[]>

export function pathKey(path: FormPath): string {
  return JSON.stringify(path)
}

export function allIssues(index: IssueIndex): FormIssue[] {
  return Array.from(index.values()).flat()
}

export function issueKey(source: IssueSource, path: FormPath): string {
  return JSON.stringify([source, path])
}

function addIssue(index: Map<string, readonly FormIssue[]>, issue: FormIssue): void {
  const key = issueKey(issue.source, issue.path)
  const existing = index.get(key) ?? []
  if (!existing.some(({ message, kind }) => message === issue.message && kind === issue.kind)) {
    index.set(key, [...existing, issue])
  }
}

export function indexIssues(index: IssueIndex, remove: (issue: FormIssue) => boolean, added: readonly FormIssue[] = []): IssueIndex {
  const next = new Map<string, readonly FormIssue[]>()
  for (const [key, issues] of index) {
    const retained = issues.filter((issue) => !remove(issue))
    if (retained.length) next.set(key, retained)
  }
  for (const issue of added) addIssue(next, issue)
  return next
}

export function remapIssues(index: IssueIndex, remap: (issue: FormIssue) => FormPath | undefined): IssueIndex {
  const next = new Map<string, readonly FormIssue[]>()
  for (const issue of allIssues(index)) {
    const path = remap(issue)
    if (path) addIssue(next, { ...issue, path })
  }
  return next
}
