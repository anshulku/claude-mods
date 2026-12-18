export type Bar = { label: string; percent: number }

export type DevRow = {
  id: string
  label: string
  role: string
  status: string
  tokens: number
  window?: number
}

export type Snapshot = {
  context: { tokens?: number; window: number; percent?: number }
  limits: Bar[]
  usd?: number
  devs: DevRow[]
}

/** One line of TODO.md the pane shows: a heading or a checkbox item. */
export type TodoLine = { line: number; text: string; kind: 'heading' | 'item'; isDone: boolean }

export type Todos = { isFound: boolean; lines: TodoLine[] }

declare module 'claude-code' {
  interface PluginState {
    'dev-team': {
      snapshot: Shaped<Snapshot | null>
      view: Shaped<string>
      todos: Shaped<Todos>
    }
  }
}
