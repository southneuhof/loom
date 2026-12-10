import type { VNodeChild } from 'vue'
import type { CollectionLoadContext, Load, RecordIdentity, RecordLoadContext } from '../../contracts/load'
import type { RawSchema } from '../../schemas/contracts'
import type { CollectionMeta, CollectionResult, RecordResult, SubmitError } from '../../contracts/results'
import type { QueryNamespace, QueryValues } from '../../query/contracts'
import type { DetailDefinition, DetailFieldEntry } from '../../details/contracts'
import type { TableColumnEntry, TableDefinition } from '../../tables/contracts'
import type { SourceGuard } from '../../resources/sourceGuard'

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
  minColumnWidth?: number
  maxColumnWidth?: number
  visibleColumns?: readonly string[]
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
  resultContext?: unknown
  loading: boolean
  error?: SubmitError
  empty: boolean
  query: TQuery
  refresh?: () => Promise<void>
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
  namespace?: QueryNamespace
}

type DetailSource<TRecord extends object> = { data: TRecord; load?: never } | { load: Load<RecordLoadContext, RecordResult<TRecord>>; data?: never }

export type DetailProps<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> = DetailOptions<TRecord, TContext> & DetailSource<TRecord>
