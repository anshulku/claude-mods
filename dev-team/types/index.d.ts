/** A usage limit: its name, how full it is, and when it resets (as the API reported it). */
export type Bar = { label: string; percent: number; resetsAt?: string }

/** One dev the Manager started: how its rows and replies are labelled and colored. */
export type DevInfo = {
  label: string
  role: string
  color: string
  /** The dot emoji that matches `color`, as the sidebar title shows it. */
  dot: string
  /** A subagent inside this session, or a session of its own. */
  kind: 'agent' | 'session'
  /** For a session dev: its session id, once the app has answered with it. */
  sessionId?: string
  /** For a subagent dev: its agent id, once the app has answered with it. */
  agentId?: string
  startedAt?: number
}

/**
 * Each dev under every key it can be met by: its call's tool_use_id, a
 * subagent's agentId, a session's id, its name, its title (lower case).
 */
export type DevMap = Record<string, DevInfo>

export type Snapshot = {
  context: { tokens?: number; window: number; percent?: number }
  limits: Bar[]
  usd?: number
}

/** One report a dev sent the Manager, as its chat row shows it. */
export type Reply = { label: string; role: string; color: string; dot: string; text: string; at: number }

/** One line of TODO.md the pane shows: a heading or a checkbox item. */
export type TodoLine = { line: number; text: string; kind: 'heading' | 'item'; isDone: boolean }

export type Todos = { isFound: boolean; lines: TodoLine[] }

declare module 'claude-code' {
  interface PluginState {
    'dev-team': {
      snapshot: Shaped<Snapshot | null>
      view: Shaped<string>
      /** The To-do tab's sub-tab. */
      todoTab: Shaped<'open' | 'done'>
      todos: Shaped<Todos>
      devs: Shaped<DevMap>
      replies: Shaped<Reply[]>
      /** The dev whose reply was last clicked: the pane shows it, with a way to open it. */
      picked: Shaped<DevInfo | null>
    }
  }
}
