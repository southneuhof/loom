import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'
import { compileTemplate, parse } from 'vue/compiler-sfc'
import { expect, it } from 'vitest'
import packageJson from '../../package.json'

const packageRoot = resolve(__dirname, '../..')
const sourceRoot = join(packageRoot, 'src')
const within = (path: string, directory: string) => path === directory || path.startsWith(directory + '/')
const sourcePath = (file: string) => relative(sourceRoot, file).split(sep).join('/')
const isTestPath = (path: string) => /(?:^|\/)(?:__tests__|__type-tests__|__mocks__|test|tests)(?:\/|$)|\.(?:spec|test|type-test)\./.test(path)
const files = readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(?:ts|tsx|vue)$/.test(entry.name))
  .map((entry) => sourcePath(join(entry.parentPath, entry.name)))
  .sort()
const productionFiles = files.filter((file) => !isTestPath(file))
const sourceFiles = new Set(files)
const productionSet = new Set(productionFiles)
const exportEntries: [string, unknown][] = Object.entries(packageJson.exports)
const packageEntries = new Map<string, string>(exportEntries.flatMap(([key, target]) =>
  typeof target === 'string'
    ? [[key === '.' ? packageJson.name : packageJson.name + key.slice(1), sourcePath(resolve(packageRoot, target))]]
    : [],
))

interface ImportEdge {
  target: string
  runtime: boolean
}

function importTarget(file: string, specifier: string): string {
  const entry = packageEntries.get(specifier)
  if (entry) return entry
  if (!specifier.startsWith('.')) return specifier
  const path = sourcePath(resolve(sourceRoot, dirname(file), specifier))
  const tsPath = path.replace(/\.jsx?$/, '.ts')
  return [path, tsPath, path.replace(/\.jsx$/, '.tsx'), path + '.ts', path + '.tsx', path + '.vue', path + '/index.ts', path + '/index.tsx']
    .find((candidate) => sourceFiles.has(candidate)) ?? path
}

function importsOf(file: string): ImportEdge[] {
  const source = readFileSync(join(sourceRoot, file), 'utf8')
  const edges: ImportEdge[] = []
  const add = (specifier: string, runtime: boolean) => edges.push({ target: importTarget(file, specifier), runtime })

  function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly
      add(node.moduleSpecifier.text, !typeOnly)
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteralLike(node.moduleReference.expression)) {
      add(node.moduleReference.expression.text, !node.isTypeOnly)
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
      add(node.argument.literal.text, false)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const specifier = node.arguments[0]
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        throw new Error(`${file} uses a dynamic import without a literal path`)
      }
      add(specifier.text, true)
    }
    ts.forEachChild(node, visit)
  }

  function visitScript(script: string, kind?: ts.ScriptKind) {
    visit(ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true, kind))
  }

  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: file })
    if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)
    for (const script of [descriptor.script, descriptor.scriptSetup]) {
      if (!script) continue
      if (script.src) add(script.src, true)
      visitScript(script.content, script.lang === 'tsx' || script.lang === 'jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    }
    const template = descriptor.template?.content
    if (template?.includes('import')) {
      const result = compileTemplate({
        source: template,
        filename: file,
        id: file,
        compilerOptions: { expressionPlugins: ['typescript'] },
      })
      if (result.errors.length) throw new Error(`${file}: ${result.errors.join('\n')}`)
      visitScript(result.code, ts.ScriptKind.TS)
    }
  } else {
    visitScript(source)
  }
  return edges
}

const graph = new Map(productionFiles.map((file) => [file, importsOf(file)]))

it.each([
  {
    rule: 'keeps base components decoupled from framework and app layers',
    from: ['components/base'],
    forbidden: ['adapters', 'runtime', 'router', 'components/composites', 'vue-router'],
  },
  {
    rule: 'keeps input components decoupled from composite workflows',
    from: ['components/inputs'],
    forbidden: ['components/composites'],
  },
  {
    rule: 'keeps views private to their directory and the public entry point',
    from: [''],
    except: ['components/views', 'index.ts'],
    forbidden: ['components/views'],
    allow: (file: string, edge: ImportEdge) =>
      within(file, 'resources') && edge.target === 'components/views/contracts.ts' && !edge.runtime,
  },
  {
    rule: 'keeps form renderers, inputs, and composites decoupled from display',
    from: ['renderers/form.ts', 'components/inputs', 'components/composites'],
    forbidden: ['display'],
  },
])('$rule', ({ from, except = [], forbidden, allow = () => false }) => {
  const violations = [...graph].flatMap(([file, edges]) => {
    if (!from.some((directory) => directory === '' || within(file, directory))) return []
    if (except.some((path) => within(file, path))) return []
    return edges
      .filter((edge) => forbidden.some((path) => within(edge.target, path)) && !allow(file, edge))
      .map(({ target }) => `${file} imports ${target}`)
  })
  expect(violations).toEqual([])
})

it('keeps foundational contracts free of outward imports and re-exports', () => {
  const violations = files.filter((file) => within(file, 'contracts')).flatMap((file) =>
    (graph.get(file) ?? importsOf(file))
      .filter(({ target }) => !within(target, 'contracts'))
      .map(({ target }) => `${file} imports ${target}`),
  )
  expect(violations).toEqual([])
})

it('has no runtime import cycles, including lazy imports', () => {
  const active = new Set<string>()
  const visited = new Set<string>()
  const cycles: string[] = []

  function visit(file: string) {
    if (active.has(file)) {
      const path = [...active]
      cycles.push(path.slice(path.indexOf(file)).concat(file).join(' -> '))
      return
    }
    if (visited.has(file)) return

    active.add(file)
    for (const { target, runtime } of graph.get(file) ?? []) {
      if (runtime && productionSet.has(target)) visit(target)
    }
    active.delete(file)
    visited.add(file)
  }

  for (const file of productionFiles) visit(file)
  expect(cycles).toEqual([])
})

it('exports only explicit production entry points and keeps test modules private', () => {
  const invalidExports = exportEntries.flatMap(([key, target]) =>
    key.includes('*') || typeof target !== 'string' || !target.startsWith('./src/') || target.includes('*')
      || !productionSet.has(sourcePath(resolve(packageRoot, target)))
      ? [`${key} -> ${JSON.stringify(target)}`]
      : [],
  )
  const testImports = [...graph].flatMap(([file, edges]) => edges
    .filter(({ target }) => sourceFiles.has(target) && isTestPath(target))
    .map(({ target }) => `${file} imports ${target}`),
  )
  expect([...invalidExports, ...testImports]).toEqual([])
})
