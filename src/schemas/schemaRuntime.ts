import type { RawSchema, RawSchemaOutput, SchemaParseResult } from './contracts'
import type { SchemaIssue } from '../contracts/results'
import type { ZodType } from 'zod'

type ZodParseContext = NonNullable<Parameters<ZodType['parseAsync']>[1]>

type SchemaRecord = Record<PropertyKey, unknown>

interface RuntimeSchema extends SchemaRecord {
  shape?: unknown
  _def?: unknown
  parseAsync?: (input: unknown) => Promise<unknown>
}

interface SchemaDefinition extends SchemaRecord {
  type?: unknown
  innerType?: unknown
  in?: unknown
  out?: unknown
  values?: unknown
  entries?: unknown
  options?: unknown
  catchall?: unknown
}

export interface SchemaRuntime<TOutput extends object> {
  readonly inputKeys: readonly string[]
  readonly requiredKeys: ReadonlySet<string>
  readonly parseAsync: (input: unknown) => Promise<SchemaParseResult<TOutput>>
}

const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor'])

function isRecord(value: unknown): value is SchemaRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function schemaRecord(value: unknown): RuntimeSchema | undefined {
  if (!isRecord(value)) return undefined
  return value as RuntimeSchema
}

function definitionOf(schema: RuntimeSchema): SchemaDefinition | undefined {
  return isRecord(schema._def) ? schema._def as SchemaDefinition : undefined
}

function typeTag(schema: RuntimeSchema): string {
  const type = definitionOf(schema)?.type
  return typeof type === 'string' ? type : ''
}

function innerSchema(schema: RuntimeSchema, side: 'in' | 'out' | 'required' = 'in'): RuntimeSchema | undefined {
  const tag = typeTag(schema)
  const definition = definitionOf(schema)
  if (!definition) return undefined
  if (tag === 'pipe') {
    const input = schemaRecord(definition.in)
    return side === 'out' || (side === 'required' && input && typeTag(input) === 'transform')
      ? schemaRecord(definition.out)
      : input
  }
  if (['optional', 'nullable', 'default', 'catch', 'prefault', 'nonoptional', 'readonly'].includes(tag)) {
    return schemaRecord(definition.innerType)
  }
  return undefined
}

function discoverObject(schema: RuntimeSchema, side: 'in' | 'out' = 'in'): { schema: RuntimeSchema; shape: Record<string, unknown> } | undefined {
  const seen = new Set<RuntimeSchema>()
  let current: RuntimeSchema | undefined = schema

  while (current && !seen.has(current)) {
    seen.add(current)
    if (isRecord(current.shape)) return { schema: current, shape: current.shape }
    current = innerSchema(current, side)
  }

  return undefined
}

function unwrapInputSchema(schema: RuntimeSchema): RuntimeSchema {
  const seen = new Set<RuntimeSchema>()
  let current = schema

  while (!seen.has(current)) {
    seen.add(current)
    const next = innerSchema(current)
    if (!next) return current
    current = next
  }

  return current
}

function isRequiredInput(schema: RuntimeSchema): boolean {
  const seen = new Set<RuntimeSchema>()
  let current = schema

  while (!seen.has(current)) {
    seen.add(current)
    const tag = typeTag(current)
    if (tag === 'optional' || tag === 'default' || tag === 'catch' || tag === 'prefault') return false
    const next = innerSchema(current, 'required')
    if (!next) return true
    current = next
  }

  return true
}

function stringOptions(schema: RuntimeSchema): string[] | undefined {
  const tag = typeTag(schema)
  const definition = definitionOf(schema)

  if (tag === 'literal') {
    const values = definition?.values
    if (Array.isArray(values) && values.every((value) => typeof value === 'string')) return [...new Set(values)]
    return undefined
  }

  if (tag === 'union') {
    const options = definition?.options
    if (!Array.isArray(options)) return undefined
    const result = options.map((option) => {
      const optionSchema = schemaRecord(option)
      return optionSchema ? stringOptions(unwrapInputSchema(optionSchema)) : undefined
    })
    if (result.some((option) => !option || option.length !== 1)) return undefined
    return [...new Set(result.flatMap((option) => option ?? []))]
  }

  if (tag === 'enum') {
    const entries = definition?.entries
    if (isRecord(entries)) {
      const strings = Object.values(entries).filter((value): value is string => typeof value === 'string')
      return strings.length > 0 ? [...new Set(strings)] : undefined
    }
  }

  return undefined
}

