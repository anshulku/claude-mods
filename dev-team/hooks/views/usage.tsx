import { pct, resetText } from '../shared'
import { Bar } from './bar'
import type { View } from './index'

export const usage: View = {
  id: 'usage',
  label: 'Usage',
  draw: ({ ui, surface, snap }) => {
    const { Box, Text } = ui
    if (snap === null) return <Text dimColor>Measuring…</Text>
    const ctx = snap.context.percent ?? 0
    const ctxColor = ctx >= 85 ? '#EF4444' : ctx >= 60 ? '#F59E0B' : '#3B82F6'
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Leader context: {pct(ctx)}%</Text>
        {Bar({ ui, surface, percent: ctx, color: ctxColor })}
        {snap.context.tokens !== undefined && (
          <Text dimColor>
            {snap.context.tokens.toLocaleString()} / {snap.context.window.toLocaleString()} tokens
          </Text>
        )}
        {snap.limits.map(l => (
          <Box flexDirection="column">
            <Text>
              Usage ({l.label}): {pct(l.percent)}%
            </Text>
            {Bar({ ui, surface, percent: l.percent, color: l.percent >= 85 ? '#EF4444' : '#10B981' })}
            {resetText(l.resetsAt) !== undefined && <Text dimColor>Resets {resetText(l.resetsAt)}</Text>}
          </Box>
        ))}
        {snap.usd !== undefined && <Text dimColor>Est. cost: ${snap.usd.toFixed(2)}</Text>}
      </Box>
    )
  },
}
