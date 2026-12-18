import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { DevRow, Snapshot, Todos } from '../types'
import { TODO_FILE, colorOf, parseTodo, roleOf, toggleLine } from './shared'
import { VIEWS } from './views/views'

const PANE = 'dev-team'

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
const snapshot = atom({ plugin: 'dev-team', key: 'snapshot' } as const, null as Snapshot | null, {
  shape: 'snapshot-1',
})
const view = atom({ plugin: 'dev-team', key: 'view' } as const, 'usage', { shape: 'view-1' })
const emptyTodos: Todos = { isFound: false, lines: [] }
const todos = atom({ plugin: 'dev-team', key: 'todos' } as const, emptyTodos, {
  shape: 'todos-1',
})

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'dev-team',
      description: 'Open the Dev team pane: usage, devs and the project to-do list',
    })

    const refreshUsage = async () => {
      const usage = await $.session.usage()
      const agents = await $.agent.list()
      const devs: DevRow[] = agents
        .filter(a => a.taskStatus !== 'killed')
        .slice(-12)
        .map(a => ({
          id: a.id,
          label: a.name ?? a.description ?? a.type,
          role: roleOf(`${a.name ?? ''} ${a.description ?? ''} ${a.type}`),
          status: a.status,
          tokens: a.tokenCount,
          window: a.contextWindowSize,
        }))
      const fresh: Snapshot = {
        context: {
          tokens: usage.context.tokens,
          window: usage.context.window,
          percent: usage.context.percent,
        },
        limits: usage.rateLimits.map(r => ({
          label: r.kind.replace(/_/g, ' '),
          percent: r.percentUsed,
        })),
        usd: usage.cost?.usd,
        devs,
      }
      await update($, snapshot, () => fresh)
    }

    const refreshTodos = async () => {
      try {
        const source = await $.fs.read(TODO_FILE)
        await update($, todos, () => parseTodo(source))
      } catch {
        await update($, todos, () => emptyTodos)
      }
    }

    const refresh = () => {
      void refreshUsage().catch(() => {})
      void refreshTodos()
    }
    refresh()
    $.clock.every(5000, refresh)
    void $.ui.open({ id: PANE, title: 'Dev team' })

    return next(e)
  })

  on('command.run', { command: 'dev-team' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Dev team' })

    return { text: 'Dev team pane opened.' }
  })

  // Color-code each dev (Agent call) row in the chat with a label.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== 'Agent') return next(e)

    const input = (e.props.input ?? {}) as {
      name?: string
      description?: string
      subagent_type?: string
    }
    const name = input.name ?? input.description ?? 'dev'
    const role = roleOf(
      `${input.name ?? ''} ${input.description ?? ''} ${input.subagent_type ?? ''}`,
    )
    const color = colorOf(role, name)
    const { Box, Text } = $.ui.resolve(e)
    const row = await next(e)

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={color} paddingX={1}>
        <Text color={color} bold>
          ● {role} · {name}
        </Text>
        {row}
      </Box>
    )
  })

  // The pane: a dropdown of views, then the chosen view.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Select } = ui
    const chosen = await read($, view)
    const current = VIEWS.find(v => v.id === chosen) ?? VIEWS[0]
    const snap = await read($, snapshot)
    const list = await read($, todos)
    const toggle = async (line: number) => {
      const source = await $.fs.read(TODO_FILE)
      const changed = toggleLine(source, line)
      await $.fs.write(TODO_FILE, changed)
      await update($, todos, () => parseTodo(changed))
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Select
          key="view"
          label="View"
          value={current.id}
          options={VIEWS.map(v => ({ value: v.id, label: v.label }))}
          onSelect={value => void update($, view, () => value)}
        />
        {current.draw({ toggle, ui, surface: e.surface, snap, todos: list }) as never}
      </Box>
    )
  })
}