export function assertSafeFieldKey(key: PropertyKey, code = 'SURFACE_OPTION_INVALID'): void {
  if (typeof key !== 'string' || unsafeKeys.has(key) || (key.length > 0 && Number.isFinite(Number(key)))) {
    throw new Error(`[loom][${code}] Form field key "${String(key)}" must be a named object property.`)
  }
}

function normalizeIssues(value: unknown): SchemaIssue[] | undefined {
  if (!isRecord(value) || !Array.isArray(value.issues)) return undefined
  const issues: SchemaIssue[] = []

  for (const issueValue of value.issues) {
    if (!isRecord(issueValue) || !Array.isArray(issueValue.path) || typeof issueValue.message !== 'string') return undefined
    const path = issueValue.path.map((part) => {
      if (typeof part === 'string' || typeof part === 'number') return part
      if (typeof part === 'symbol') return String(part)
      throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Schema issue paths must contain property keys.')
    })
    issues.push({ path, message: issueValue.message })
  }

  return issues
}

function assertFiniteObjectInput(schema: RuntimeSchema): Record<string, unknown> {
  const objectInput = discoverObject(schema)
  if (!objectInput) {
    throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema input must be a discoverable finite object.')
  }

  const definition = definitionOf(objectInput.schema)
  const catchall = schemaRecord(definition?.catchall)
  if (catchall && typeTag(catchall) !== 'never') {
    throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema input must reject unknown object keys.')
  }

  const shape = objectInput.shape

  for (const key of Reflect.ownKeys(shape)) {
    assertSafeFieldKey(key, 'FORM_SCHEMA_INPUT_UNSUPPORTED')
  }

  return shape
}

export function createSchemaRuntime<TSchema extends RawSchema<object, object>>(
  schema: TSchema,
): SchemaRuntime<RawSchemaOutput<TSchema>> {
  const runtime = schemaRecord(schema)
  if (!runtime || typeof runtime.parseAsync !== 'function') {
    throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema must be a raw Zod object schema.')
  }

  const parseSchemaAsync: (
    input: unknown,
    params?: ZodParseContext,
  ) => ReturnType<typeof schema.parseAsync> = schema.parseAsync.bind(schema)
  const shape = assertFiniteObjectInput(runtime)
  const inputKeys = Object.keys(shape)
  const requiredKeys = new Set<string>()
  for (const key of inputKeys) {
    const field = schemaRecord(shape[key])
    if (!field) {
      throw new Error(`[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema field "${key}" must be a Zod schema.`)
    }
    if (isRequiredInput(field)) requiredKeys.add(key)
  }

  return {
    inputKeys,
    requiredKeys,
    parseAsync: async (input) => {
      try {
        const data = await parseSchemaAsync(input, {
          error: (issue) => issue.input == null ? 'This field is required.' : undefined,
        })
        if (!isRecord(data)) {
          return { success: false, issues: [{ path: [], message: 'Expected the schema to produce an object.' }] }
        }
        return { success: true, data }
      } catch (error) {
        const issues = normalizeIssues(error)
        if (!issues) throw error
        return { success: false, issues }
      }
    },
  }
}

export function schemaSortByValues(schema: RawSchema): readonly string[] | undefined {
  const runtime = schemaRecord(schema)
  const objectInput = runtime ? discoverObject(runtime) : undefined
  if (!objectInput) return undefined
  const sortBy = schemaRecord(objectInput.shape.sort_by)
  return sortBy ? stringOptions(unwrapInputSchema(sortBy)) : undefined
}

export function schemaOutputKeys(schema: RawSchema): readonly string[] | undefined {
  const runtime = schemaRecord(schema)
  const output = runtime ? discoverObject(runtime, 'out') : undefined
  if (!output) return undefined
  const keys = Reflect.ownKeys(output.shape)
  const stringKeys: string[] = []
  for (const key of keys) {
    if (typeof key !== 'string') return undefined
    stringKeys.push(key)
  }
  return stringKeys
}
