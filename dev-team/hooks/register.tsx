import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { DevInfo, DevMap, DevRow, Reply, Snapshot, Todos } from '../types'
import {
  TODO_FILE,
  colorOfDot,
  devFor,
  findDev,
  isDevWorktree,
  nameInTitle,
  parseTodo,
  clip,
  pickDot,
  reportIn,
  roleOf,
  sessionTitleIn,
  stripDot,
  toggleLine,
  uniqueDevs,
  withDev,
} from './shared'
import { VIEWS } from './views/views'

const PANE = 'dev-team'

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
const snapshot = atom({ plugin: 'dev-team', key: 'snapshot' } as const, null as Snapshot | null, {
  shape: 'snapshot-3',
})
const view = atom({ plugin: 'dev-team', key: 'view' } as const, 'usage', { shape: 'view-1' })
const emptyTodos: Todos = { isFound: false, lines: [] }
const todos = atom({ plugin: 'dev-team', key: 'todos' } as const, emptyTodos, {
  shape: 'todos-1',
})
const emptyDevs: DevMap = {}
const devs = atom({ plugin: 'dev-team', key: 'devs' } as const, emptyDevs, { shape: 'devs-2' })
const emptyReplies: Reply[] = []
const replies = atom({ plugin: 'dev-team', key: 'replies' } as const, emptyReplies, { shape: 'replies-1' })

/** How many lines of a reply the chat shows before ctrl+o (the full transcript). */
const REPLY_LINES = 14

/** The app's tool that starts a session, whatever server prefix it carries. */
const isStartSession = (tool: string) => /(^|__)start_session$/.test(tool)
const isSendMessage = (tool: string) => tool === 'SendMessage'

