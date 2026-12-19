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

/** One section: its title and count, then its items under their headings. */
function section(ui: UI, id: string, title: string, entries: Entry[], toggle: (line: number) => Promise<void>) {
  const { Box, Button, Text } = ui
  let shown: string | undefined
  return (
    <Box flexDirection="column" gap={0.5}>
      <Text bold>
        {title} ({entries.length})
      </Text>
      {entries.length === 0 && <Text dimColor>{id === 'open' ? 'Nothing left to do.' : 'Nothing ticked off yet.'}</Text>}
      {entries.flatMap(({ item, heading }) => {
        const rows = []
        if (heading && heading !== shown) {
          shown = heading
          rows.push(
            <Text key={`${id}-h-${item.line}`} dimColor>
              {heading}
            </Text>,
          )
        }
        rows.push(
          <Box key={`${id}-row-${item.line}`} flexDirection="row" gap={1}>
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
  draw: ({ toggle, ui, todos: list }) => {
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
        <Text dimColor>
          {done.length} of {entries.length} done · {TODO_FILE}
        </Text>
        {section(ui, 'open', 'Not done', open, toggle)}
        {section(ui, 'done', 'Completed', done, toggle)}
      </Box>
    )
  },
}
