import { TODO_FILE } from '../shared'
import type { View } from './index'

export const todo: View = {
  id: 'todo',
  label: 'To-do',
  draw: ({ toggle, ui, todos: list }) => {
    const { Box, Text, Button } = ui
    if (!list.isFound)
      return (
        <Text dimColor>
          No {TODO_FILE} in this project yet. Ask the Leader to write one, with items like "- [ ] Add settings screen".
        </Text>
      )
    const items = list.lines.filter(l => l.kind === 'item')
    const done = items.filter(l => l.isDone).length
    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>
          {done} of {items.length} done · {TODO_FILE}
        </Text>
        {list.lines.map(l =>
          l.kind === 'heading' ? (
            <Text bold>{l.text}</Text>
          ) : (
            <Box flexDirection="row" gap={1}>
              <Button
                key={`todo-${l.line}`}
                label={l.isDone ? '☑' : '☐'}
                onPress={() => toggle(l.line)}
              />
              <Text dimColor={l.isDone} strikethrough={l.isDone}>
                {l.text}
              </Text>
            </Box>
          ),
        )}
      </Box>
    )
  },
}
