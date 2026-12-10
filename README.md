# @southneuhof/loom

Loom provides Vue forms, tables, detail displays, resource binding, and common
page views. The application owns routes, transport, workflow behavior, and
backend authorization.

Follow the [current direct module authoring path](../../docs/resource_system_overhaul/ARCHITECTURE.md#direct-module-authoring)
for the active Loom contract. This README links to package examples and checks.

## Install the framework

Install `FrameworkPlugin` once. Supply only the adapters and registries that the
application uses:

```ts
import { FrameworkPlugin } from '@southneuhof/loom'

app.use(FrameworkPlugin, {
  adapters,
  renderers: { display: appDisplayRenderers },
  uiDefaults,
})
```

## Define surfaces

Use a raw schema for each operation. Define form input, table columns, and
detail fields independently:

```ts
import { defineDetail, defineForm, defineTable } from '@southneuhof/loom'

const labels = { name: 'Name', status: 'Status' }
const statusOptions = { active: { label: 'Active' }, inactive: { label: 'Inactive' } }
const statusDisplay = { renderer: 'chip' as const, props: { options: statusOptions } }
const statusChoices = Object.entries(statusOptions).map(([id, { label }]) => ({ id, name: label }))

export const usersTable = defineTable({
  schema: userRecordSchema,
  labels,
  columns: {
    name: { sortable: true },
    status: { ...statusDisplay },
  },
})

export const userDetail = defineDetail({
  schema: userRecordSchema,
  labels,
  fields: {
    name: {},
    status: { ...statusDisplay },
  },
})

export const createUserForm = defineForm({
  schema: createUserSchema,
  labels,
  fields: {
    name: { renderer: 'text' },
    status: { renderer: 'select', props: { data: statusChoices, pick: 'id', view: 'name' } },
  },
  submit: userActions.create,
})
```

Each map is ordered and checked against its own schema. Form fields are input
definitions. Table columns and detail fields are display definitions. Share a
plain fragment with object spread when the same display behavior is needed in
both maps. Every form field declares its renderer. Its flat `props` object uses
the selected component's public props; put loaders such as `load` and
`namespace` in that object. The schema supplies requiredness but does not infer
renderers or choices.

A custom input that owns its own data set uses `useLoader` for reads. It shares
the installed query client's deduplication, cancellation, retry, and terminal
failure feedback. Keep the loader's `enabled` setting separate from an input's
interaction `disabled` prop.

With no display renderer, Loom renders scalar values as text and nullish values
as `-`. Dates need an explicit format. Structured values need a renderer or an
accessor/formatter that returns displayable text. Do not return raw objects for
text display.

## Bind a resource

`defineResource` takes one declaration object. Every standard operation needs
an explicit permission string or `null`. Expose the definition from the resource module.

```ts
import { defineResource } from '@southneuhof/loom'

export const users = defineResource({
  key: 'users',
  identity: (record: Pick<User, 'id'>) => record.id,
  list: {
    permission: 'view-users',
    route: { name: 'settings-users' },
    table: { ...usersTable, load: userActions.list },
  },
  create: {
    permission: 'create-users',
    route: { name: 'settings-users-create' },
    form: createUserForm,
  },
  detail: {
    permission: 'view-users',
    route: {
      name: 'settings-users-detail',
      params: id => ({ userId: String(id) }),
    },
    detail: ({ id }) => ({
      ...userDetail,
      load: context => userActions.detail({ ...context, id }),
    }),
  },
  update: {
    permission: 'update-users',
    route: {
      name: 'settings-users-edit',
      params: id => ({ userId: String(id) }),
    },
    load: userActions.detail,
    toDraft: (record) => ({ name: record.name }),
    form: ({ id }) => ({
      ...updateUserForm,
      submit: output => userActions.update(id, output),
    }),
  },
  delete: { permission: 'delete-users', run: userActions.delete },
  actions: {
    verify: { permission: 'verify-users', run: userActions.verify },
  },
})
```

Create one resource runtime per app. Pass it to `FrameworkPlugin` and use its
access adapter in the app's router guard. `createResourceRouteAccess` indexes
the resource definitions you supply and returns `undefined` for an unregistered
route. Let the app apply its own fallback policy for those routes.

```ts
import { createResourceRouteAccess, createResourceRuntime, FrameworkPlugin } from '@southneuhof/loom'

const runtime = createResourceRuntime({ adapters, queryClient })
const evaluateRoute = createResourceRouteAccess([users])

app.use(FrameworkPlugin, { runtime })
router.beforeResolve(to => {
  const allowed = typeof to.name === 'string'
    ? evaluateRoute(to.name, runtime.adapters.access)
    : undefined
  return allowed ?? appAllowsRoute(to)
})
```

See the [app setup](../../apps/web/src/main.ts) and
[router guard](../../apps/web/src/router/guards.ts) for the complete pattern.

In setup, call `definition.bind(useResourceRuntime())`. Call `resource.list()`
and `resource.create()` for list and create pages. Pass the identity to
`resource.detail({ id })` and `resource.update({ id })`. Call custom commands
through the bound resource. Their `can` and `run` functions take the declared
business arguments. Bind row policy context with `withContext({ record })`.

```ts
const resource = users.bind(useResourceRuntime())
const command = resource.actions.verify.withContext({ record })
if (command.can(payload)) await command.run(payload)
```

Binding copies the record used for policy checks. It does not append the record
to the command arguments. Successful create/update results must identify the
resource. An invalid result is an uncertain, non-retryable post-write error.
When a valid write result is followed by a failed active read, the binder keeps
the original result and provides a read-only recovery callback. A refresh never
repeats the write. Canceled or superseded reads do not change the known write
outcome.

At resource composition, sortable columns are checked against the non-null
`sort_by` values in the typed table loader query. An implicit sort key uses the
column key; an explicit `sortKey` uses that key. A typed query with no
`sort_by` permits no sortable columns. Broad query types retain the current
record-key checks. The Hono adapter remains the runtime query validator.

The binder owns resource identity, route access registration, permission
checks, cache namespaces, and invalidation after successful standard writes.
The backend remains the final authorization boundary.

The same `actions` map accepts callable collection reads. Their owner comes
from the resource key, and their operation name comes from the action key.
Pass a read directly to an input, such as `roles.actions.list`. The input does
not need repeated ownership props or a management page binding. Callable reads
use the existing `CollectionResult` contract and do not inherit page permissions.
Command objects keep their guarded `can` and `run` behavior.

A resource that declares only callable collection reads can omit identity and
page operations. It still exposes its key, actions, and resource invalidation.
Option and lookup reads share the existing query runtime. Cache identity
includes the operation, explicit namespace, and effective request parameters.

## Use page views

Pass the operation bag directly to its View:

```vue
<ListView v-bind="users.list()" />
<DetailView v-bind="users.detail({ id })" />
<FormView v-bind="users.create()" />
<FormView v-bind="users.update({ id })" />
```

Routes own navigation, dialogs, confirmations, notifications, and workflow
state. Use `Table`, `Detail`, or `Form` directly when a page does not need a
standard resource View.

Custom collections can render ListView's standard row controls with
`<component :is="collection.rowActions" :record="record" />`. Pass the original
resource record to retain routes, permissions, deletion, and action overrides.

Use `TreeTableContent` when a nonstandard page owns the collection load and
passes loaded tree records to Loom. It keeps the table slots and query controls.
Expansion uses local state by default. Set `expandedKeys` to control it:

```vue
<TreeTableContent
  :schema="schema"
  :columns="columns"
  :records="records"
  :query="query"
  :loading="loading"
  :empty="empty"
  row-key="key"
  :children="node => node.children"
  tree-column="name"
  v-model:expanded-keys="expandedKeys"
/>
```

Use `default-expanded-keys` for initial uncontrolled state. Its exposed
`expandAll`, `collapseAll`, and `reveal(keys)` methods support page controls.
`reveal` opens the parent rows needed to show the requested row keys.

Set `footerRows` on Table, TreeTable, or TreeTableContent. For ListView, set
`table.footerRows`. Give each `TableFooterRow` a stable string or number
`key` and provide `cells` by data column key. The table follows the visible
column order and leaves room for prefix and action cells. Use `text` for a
string or number, or `render` for custom content. A cell can set `colSpan`
across visible data columns. Use a row's `fullWidth` cell to span all columns.

```vue
<Table
  v-bind="ordersTable"
  :footer-rows="[
    { key: 'total', cells: { name: { text: 'Total' }, amount: { text: total } } },
    { key: 'note', fullWidth: { text: 'Amounts in USD' } },
  ]"
/>
```

For tree subtotals, set `subtreeFooterRows` to a function that receives
`{ record, index, tree }`. It returns rows to place after the last visible
descendant. This example shows a subtotal for an expanded root.

```vue
<TreeTable
  v-bind="treeTable"
  :subtree-footer-rows="({ record, tree }) =>
    tree.depth === 0 && tree.expanded
      ? [{ key: 'subtotal', cells: { name: { text: 'Subtotal' }, amount: { text: record.subtotal } } }]
      : []"
/>
```
Footer rows display the values you supply and stay outside record operations.

Set `density="compact"` on either table or its content component to reduce
cell padding for a mouse or trackpad. The default is `comfortable`. Touch
devices use comfortable spacing.

## Forms and assets

Forms keep the editable draft in input shape. The raw form schema parses it to
the submit shape. Use schema transforms for value conversion. Defaults come
from explicit input factories or `initialData`; schema defaults run during
parsing.

Form owns validation state and labels. BaseInput is the only validation message
renderer. It shows helper text and errors as separate messages after the
control, in that order. Raw `input:<key>` slots receive typed
`controlBindings`; bind them to the actual focusable control. Do not print a
second error or nest another message-bearing BaseInput in a custom slot.

Built-in file and image inputs keep the same stored asset objects through load,
edit, and submit. Do not add client identity conversion. Shared form readiness
blocks submission while transform or upload work remains pending. Set
`mode: 'file'` on FileInput or ImageInput when the draft needs a local `File`.
The same `mode` applies to camera capture and drawing export. File mode does
not upload files and does not require `adapters.assets`. Read file text or
send bytes in the application's submit action, then build the wire payload
there. The JSON import example reads `File.text()` and sends `{ fileText }`;
the file byte limit and endpoint text length limit are separate checks. See
[`FileInput.browser.spec.ts`](src/components/inputs/__tests__/FileInput.browser.spec.ts)
for the executable boundary example.

### File hooks

`mode` selects the model shape. A `transform` runs before local commit in file
mode and before the default `adapters.assets.upload` in asset mode. It returns
a `File` in either mode. The same transform can serve both:

```ts
const preparePhoto = async (
  file: File,
  { signal }: { signal: AbortSignal },
): Promise<File> =>
  imageActions.addTimestamp(file, { signal })

const fields = {
  uploadedPhoto: {
    renderer: 'image',
    props: { transform: preparePhoto, destination: 'profile-photos' },
  },
  localPhoto: {
    renderer: 'image',
    props: { mode: 'file', transform: preparePhoto },
  },
}
```

Set `upload` only to replace asset transport. It uses the same context shape as
the asset service, including `destination`, `signal`, and `onProgress`, and
returns `AssetValue`:

```ts
import type { UploadOperation } from '@southneuhof/loom'
import type { AssetValue } from '@southneuhof/loom/assets'

const uploadReceipt: UploadOperation<AssetValue> = async (
  file,
  { destination, signal, onProgress },
) => {
  const stored = await receiptActions.upload(file, { destination, signal, onProgress })
  return { kind: 'file', id: stored.id, url: stored.url, name: stored.name }
}

const receiptField = {
  renderer: 'file',
  props: { destination: 'receipts', upload: uploadReceipt },
}
```

Asset mode still needs `adapters.assets` for canonical `read` and `preview`.
File mode does not upload and does not need that adapter. Keep arbitrary
responses and wire payloads in the application's action that reads the local
`File`.

An uncertain or legacy submit error with `postWrite: true` keeps the draft and
blocks another save for the same resource and record identity. The alert tells
the user to check the record before starting another save. A confirmed refresh
failure says the write was saved and offers Retry refresh. That action retries
reads only and clears the block after a successful read. Edits, reset, ordinary
refresh, schema or field changes, and view-scope changes do not clear an
uncertain block; a resource or record identity change does. A new Form mount
starts a new local session, so mounted guards do not provide server
idempotency across remounts.

`DialogForm` owns ordinary visibility and completion. Use one keyed dialog for
each record action. Bind `open` only when another page control must coordinate
visibility.

## Executable examples

Use these fixtures as current contract examples. They exercise real components
and application source. Loom checks its type fixtures; the web type check checks
application source.

| Contract | Fixture |
|---|---|
| Form validation, summaries, and resolver updates | [form.spec.ts](src/components/core/__tests__/form.spec.ts), [Form.browser.spec.ts](src/components/core/__tests__/Form.browser.spec.ts) |
| DateInput rejects invalid pasted text in Form | [Form.browser.spec.ts](src/components/core/__tests__/Form.browser.spec.ts) |
| Local File draft reset and text submit without an asset adapter | [FileInput.browser.spec.ts](src/components/inputs/__tests__/FileInput.browser.spec.ts), [file input mode types](src/components/inputs/__type-tests__/input-model-modes.type-test.vue) |
| Resource export configuration | [Export guide](src/exports/README.md) |
| Editable row mapping and submit-free row form | [TableInput.browser.spec.ts](src/components/composites/__tests__/TableInput.browser.spec.ts) |
| Application resource bags and extracted page props | [users.resource.ts](../../apps/web/src/routes/%28authenticated%29/settings/users/users.resource.ts), [index.route.vue](../../apps/web/src/routes/%28authenticated%29/settings/users/index.route.vue), [detail.route.vue](../../apps/web/src/routes/%28authenticated%29/settings/users/%5BuserId%5D/detail.route.vue), [edit.route.vue](../../apps/web/src/routes/%28authenticated%29/settings/users/%5BuserId%5D/edit.route.vue) |

## Checks and exports

Use Loom and web type checks for surface and app contracts. Run web lint and
focused tests for changed app owners. The [surface architecture guide](../../docs/resource_system_overhaul/ARCHITECTURE.md)
and [web verification guide](../../.agents/skills/web-ui-surfaces/references/verification.md)
describe the current checks.

Loom publishes eight entry points in [package.json](package.json).

| Export key | Import | Purpose |
|---|---|---|
| `.` | `@southneuhof/loom` | Surface constructors, resource binding, views, components, and framework setup |
| `./assets` | `@southneuhof/loom/assets` | Asset contracts and utilities |
| `./file-manager` | `@southneuhof/loom/file-manager` | Optional file-manager integration |
| `./renderers` | `@southneuhof/loom/renderers` | Renderer contracts and registries |
| `./inputs/rich-text` | `@southneuhof/loom/inputs/rich-text` | Rich text input and `richTextRenderer` |
| `./inputs/location` | `@southneuhof/loom/inputs/location` | Location inputs and `locationRenderers` |
| `./inputs/calendar-period` | `@southneuhof/loom/inputs/calendar-period` | Month and year inputs and `calendarPeriodRenderers` |
| `./inputs/media` | `@southneuhof/loom/inputs/media` | Color, drawing, icon, and camera inputs and `mediaRenderers` |

Add each opt-in renderer map to `FrameworkPlugin` under `renderers.form`
to use its keys in `defineForm`. See the [catalog](CATALOG.md#opt-in-inputs)
for the keys and component props.

## Record-dependent forms and deletion

An update operation declares `load` and a form factory. Loom checks identity
and access before it calls `form({ record, context })`. FormView retains that
original for one editor and exposes it as `record`. Use `toDraft(record)` when
the input fields differ from the record. Form owns the editable draft.

Delete callbacks receive the selected record. Both list deletion and a bound
delete use the selected record for policy and mutation. The record can supply a version.
Deleted-record queries become stale without an immediate refetch.

## Local controls and form state

ListView keeps one filter session for its popover and custom filter slots.
With the default body, filter controls wait for query initialization so cached
option defaults can update the query. Loading and errors do not delay controls.
For secondary submit actions, Form supports `submit({ run, confirm })`.
See [filters](../../docs/resource_system_overhaul/ARCHITECTURE.md#72-filters)
and [submission](../../docs/resource_system_overhaul/ARCHITECTURE.md#52-submission)
for the contracts.

A form renderer can be a registered name or a Vue component. Authored component
props and model values remain checked through Form, DialogForm, and FormView.
One control can still bind several schema keys. Slots receive `setError` and the
same effective disabled state as managed renderers.

Submit callbacks receive parsed values and a second scope with caller `context`
and form-local `outputs`. `submit({ values })` supplies values for one attempt
before visibility and validation. It does not change the displayed draft.

Use `defineFormOutput<T>()` for a transient component result used by other fields.
Field resolvers receive `publish` and `outputs`. Outputs stay outside write values
and dirty state. Reset clears this transient session. Components own their requests.

Inline TableInput uses `mode: 'inline'`, `fields`, and `createRow`. The parent
schema validates rows. Loom owns temporary UI identities, indexed errors, touched
state, insertion, removal, reordering, and focus. Cell slots retain domain rules.

During submission, Form passes disabled through the normal input contract.
Component compliance with disabled is a separate component concern. No parent
update queue or extra draft-write guard is part of this contract.

## Completion and dialog dismissal

Resource FormView retains successful save state if navigation cannot finish.
Retry repeats navigation only. Explicit defaultTo takes precedence over inferred
accessible detail and list destinations. afterSubmit and defaultTo false retain
caller control. The footer receives draft and the saved slot receives result,
parsed values, and retryNavigation.

Dialogs close on an outside click and Escape by default. Set closeOnOutsideClick
or closeOnEscape false only for an explicit application requirement. Editor popup
interactions remain inside their owning dialog. Headerless dialogs retain a close
control. There is one CollectionResult contract with optional metadata. Pagination
is request behavior rather than a separate result category.

## PDF and XLSX reports

ListView and DetailView use the separate public `@southneuhof/spool` package. List exports retain visible column preferences and existing export settings. Resource `exports` configures PDF, XLSX, and custom Vue report components. See the [export guide](src/exports/README.md) for configuration, controls, and access guards.
