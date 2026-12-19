import type { EngineInterface } from 'claude-code'

import type { Snapshot, Todos } from '../../types'

export type UI = ReturnType<EngineInterface['ui']['resolve']>

/** What every view gets to draw with. */
export type ViewProps = {
  /** Ticks or unticks the TODO.md item on this line. */
  toggle: (line: number) => Promise<void>
  ui: UI
  surface: string
  snap: Snapshot | null
  todos: Todos
  /** The To-do tab's sub-tab: its open items or its done ones. */
  todoTab: 'open' | 'done'
  setTodoTab: (tab: 'open' | 'done') => Promise<unknown>
}

/** A tab of the pane. To add one: write a file, list it in views.tsx. */
export type View = { id: string; label: string; draw: (p: ViewProps) => unknown }
