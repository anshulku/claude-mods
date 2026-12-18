import { colorOf } from '../shared'
import { Bar } from './bar'
import type { View } from './index'

export const devs: View = {
  id: 'devs',
  label: 'Devs',
  draw: ({ ui, surface, snap }) => {
    const { Box, Text } = ui
    const list = snap?.devs ?? []
    if (list.length === 0) return <Text dimColor>No devs yet.</Text>
    return (
      <Box flexDirection="column" gap={1}>
        {list.map(d => {
          const color = colorOf(d.role, d.label)
          const share = d.window ? (d.tokens / d.window) * 100 : 0
          return (
            <Box flexDirection="column">
              <Text color={color} bold>
                ● {d.role} · {d.label}
              </Text>
              <Text dimColor>
                {d.status} · {d.tokens.toLocaleString()} tokens
              </Text>
              {d.window !== undefined && Bar({ ui, surface, percent: share, color })}
            </Box>
          )
        })}
      </Box>
    )
  },
}
