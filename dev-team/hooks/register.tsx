import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { DevInfo, DevMap, DevRow, Snapshot, Todos } from '../types'
import { TODO_FILE, devFor, parseTodo, pickColor, roleOf, toggleLine } from './shared'
import { VIEWS } from './views/views'

const PANE = 'dev-team'

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
const snapshot = atom({ plugin: 'dev-team', key: 'snapshot' } as const, null as Snapshot | null, {
  shape: 'snapshot-2',
})
const emptyDevs: DevMap = {}
const devs = atom({ plugin: 'dev-team', key: 'devs' } as const, emptyDevs, { shape: 'devs-1' })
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
      const known = await read($, devs)
      const rows: DevRow[] = agents
        .filter(a => a.taskStatus !== 'killed')
        .slice(-12)
        .map(a => {
          const label = a.name ?? a.description ?? a.type
          const dev = devFor(known, a.id, label)
          return {
            id: a.id,
            label: dev.label,
            role: dev.role,
            color: dev.color,
            status: a.status,
            tokens: a.tokenCount,
            window: a.contextWindowSize,
          }
        })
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
        devs: rows,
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

  // When the Manager starts a dev, give it its own color and remember it.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const name = e.name ?? e.description ?? 'dev'
    const role = roleOf(`${e.name ?? ''} ${e.description ?? ''} ${e.subagent_type ?? ''}`)
    let dev: DevInfo = { label: name, role, color: '' }
    await update($, devs, map => {
      dev = { ...dev, color: pickColor(map ?? {}, role, name) }
      return { ...map, [e.tool_use_id]: dev, [name]: dev }
    })
    const ran = await next(e)
    const agentId = (ran.result as { agentId?: string } | undefined)?.agentId
    if (agentId) await update($, devs, map => ({ ...map, [agentId]: dev }))

    return ran
  })

  // The dev's call row: a colored border and label.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== 'Agent') return next(e)

    const input = (e.props.input ?? {}) as { name?: string; description?: string }
    const dev = devFor(await read($, devs), e.props.tool_use_id, input.name ?? input.description ?? 'dev')
    const { Box, Text } = $.ui.resolve(e)
    const row = await next(e)

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
        <Text color={dev.color} bold>
          ● {dev.role} · {dev.label}
        </Text>
        {row}
      </Box>
    )
  })

  // A foreground dev's answer, under its call row.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.props.tool !== 'Agent') return next(e)

    const known = await read($, devs)
    const dev = known[e.props.tool_use_id]
    if (!dev) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const result = await next(e)

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
        <Text color={dev.color} bold>
          ↩ {dev.role} · {dev.label} replied
        </Text>
        {result}
      </Box>
    )
  })

  // A background dev's report or "finished" notice in the Manager's chat.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { from, task } = e.props
    if (!from && !task) return next(e)

    const known = await read($, devs)
    const key = task?.toolUseId ?? task?.id
    const dev = (key && known[key]) || (from && known[from.name]) || undefined
    if (!dev) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const row = await next(e)
    const what = task ? `finished${task.status && task.status !== 'completed' ? ` (${task.status})` : ''}` : 'replied'

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
        <Text color={dev.color} bold>
          ↩ {dev.role} · {dev.label} {what}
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
