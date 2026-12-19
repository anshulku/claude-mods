import type { TodoLine, Todos } from '../../types'
import { TODO_FILE } from '../shared'
import type { UI, View } from './index'

/** Each item with the TODO.md heading it sits under, if any. */
function withHeadings(lines: TodoLine[]) {
  let heading: string | undefined
  return lines.flatMap(l => {
    if (l.kind === 'heading') {
      heading = l.text
      return []
    }
    return [{ item: l, heading }]
  })
}

type Entry = ReturnType<typeof withHeadings>[number]

/** The items of one sub-tab, under the TODO.md headings they sit under. */
function items(ui: UI, entries: Entry[], toggle: (line: number) => Promise<void>, empty: string) {
  const { Box, Button, Text } = ui
  if (entries.length === 0) return <Text dimColor>{empty}</Text>
  let shown: string | undefined
  return (
    <Box flexDirection="column" gap={0.5}>
      {entries.flatMap(({ item, heading }) => {
        const rows = []
        if (heading && heading !== shown) {
          shown = heading
          rows.push(
            <Text key={`h-${item.line}`} bold>
              {heading}
            </Text>,
          )
        }
        rows.push(
          <Box key={`row-${item.line}`} flexDirection="row" gap={1}>
            <Button key={`todo-${item.line}`} label={item.isDone ? '☑' : '☐'} onPress={() => toggle(item.line)} />
            <Text dimColor={item.isDone} strikethrough={item.isDone}>
              {item.text}
            </Text>
          </Box>,
        )
        return rows
      })}
    </Box>
  )
}

/**
 * The tabs' two tones. An app draws the chosen tab as a picture (so its
 * bottom corners can flare into the strip under it), and a picture can't
 * follow the theme, so the app gets fixed colors; the terminal its theme's.
 */
export function tones(surface: string) {
  return surface === 'terminal'
    ? { dark: 'text', light: 'inverseText' }
    : { dark: '#1F1F1F', light: '#FFFFFF' }
}

/**
 * Rounded corners for a filled Box: a round border in the fill's own color.
 * The terminal draws a border as a line of cells, so there it gets none.
 */
export function rounded(surface: string, fill: string) {
  return surface === 'terminal'
    ? { backgroundColor: fill }
    : { backgroundColor: fill, borderStyle: 'round', borderColor: fill }
}

/**
 * The chosen tab as a folder tab: rounded on top, and at the bottom its sides
 * flare outward into the strip under it, so the two read as one shape.
 */
export function folderTab(label: string, dark: string, light: string) {
  const height = 30
  const flare = 8
  const corner = 9
  const body = Math.round(label.length * 8.6 + 28)
  const width = body + flare * 2
  const left = flare
  const right = flare + body
  const path = [
    `M0 ${height}`,
    `Q${left} ${height} ${left} ${height - flare}`,
    `L${left} ${corner}`,
    `Q${left} 0 ${left + corner} 0`,
    `L${right - corner} 0`,
    `Q${right} 0 ${right} ${corner}`,
    `L${right} ${height - flare}`,
    `Q${right} ${height} ${width} ${height}`,
    'Z',
  ].join(' ')
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<path d="${path}" fill="${dark}"/>` +
    `<text x="${width / 2}" y="${height / 2 + 5}" text-anchor="middle" fill="${light}" ` +
    `font-family="-apple-system, BlinkMacSystemFont, system-ui, sans-serif" font-size="15" font-weight="600">` +
    `${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`
  return { source, width, height }
}

/**
 * The To-do tab's sub-tabs, Not done and Done: a dark strip, the chosen tab's
 * color, joined to it. The chosen sub-tab is a light pill with dark text; the
 * other is light text on the strip.
 */
export function subTabs(
  ui: UI,
  surface: string,
  list: Todos,
  chosen: 'open' | 'done',
  choose: (tab: 'open' | 'done') => Promise<unknown>,
) {
  const { Box, Button, Text } = ui
  const { dark, light } = tones(surface)
  const entries = withHeadings(list.lines)
  const done = entries.filter(e => e.item.isDone).length
  const tabs = [
    { id: 'open' as const, label: `Not done (${entries.length - done})` },
    { id: 'done' as const, label: `Done (${done})` },
  ]
  return (
    <Box flexDirection="row" gap={0.5} paddingX={0.25} alignItems="center" {...rounded(surface, dark)}>
      {tabs.map(t => (
        <Button key={`sub-${t.id}`} plain label={t.label} onPress={() => choose(t.id)}>
          {t.id === chosen ? (
            <Box paddingX={0.5} {...rounded(surface, light)}>
              <Text size="footnote" color={dark} bold>
                {t.label}
              </Text>
            </Box>
          ) : (
            <Box paddingX={0.5}>
              <Text size="footnote" color={light}>
                {t.label}
              </Text>
            </Box>
          )}
        </Button>
      ))}
    </Box>
  )
}

export const todo: View = {
  id: 'todo',
  label: 'To-do',
  draw: ({ toggle, ui, todos: list, todoTab }) => {
    const { Box, Text } = ui
    if (!list.isFound)
      return (
        <Text dimColor>
          No {TODO_FILE} in this project yet. Ask the Leader to write one, with items like "- [ ] Add settings screen".
        </Text>
      )
    const entries = withHeadings(list.lines)
    const open = entries.filter(e => !e.item.isDone)
    const done = entries.filter(e => e.item.isDone)
    return (
      <Box flexDirection="column" gap={1}>
        {todoTab === 'open'
          ? items(ui, open, toggle, 'Nothing left to do.')
          : items(ui, done, toggle, 'Nothing ticked off yet.')}
        <Text dimColor>
          {done.length} of {entries.length} done · {TODO_FILE}
        </Text>
      </Box>
    )
  },
}
