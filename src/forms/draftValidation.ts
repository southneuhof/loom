import type { FormValidationTrigger, FormValidatorDescriptor } from './contracts'
import type { SchemaIssue } from '../contracts/results'
import type { SchemaParseResult } from '../schemas/contracts'
import type { SchemaRuntime } from '../schemas/schemaRuntime'
import { cloneEditable, snapshotDraft } from './draftValues'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Validation failed unexpectedly.'
}

function isIssue(value: unknown): value is SchemaIssue {
  return typeof value === 'object' && value !== null
    && 'path' in value && Array.isArray(value.path)
    && value.path.every((part) => typeof part === 'string' || typeof part === 'number')
    && 'message' in value && typeof value.message === 'string'
}

export function activeValidators<TInput extends object, TOutput extends object, TContext extends object>(
  validators: readonly FormValidatorDescriptor<TInput, TOutput, TContext>[] | undefined,
  trigger: FormValidationTrigger,
) {
  return (validators ?? []).filter((validator) => (validator.triggers ?? ['submit']).includes(trigger))
}

export async function validateDraft<TInput extends object, TOutput extends object, TContext extends object>(options: {
  runtime: SchemaRuntime<TOutput>
  values: Readonly<Record<string, unknown>>
  omit: ReadonlySet<string>
  validators: readonly FormValidatorDescriptor<TInput, TOutput, TContext>[]
  initial: object
  context: TContext
  field?: string
  signal: AbortSignal
}): Promise<SchemaParseResult<TOutput>> {
  try {
    const candidate = Object.fromEntries(options.runtime.inputKeys
      .filter((key) => Object.hasOwn(options.values, key) && !options.omit.has(key))
      .map((key) => [key, cloneEditable(options.values[key])]))
    const parsed = await options.runtime.parseAsync(candidate)
    if (!parsed.success || options.signal.aborted || !options.validators.length) return parsed

    const draft = snapshotDraft<TInput>(options.values)
    const initial = snapshotDraft<TInput>(options.initial)
    const issues = (await Promise.all(options.validators.map(async (validator) => {
      try {
        const result = await validator.validate({
          data: parsed.data,
          draft,
          initial,
          context: options.context,
          ...(options.field === undefined ? {} : { field: options.field }),
          signal: options.signal,
        })
        const entries = result == null ? [] : Array.isArray(result) ? result : [result]
        return entries.map((issue) => {
          if (!isIssue(issue)) {
            throw new Error(`[loom][SURFACE_OPTION_INVALID] Form validator for field "${validator.path?.[0] ?? 'form'}" must return an issue or an array of issues.`)
          }
          return { ...issue, path: [...issue.path] }
        })
      } catch (error) {
        return options.signal.aborted ? [] : [{ path: validator.path ?? [], message: messageOf(error), kind: 'operational' as const }]
      }
    }))).flat()
    return issues.length ? { success: false, issues } : parsed
  } catch (error) {
    return { success: false, issues: [{ path: [], message: messageOf(error), kind: 'operational' }] }
  }
}