type SessionInput = { name?: string; title?: string; prompt?: string; proposal_id?: string }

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
      const agentRows: DevRow[] = agents
        .filter(a => a.taskStatus !== 'killed')
        .slice(-12)
        .map(a => {
          const dev = devFor(known, a.id, a.name ?? a.description ?? a.type)
          return {
            id: a.id,
            label: dev.label,
            role: dev.role,
            color: dev.color,
            dot: dev.dot,
            kind: 'agent' as const,
            status: a.status,
            tokens: a.tokenCount,
            window: a.contextWindowSize,
          }
        })
      const sessionRows: DevRow[] = uniqueDevs(known)
        .filter(d => d.kind === 'session')
        .map(d => ({
          id: d.sessionId ?? d.label,
          label: d.label,
          role: d.role,
          color: d.color,
          dot: d.dot,
          kind: 'session' as const,
          status: 'own session (see sidebar)',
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
          resetsAt: r.resetsAt,
        })),
        usd: usage.cost?.usd,
        devs: [...sessionRows, ...agentRows],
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
    // Only the Manager opens the pane by itself; a dev's session, in its own
    // worktree, opens it only on /dev-team.
    if (!isDevWorktree(e.cwd)) void $.ui.open({ id: PANE, title: 'Dev team' })

    return next(e)
  })

  on('command.run', { command: 'dev-team' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Dev team' })

    return { text: 'Dev team pane opened.' }
  })

  // When the Manager starts a dev (a subagent or a session), give it its own
  // color and remember it under every key its rows and replies can carry.
  on('tool.call', async ($, e, next) => {
    const isAgent = e.tool === 'Agent'
    const isSession = isStartSession(e.tool)
    if (!isAgent && !isSession) return next(e)

    const input = e as unknown as { name?: string; description?: string; subagent_type?: string } & SessionInput
    if (isSession && input.proposal_id && !input.title) return next(e)
    const title = input.title ?? ''
    const name = isSession
      ? (input.name ?? (title ? nameInTitle(title) : 'dev'))
      : (input.name ?? input.description ?? 'dev')
    const role = roleOf(`${name} ${title} ${input.description ?? ''} ${input.subagent_type ?? ''}`)
    const startedAt = Date.now()
    let dev: DevInfo = { label: stripDot(isSession && title ? nameInTitle(title) : name), role, color: '', dot: '', kind: isSession ? 'session' : 'agent', startedAt }
    await update($, devs, map => {
      const dot = pickDot(map ?? {}, role, name, title)
      dev = { ...dev, dot, color: colorOfDot(dot) }
      return withDev(map ?? {}, dev, [e.tool_use_id, name, title, nameInTitle(title || name)])
    })

    const ran = await next(e)
    const said = JSON.stringify(ran.result ?? '')
    const agentId = (ran.result as { agentId?: string } | undefined)?.agentId
    const sessionId = said.match(/(local_[0-9a-f-]{8,})/)?.[1]
    if (agentId) await update($, devs, map => withDev(map, dev, [agentId]))
    if (sessionId) {
      dev = { ...dev, sessionId }
      await update($, devs, map => withDev(map, dev, [e.tool_use_id, name, title, nameInTitle(title || name), sessionId]))
    }

    return ran
  })

  // A session dev's report reaches the Manager as a note the chat hides.
  // Show it: a colored row of the dev's words in the chat, and the Replies view.
  on('prompt.submit', async ($, e, next) => {
    const ran = await next(e)
    const title = sessionTitleIn(e.text)
    const report = reportIn(e.text)
    if (!title || report === undefined) return ran

    const dev = findDev(await read($, devs), title)
    if (!dev) return ran
    const reply: Reply = { label: dev.label, role: dev.role, color: dev.color, dot: dev.dot, text: report, at: Date.now() }
    await update($, replies, list => [...(list ?? []), reply].slice(-40))
    void $.session.append({
      message: {
        type: 'system',
        content: [{ type: 'text', text: `${dev.dot} ${dev.label} replied:\n${report}` }],
        name: 'dev-team.reply',
        data: reply,
      },
    }).catch(() => {})

    return ran
  })

  // That row: the dev's name and its words, in its color, no box.
  on('ui.render', { plugin: 'dev-team', component: 'reply' }, async ($, e, next) => {
    const reply = (e.props as { data?: Reply }).data
    if (!reply) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text color={reply.color} bold>
          {reply.dot} {reply.label} replied
        </Text>
        <Text color={reply.color}>{clip(reply.text, REPLY_LINES)}</Text>
      </Box>
    )
  })

  // The row where the Manager starts or messages a dev: one line in its color
  // above the app's own row (which keeps its link to the session), no box.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const { tool } = e.props
    const isAgent = tool === 'Agent'
    const isSession = isStartSession(tool)
    const isMessage = isSendMessage(tool)
    if (!isAgent && !isSession && !isMessage) return next(e)

    const input = (e.props.input ?? {}) as { name?: string; description?: string; to?: string } & SessionInput
    const known = await read($, devs)
    const dev = isMessage
      ? findDev(known, input.to)
      : (findDev(known, e.props.tool_use_id) ??
        devFor(known, undefined, input.title ? nameInTitle(input.title) : (input.name ?? input.description ?? 'dev')))
    if (!dev) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const row = await next(e)
    const verb = isMessage ? 'message to' : isSession ? 'new session for' : 'started'

    return (
      <Box flexDirection="column">
        <Text color={dev.color} bold>
          {verb} {dev.dot} {dev.label} ({dev.role})
        </Text>
        {row}
      </Box>
    )
  })

  // A foreground subagent's answer, under its call row.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.props.tool !== 'Agent') return next(e)

    const dev = (await read($, devs))[e.props.tool_use_id]
    if (!dev) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const result = await next(e)

    return (
      <Box flexDirection="column">
        <Text color={dev.color} bold>
          {dev.dot} {dev.label} replied
        </Text>
        {result}
      </Box>
    )
  })

  // A dev's report the chat does show: a subagent's hand-back or finished
  // notice, or a session's message. Its words in the dev's color, no box.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { from, task, text, origin, isExpanded } = e.props
    if (origin.kind === 'composer') return next(e)

    const known = await read($, devs)
    const dev = findDev(known, task?.toolUseId, task?.id, from?.name, sessionTitleIn(text ?? ''))
    if (!dev) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const what = task
      ? `finished${task.status && task.status !== 'completed' ? ` (${task.status})` : ''}`
      : 'replied'
    const words = reportIn(text ?? '') ?? text ?? ''

    return (
      <Box flexDirection="column">
        <Text color={dev.color} bold>
          {dev.dot} {dev.label} {what}
        </Text>
        {words !== '' && (
          <Text color={dev.color}>{isExpanded ? words : clip(words, REPLY_LINES)}</Text>
        )}
        {isExpanded && (await next(e))}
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
    const said = await read($, replies)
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
        {current.draw({ toggle, ui, surface: e.surface, snap, todos: list, replies: said }) as never}
      </Box>
    )
  })
}
