import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { DevInfo, DevMap, Reply, Snapshot, Todos } from '../types'
import {
  TODO_FILE,
  chunksByDev,
  clip,
  colorOfDot,
  devFor,
  findDev,
  isDevWorktree,
  nameInTitle,
  parseTodo,
  pickDot,
  plainText,
  reportIn,
  roleOf,
  sessionIdIn,
  sessionTitleIn,
  stripDot,
  toggleLine,
  withDev,
} from './shared'
import type { UI } from './views/index'
import { folderTab, rounded, subTabs, tones } from './views/todo'
import { VIEWS } from './views/views'

const PANE = 'dev-team'
const PANE_TITLE = 'Dev team'

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
const snapshot = atom({ plugin: 'dev-team', key: 'snapshot' } as const, null as Snapshot | null, {
  shape: 'snapshot-4',
})
const view = atom({ plugin: 'dev-team', key: 'view' } as const, 'usage', { shape: 'view-1' })
const todoTab = atom({ plugin: 'dev-team', key: 'todoTab' } as const, 'open' as 'open' | 'done', { shape: 'todo-tab-1' })
const emptyTodos: Todos = { isFound: false, lines: [] }
const todos = atom({ plugin: 'dev-team', key: 'todos' } as const, emptyTodos, {
  shape: 'todos-1',
})
const emptyDevs: DevMap = {}
const devs = atom({ plugin: 'dev-team', key: 'devs' } as const, emptyDevs, { shape: 'devs-2' })
const emptyReplies: Reply[] = []
const replies = atom({ plugin: 'dev-team', key: 'replies' } as const, emptyReplies, { shape: 'replies-1' })
const picked = atom({ plugin: 'dev-team', key: 'picked' } as const, null as DevInfo | null, { shape: 'picked-1' })

/** How many lines of a reply the chat shows before ctrl+o (the full transcript). */
const REPLY_LINES = 14

/** The app's tool that starts a session, whatever server prefix it carries. */
const isStartSession = (tool: string) => /(^|__)start_session$/.test(tool)
const isSendMessage = (tool: string) => tool === 'SendMessage'

type SessionInput = { name?: string; title?: string; prompt?: string; proposal_id?: string }

/**
 * A dev's words in a box of its color; the words in the usual text color. A click picks the dev: the pane on
 * the right then shows who it is, with a button that opens its session.
 */
function devCard(ui: UI, dev: DevInfo, key: string, words: string, onPick: () => Promise<unknown>, title?: string) {
  const { Box, Button, Text } = ui
  return (
    <Button key={key} plain label={`${dev.label}: ${clip(words, 1)}`} onPress={onPick}>
      <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
        {title !== undefined && <Text bold>{title}</Text>}
        <Text>{words}</Text>
      </Box>
    </Button>
  )
}

