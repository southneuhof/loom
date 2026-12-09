import type { VNodeChild } from 'vue'
import type { CollectionLoadContext, Load, RecordIdentity, RecordLoadContext } from './load'
import type { RawSchema } from './schema'
import type { CollectionMeta, CollectionResult, RecordResult } from './results'
import type { QueryNamespace, QueryValues } from './query'
import type { DetailDefinition, DetailFieldEntry } from './details'
import type { TableColumnEntry, TableDefinition } from './tables'
import type { SubmitError } from './results'
import type { SourceGuard } from '../resources/sourceGuard'

interface CollectionQueryOptions<TQuery extends object> {
  namespace?: QueryNamespace
  querySchema?: RawSchema<object, TQuery>
  pagination?: 'auto' | 'always' | false
  pageSizeOptions?: readonly number[]
  defaultPageSize?: number
  reorderable?: boolean
}

interface CollectionOptions<TQuery extends object> extends CollectionQueryOptions<TQuery> {
  meta?: CollectionMeta
  searchParameters?: Record<string, unknown>
  resource?: string
  query?: TQuery
}

type CollectionSource<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> =
  | { data: TRecord[]; load?: never }
  | { load: Load<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>; data?: never }

export type CollectionSourceOptions<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> = CollectionOptions<TQuery> & CollectionSource<TRecord, TQuery> & { sourceGuard?: SourceGuard<TRecord, CollectionLoadContext<TQuery>> }

export interface CollectionSlotProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> {
  records: TRecord[]
  meta?: CollectionMeta
  /** Query-specific auxiliary data returned with the cached collection. */
  context?: unknown
  loading: boolean
  error?: SubmitError
  empty: boolean
  query: TQuery
  refresh: () => Promise<void>
  updateQuery: (patch: QueryValues) => void
}

interface TablePresentationOptions<
  TRecord extends object = Record<string, unknown>,
  TQuery extends object = Record<string, unknown>,
  TContext extends object = Readonly<Record<string, unknown>>,
> extends CollectionQueryOptions<TQuery>, TableDefinition<TRecord, Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>, TContext> {
  density?: 'comfortable' | 'compact'
  /** Minimum resizable width in pixels. */
  minColumnWidth?: number
  /**
   * Maximum rendered width in pixels for a data column value. Longer text stays
   * on one line and truncates with an ellipsis, and the full value remains
   * available through the cell tooltip. Defaults to 360.
   */
  maxColumnWidth?: number
  /** Controlled visible data-column keys. */
  visibleColumns?: readonly string[]
  /** Controlled data-column widths in pixels. */
  columnSizing?: Readonly<Record<string, number>>
  rowKey?: string | ((record: TRecord) => string | number)
  footerRows?: readonly TableFooterRow[]
}

export type TableProps<
  TRecord extends object = Record<string, unknown>,
  TQuery extends object = Record<string, unknown>,
  TContext extends object = Readonly<Record<string, unknown>>,
> = TablePresentationOptions<TRecord, TQuery, TContext> & CollectionSourceOptions<TRecord, TQuery>

export interface TreeRowContext {
  key: string
  depth: number
  parentKey: string | null
  hasChildren: boolean
  expanded: boolean
  toggleExpanded: () => void
}

type TreeExpansionOptions = {
  expandedKeys?: readonly string[]
  defaultExpandedKeys?: readonly string[]
}

export type TreePresentationOptions<TRecord extends object> = {
  rowKey: string | ((record: TRecord) => string | number)
  children: (record: TRecord) => readonly TRecord[]
  treeColumn: string
} & TreeExpansionOptions

export interface TableFooterCell {
  text?: string | number
  render?: () => VNodeChild
  colSpan?: number
  align?: 'start' | 'center' | 'end'
  class?: string
}

export type TableFooterRow<TColumnKey extends string = string> = { key: string | number; class?: string } & (
  | { cells: Readonly<Partial<Record<TColumnKey, TableFooterCell>>>; fullWidth?: never }
  | { cells?: never; fullWidth: Omit<TableFooterCell, 'colSpan'> }
)

export interface TreeRowScope<TRecord extends object> {
  record: TRecord
  index: number
  tree: TreeRowContext
}

export type SubtreeFooterRows<TRecord extends object> = (scope: TreeRowScope<TRecord>) => readonly TableFooterRow[] | undefined

export type TreeTableProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> =
  Omit<TableProps<TRecord, TQuery, TContext>, 'reorderable' | 'rowKey'> &
  CollectionSource<TRecord, TQuery> &
  TreePresentationOptions<TRecord> & { subtreeFooterRows?: SubtreeFooterRows<TRecord> }

export interface TableContentProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends TablePresentationOptions<TRecord, TQuery, TContext> {
  records: TRecord[]
  meta?: CollectionMeta
  /** Query-specific auxiliary data returned with the cached collection. */
  resultContext?: unknown
  loading: boolean
  error?: SubmitError
  empty: boolean
  query: TQuery
  /** Collection refresh action exposed to a ready custom collection slot. */
  refresh?: () => Promise<void>
  /** Collection query action exposed to a ready custom collection slot. */
  updateQuery?: (patch: QueryValues) => void
}

export type TreeTableContentProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> = Omit<
  TableContentProps<TRecord, TQuery, TContext>,
  'reorderable' | 'rowKey'
> &
  TreePresentationOptions<TRecord> & { subtreeFooterRows?: SubtreeFooterRows<TRecord> }

export interface RowReorderPayload<TRecord extends object = Record<string, unknown>> {
  rows: TRecord[]
  oldIndex: number
  newIndex: number
  moved: TRecord
  query: QueryValues
}

interface DetailOptions<TRecord extends object, TContext extends object> extends DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext> {
  sourceGuard?: SourceGuard<TRecord, RecordLoadContext>
  recordIdentity?: (record: TRecord) => RecordIdentity
  id?: RecordIdentity
  searchParameters?: Record<string, unknown>
  resource?: string
  /** View identity below the resource and record cache owner. */
  namespace?: QueryNamespace
}

type DetailSource<TRecord extends object> = { data: TRecord; load?: never } | { load: Load<RecordLoadContext, RecordResult<TRecord>>; data?: never }

export type DetailProps<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> = DetailOptions<TRecord, TContext> & DetailSource<TRecord>
