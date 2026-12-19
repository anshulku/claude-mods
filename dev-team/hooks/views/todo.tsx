import type { TodoLine } from '../../types'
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

export const todo: View = {
  id: 'todo',
  label: 'To-do',
  draw: ({ toggle, ui, todos: list, todoTab, setTodoTab }) => {
    const { Box, Button, Text } = ui
    if (!list.isFound)
      return (
        <Text dimColor>
          No {TODO_FILE} in this project yet. Ask the Leader to write one, with items like "- [ ] Add settings screen".
        </Text>
      )
    const entries = withHeadings(list.lines)
    const open = entries.filter(e => !e.item.isDone)
    const done = entries.filter(e => e.item.isDone)
    const subTabs = [
      { id: 'open' as const, label: `Not done (${open.length})` },
      { id: 'done' as const, label: `Done (${done.length})` },
    ]

    // Sub-tabs: smaller, chromeless and indented under the To-do tab, the
    // chosen one bold and underlined.
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2} paddingLeft={1}>
          {subTabs.map(t => (
            <Button key={`sub-${t.id}`} plain label={t.label} onPress={() => setTodoTab(t.id)}>
              <Box>
                {t.id === todoTab ? (
                  <Text size="footnote" bold underline>
                    {t.label}
                  </Text>
                ) : (
                  <Text size="footnote" dimColor>
                    {t.label}
                  </Text>
                )}
              </Box>
            </Button>
          ))}
        </Box>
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
