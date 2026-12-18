import type { EngineInterface } from 'claude-code'

import type { Reply, Snapshot, Todos } from '../../types'

export type UI = ReturnType<EngineInterface['ui']['resolve']>

/** What every view gets to draw with. */
export type ViewProps = {
  /** Ticks or unticks the TODO.md item on this line. */
  toggle: (line: number) => Promise<void>
  ui: UI
  surface: string
  snap: Snapshot | null
  todos: Todos
  replies: Reply[]
}

/** A view in the pane's dropdown. To add one: write a file, list it in views.tsx. */
export type View = { id: string; label: string; draw: (p: ViewProps) => unknown }
