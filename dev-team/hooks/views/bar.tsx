import { barStyle, pct } from '../shared'
import type { UI } from './index'

export function Bar({ ui, surface, percent, color }: { ui: UI; surface: string; percent: number; color: string }) {
  const { Box } = ui
  const { track, height } = barStyle(surface)
  return (
    <Box width="100%" height={height} backgroundColor={track}>
      <Box width={`${pct(percent)}%`} height={height} backgroundColor={color} />
    </Box>
  )
}
