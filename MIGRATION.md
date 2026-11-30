# Migrate from Loom 2.x to 3.0.0

Import pure UI controls from `@southneuhof/loom-m3-vue`. Loom also re-exports these
controls. Update imports from deleted `components/base` paths.

| Loom 2.x | Loom 3.0.0 |
|---|---|
| `Button kind="button"` | Use `Button`. Change `#icon` to `#leading` and `#trailing-icon` to `#trailing`. Set `type="submit"` for a form submit. |
| `Button kind="icon"` | Use `IconButton` with an accessible name. Put the icon in the default slot and the selected icon in `#selected`. Change `variant="text"` to `variant="standard"`. |
| `Button kind="split"` | Use `SplitButton` with `SplitButtonMenuItem` in `#menu`. Use the `#primary` slot for a native form submit. |
| Action `color="error"` or `href` | Set `tone="error"` for destructive actions. Set `as="a"` and pass `href` for links. |
| `Card` with `color` or `container-role` | Use `filled`, `outlined`, or `elevated`. Add surface and layout classes such as `bg-surface-container-high p-4 gap-4` as needed. |
| `Chip` for a status | Use Loom `StatusChip` with `color` and `variant`. Load `@southneuhof/loom-m3-core/styles/semantic-extension.css` for info, success, and warning colors. |
| `Chip` for a filter or tag | Use M3 `Chip` with `variant="filter"` or `variant="input"`. For a removable tag, set `removable` and handle `@remove`. |
| `Dialog` and `Dialog/*` | Use `Dialog` with `DialogTrigger` and `DialogContent`. Put the title, description, and footer in the matching parts. Bind `v-model:open`. |
| `Drawer` | Use `Sheet` with `SheetTrigger` and `SheetContent`. Set `side` on `SheetContent`. |
| `Popover` and `Tooltip` | Compose trigger and content parts. Use `PopoverAnchor` for a separate anchor and `TooltipProvider` around tooltips. |
| `Menu` and `ContextMenu` | Compose trigger, content, and item parts. Handle `@select` on each item. |
| `Disclosure`, `DisclosureGroup`, or `Accordion` | Use `Accordion` with `AccordionItem`, `AccordionTrigger`, and `AccordionContent`. |
| `ListItem` and `Skeleton` | Use the M3 versions. Set element semantics with `as` on `ListItem` and add layout classes as needed. |
| `Switch` | Use M3 `Switch` for standalone controls. For form fields, use Loom `SwitchInput` or the `switch` renderer in `defineForm`. Switches use the standard M3 size. |
| `Spinner` | Use Loom `Loader` for the M3 loading indicator. Set `variant="circular"` for circular progress. |
| `Tabs` | Keep Loom `Tabs` for routed navigation. Use M3 `Tabs` or the Loom `M3Tabs` export for the M3 tabs API. |

Keep Loom imports for resource factories, Views, forms, and application
components such as `DialogForm`, `ConfirmationDialog`, `ChipFilter`, and `Icon`.