/** A click on a dev's box: the pane shows that dev, opening if it was closed. */
function pickerFor($: EngineInterface, dev: DevInfo) {
  return async () => {
    await update($, picked, () => dev)
    await $.ui.open({ id: PANE, title: PANE_TITLE })
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'dev-team',
      description: 'Open the Dev team pane: usage and the project to-do list',
    })

    const refreshUsage = async () => {
      const usage = await $.session.usage()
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
    if (!isDevWorktree(e.cwd)) void $.ui.open({ id: PANE, title: PANE_TITLE })

    return next(e)
  })

  on('command.run', { command: 'dev-team' }, async $ => {
    await $.ui.open({ id: PANE, title: PANE_TITLE })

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
    const keys = [e.tool_use_id, name, title, nameInTitle(title || name)]
    let dev: DevInfo = {
      label: stripDot(isSession && title ? nameInTitle(title) : name),
      role,
      color: '',
      dot: '',
      kind: isSession ? 'session' : 'agent',
      startedAt,
    }
    await update($, devs, map => {
      const dot = pickDot(map ?? {}, role, name, title)
      dev = { ...dev, dot, color: colorOfDot(dot) }
      return withDev(map ?? {}, dev, keys)
    })

    const ran = await next(e)
    const said = JSON.stringify(ran.result ?? '')
    const agentId = (ran.result as { agentId?: string } | undefined)?.agentId
    const sessionId = said.match(/(local_[0-9a-f-]{8,})/)?.[1]
    if (agentId) {
      dev = { ...dev, agentId }
      await update($, devs, map => withDev(map, dev, [...keys, agentId]))
    }
    if (sessionId) {
      dev = { ...dev, sessionId }
      await update($, devs, map => withDev(map, dev, [...keys, sessionId]))
    }

    return ran
  })

  // A session dev's report reaches the Manager as a note the chat hides.
  // Show it as a boxed row of the dev's words at the chat's end. A session the
  // Manager started before this mod loaded is learned from the note itself.
  on('prompt.submit', async ($, e, next) => {
    const ran = await next(e)
    const title = sessionTitleIn(e.text)
    const report = reportIn(e.text)
    if (!title || report === undefined) return ran

    const sessionId = sessionIdIn(e.text)
    let dev = findDev(await read($, devs), sessionId, title)
    if (!dev && sessionId) {
      await update($, devs, map => {
        const role = roleOf(title)
        const dot = pickDot(map ?? {}, role, title, title)
        const learned: DevInfo = {
          label: nameInTitle(title),
          role,
          dot,
          color: colorOfDot(dot),
          kind: 'session',
          sessionId,
          startedAt: Date.now(),
        }
        dev = learned
        return withDev(map ?? {}, learned, [title, nameInTitle(title), sessionId])
      })
    }
    if (!dev) return ran
    const reply: Reply = { label: dev.label, role: dev.role, color: dev.color, dot: dev.dot, text: report, at: Date.now() }
    await update($, replies, list => [...(list ?? []), reply].slice(-40))
    void $.ui.place({ id: `reply-${reply.at}` }).catch(() => {})

    return ran
  })

  // That row, placed at the chat's end (drawn on every surface, the phone's
  // included): the dev's words, boxed in its color.
  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    const { id, plugin } = e.props
    if (plugin !== 'dev-team' || !id.startsWith('reply-')) return next(e)
    const reply = (await read($, replies)).find(r => `reply-${r.at}` === id)
    if (!reply) return next(e)
    const dev: DevInfo = findDev(await read($, devs), reply.label) ?? {
      label: reply.label,
      role: reply.role,
      color: reply.color,
      dot: reply.dot,
      kind: 'session',
    }
    const ui = $.ui.resolve(e)
    return devCard(ui, dev, id, clip(reply.text, REPLY_LINES), pickerFor($, dev), `${dev.label} replied`)
  })

  // The Manager's own reply: each part where it tells you about a dev (a line
  // opening with the dev's name) is boxed in that dev's color.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const known = await read($, devs)
    if (Object.keys(known).length === 0) return next(e)
    const chunks = chunksByDev(e.props.text, known)
    if (!chunks.some(c => c.dev)) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Markdown } = ui
    return (
      <Box flexDirection="column" gap={1}>
        {chunks
          .filter(c => c.text.trim() !== '')
          .map((c, i) =>
            c.dev ? (
              devCard(ui, c.dev, `say-${i}`, plainText(c.text), pickerFor($, c.dev))
            ) : (
              <Markdown key={`md-${i}`} text={c.text.trim()} />
            ),
          )}
      </Box>
    )
  })

  // The row where the Manager starts or messages a dev: one line in its color
  // above the app's own row (which keeps its link to the session).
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
          {verb} {dev.label} ({dev.role})
        </Text>
        {row}
      </Box>
    )
  })

  // A foreground subagent's answer, under its call row, boxed in its color.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.props.tool !== 'Agent') return next(e)

    const dev = (await read($, devs))[e.props.tool_use_id]
    if (!dev) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const result = await next(e)

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
        <Button key={`answer-${e.props.tool_use_id}`} plain label={`${dev.label} replied`} onPress={pickerFor($, dev)}>
          <Text bold>{dev.label} replied</Text>
        </Button>
        {result}
      </Box>
    )
  })

  // A dev's report the chat does show: a subagent's hand-back or finished
  // notice, or a session's message, boxed in the dev's color.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { from, task, text, origin, isExpanded } = e.props
    if (origin.kind === 'composer') return next(e)

    const known = await read($, devs)
    const note = text ?? ''
    const dev = findDev(known, task?.toolUseId, task?.id, from?.name, sessionIdIn(note), sessionTitleIn(note))
    if (!dev) return next(e)
    const ui = $.ui.resolve(e)
    const what = task
      ? `finished${task.status && task.status !== 'completed' ? ` (${task.status})` : ''}`
      : 'replied'
    const words = reportIn(note) ?? note
    const card = devCard(
      ui,
      dev,
      `note-${e.requestId}`,
      isExpanded ? words : clip(words, REPLY_LINES),
      pickerFor($, dev),
      `${dev.label} ${what}`,
    )
    if (!isExpanded) return card
    const { Box } = ui
    return (
      <Box flexDirection="column">
        {card}
        {await next(e)}
      </Box>
    )
  })

  // The pane: the dev last clicked, if any, then two tabs, Usage and To-do.
  // The chosen tab is dark; To-do's sub-tabs sit in a strip of the same dark
  // right under it, so they read as part of it.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    // The terminal draws no pictures.
    const Svg = 'Svg' in ui ? ui.Svg : undefined
    const tone = tones(e.surface)
    const chosen = await read($, view)
    const current = VIEWS.find(v => v.id === chosen) ?? VIEWS[0]!
    const snap = await read($, snapshot)
    const list = await read($, todos)
    const sub = await read($, todoTab)
    const dev = await read($, picked)
    const said = await read($, replies)
    const last = dev ? [...said].reverse().find(r => r.label === dev.label) : undefined
    const toggle = async (line: number) => {
      const source = await $.fs.read(TODO_FILE)
      const changed = toggleLine(source, line)
      await $.fs.write(TODO_FILE, changed)
      await update($, todos, () => parseTodo(changed))
    }
    const openSession = async (sessionId: string, target: 'split' | 'window') => {
      const tool = (await $.tool.list()).find(t => /(^|__)open_session_in$/.test(t.name))?.name
      if (!tool) {
        $.ui.toast('This app cannot open a session from a mod: open it from the sidebar.')
        return
      }
      const done = (await $.tool.call({ tool, session_id: sessionId, target } as never)) as {
        isError?: boolean
        text?: string
        deny?: string
      }
      if (done.deny || done.isError) $.ui.toast(done.deny ?? done.text ?? 'Could not open the session.')
    }

    return (
      <Box flexDirection="column" gap={1}>
        {dev && (
          <Box flexDirection="column" borderStyle="round" borderColor={dev.color} paddingX={1}>
            <Text color={dev.color} bold>
              {dev.label}
            </Text>
            <Text dimColor>
              {dev.role === 'Helper' ? '' : `${dev.role} · `}
              {dev.kind === 'session' ? 'its own session' : 'a subagent of this session'}
            </Text>
            {last && <Text>{clip(last.text, 6)}</Text>}
            <Box flexDirection="row" gap={1}>
              {dev.kind === 'session' && dev.sessionId && (
                <Button key="open-split" variant="primary" onPress={() => openSession(dev.sessionId as string, 'split')}>
                  Open beside
                </Button>
              )}
              {dev.kind === 'session' && dev.sessionId && (
                <Button key="open-window" onPress={() => openSession(dev.sessionId as string, 'window')}>
                  New window
                </Button>
              )}
              {dev.kind === 'agent' && dev.agentId && (
                <Button key="open-agent" variant="primary" onPress={() => $.ui.view({ agentId: dev.agentId as string })}>
                  Show its chat
                </Button>
              )}
              <Button key="unpick" dimColor onPress={() => update($, picked, () => null)}>
                Close
              </Button>
            </Box>
          </Box>
        )}
        <Box flexDirection="column">
          <Box flexDirection="row" alignItems="flex-end">
            {VIEWS.map(v => {
              const isChosen = v.id === current.id
              // The chosen tab with a strip under it flares into the strip.
              const joins = isChosen && v.id === 'todo' && list.isFound && Svg !== undefined
              const tab = joins ? folderTab(v.label, tone.dark, tone.light) : undefined
              return (
                <Button key={`tab-${v.id}`} plain label={v.label} onPress={() => update($, view, () => v.id)}>
                  {tab && Svg ? (
                    <Svg source={tab.source} width={tab.width} height={tab.height} alt={`${v.label} (chosen)`} />
                  ) : isChosen ? (
                    <Box paddingX={1} paddingY={0.25} {...rounded(e.surface, tone.dark)}>
                      <Text color={tone.light} bold>
                        {v.label}
                      </Text>
                    </Box>
                  ) : (
                    <Box paddingX={1} paddingY={0.25}>
                      <Text dimColor>{v.label}</Text>
                    </Box>
                  )}
                </Button>
              )
            })}
          </Box>
          {current.id === 'todo' && list.isFound && subTabs(ui, e.surface, list, sub, tab => update($, todoTab, () => tab))}
        </Box>
        {current.draw({
          toggle,
          ui,
          surface: e.surface,
          snap,
          todos: list,
          todoTab: sub,
        }) as never}
      </Box>
    )
  })
}
