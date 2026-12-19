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
 * The To-do tab's sub-tabs, Not done and Done: a strip in the chosen tab's
 * dark color, drawn right under it, so it reads as part of To-do.
 */
export function subTabs(ui: UI, list: Todos, chosen: 'open' | 'done', choose: (tab: 'open' | 'done') => Promise<unknown>) {
  const { Box, Button, Text } = ui
  const entries = withHeadings(list.lines)
  const done = entries.filter(e => e.item.isDone).length
  const tabs = [
    { id: 'open' as const, label: `Not done (${entries.length - done})` },
    { id: 'done' as const, label: `Done (${done})` },
  ]
  return (
    <Box flexDirection="row" gap={2} backgroundColor="text" paddingX={1} paddingY={0.5}>
      {tabs.map(t => (
        <Button key={`sub-${t.id}`} plain label={t.label} onPress={() => choose(t.id)}>
          <Box>
            {t.id === chosen ? (
              <Text size="footnote" color="inverseText" bold underline>
                {t.label}
              </Text>
            ) : (
              <Text size="footnote" color="inverseText" dimColor>
                {t.label}
              </Text>
            )}
          </Box>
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
