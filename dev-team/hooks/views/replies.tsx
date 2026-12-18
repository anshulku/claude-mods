import { clip } from '../shared'
import type { View } from './index'

/** Every report a dev sent the Manager, newest first, each in its dev's color. */
export const repliesView: View = {
  id: 'replies',
  label: 'Replies',
  draw: ({ ui, replies }) => {
    const { Box, Text } = ui
    if (replies.length === 0)
      return <Text dimColor>No replies yet. Each dev's report shows here, in its color, when it arrives.</Text>
    return (
      <Box flexDirection="column" gap={1}>
        {[...replies].reverse().map(r => (
          <Box flexDirection="column">
            <Text color={r.color} bold>
              {r.dot} {r.label} · {new Date(r.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </Text>
            <Text color={r.color}>{clip(r.text, 8)}</Text>
          </Box>
        ))}
      </Box>
    )
  },
}
