export interface SourceGuard<TRecord extends object, TLoadContext> {
  beforeLoad(context: TLoadContext): void
  record(record: TRecord): void
}

export function composeSourceGuards<TRecord extends object, TLoadContext>(
  source?: SourceGuard<TRecord, TLoadContext>,
  extra?: SourceGuard<TRecord, TLoadContext>,
): SourceGuard<TRecord, TLoadContext> | undefined {
  if (!source || !extra) return source ?? extra
  return {
    beforeLoad(context) { source.beforeLoad(context); extra.beforeLoad(context) },
    record(record) { source.record(record); extra.record(record) },
  }
}
