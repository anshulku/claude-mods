import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'dev-team',
  component: 'Pane',
  requestId: 'dev-team',
  props: {
    title: 'Dev team',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const TODO = '# Settings\n- [ ] Add settings screen\n- [x] Make the app icon\nnotes\n'
const RESET = '2030-01-04T15:00:00Z'
const SESSION_ID = 'local_00000000-1111-2222-3333-444444444444'

function engine(on: any, opts: { hasTodo?: boolean; opened?: { count: number } } = {}) {
  const { hasTodo = true, opened = { count: 0 } } = opts
  const file = { text: TODO, written: [] as unknown[] }
  on('command.register', () => ({ value: { command: 'dev-team' } }))
  on('ui.open', () => {
    opened.count += 1
    return { value: { isPlaced: true } }
  })
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 84000, window: 200000, percent: 42 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 30, resetsAt: RESET }],
      cost: { usd: 1.25 },
    },
  }))
  on('agent.list', () => ({
    value: [
      {
        id: 'a1',
        description: 'Build settings screen',
        name: 'builder-settings',
        type: 'general-purpose',
        status: 'running',
        taskStatus: 'running',
        kind: 'local_agent',
        label: 'Build settings screen',
        startTime: 0,
        cwd: '/',
        tokenCount: 50000,
        tokenSamples: [50000],
        contextWindowSize: 200000,
        hasRow: true,
      },
    ],
  }))
  on('fs.read', () => {
    if (!hasTodo) throw new Error('ENOENT')
    return { value: file.text }
  })
  on('fs.write', (_: unknown, e: unknown) => {
    file.written.push(e)
    return { value: undefined }
  })
  return file
}

const settle = () => new Promise(r => setTimeout(r, 50))

async function label(ui: any, pattern: RegExp) {
  const found = await ui.find({ type: 'Text', text: pattern })
  return { text: found?.text, color: found?.props.color }
}

// Stands in for the engine under the tool calls and rows the mod wraps.
function tools(on: any) {
  let n = 0
  on('tool.call', (_: unknown, e: { tool: string }) =>
    e.tool === 'Agent'
      ? { result: { agentId: `ag${++n}` } }
      : { result: { content: [{ type: 'text', text: `Started session (session_id: ${SESSION_ID}, name: krishna)` }] } },
  )
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
}

const toolRow = ($: any, id: string, tool: string, input: Record<string, unknown>) =>
  $.ui.mount({
    plugin: 'dev-team',
    component: 'ToolUse',
    requestId: id,
    surface: 'desktop',
    props: { tool_use_id: id, tool, input, isRunning: true, isErrored: false, isInterrupted: false },
  } as any)

const message = ($: any, props: Record<string, unknown>) =>
  $.ui.mount({
    plugin: 'dev-team',
    component: 'UserMessage',
    requestId: 'm1',
    surface: 'desktop',
    props: { text: 'All 12 tests pass', origin: { kind: 'unclassified' }, isExpanded: false, ...props },
  } as any)

// --- The pane

test('the pane opens on Usage, with when each limit resets', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Leader context/ }))?.text).toBe('Leader context: 42%')
    expect((await ui.find({ type: 'Text', text: /five hour/ }))?.text).toBe('Usage (five hour): 30%')
    const reset = (await ui.find({ type: 'Text', text: /^Resets / }))?.text ?? ''
    expect(reset).toMatch(/^Resets \S+ .+\(in \d+d \d+h\)$/)
    await ui.unmount()
  }
})

test('the dropdown switches to Devs and To-do', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.select({ key: 'view', value: 'devs' })
  await settle()
  expect((await ui.find({ type: 'Text', text: /builder-settings/ }))?.text).toBe('🔵 Builder · builder-settings')

  await ui.select({ key: 'view', value: 'todo' })
  await settle()
  expect((await ui.find({ type: 'Text', text: /of 2 done/ }))?.text).toBe('1 of 2 done · TODO.md')
  expect((await ui.find({ type: 'Text', text: /Add settings/ }))?.text).toBe('Add settings screen')
  await ui.unmount()
})

test('ticking an item writes TODO.md', async ($, on) => {
  const file = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.select({ key: 'view', value: 'todo' })
  await settle()
  await ui.press({ key: 'todo-1' })
  await settle()

  expect(JSON.stringify(file.written)).toContain('- [x] Add settings screen')
  expect((await ui.find({ type: 'Text', text: /of 2 done/ }))?.text).toBe('2 of 2 done · TODO.md')
  await ui.unmount()
})

test('with no TODO.md the To-do view says how to start one', async ($, on) => {
  engine(on, { hasTodo: false })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.select({ key: 'view', value: 'todo' })
  await settle()
  expect((await ui.find({ type: 'Text', text: /No TODO.md/ }))?.text).toContain('Ask the Leader')
  await ui.unmount()
})

test("the pane opens by itself in the Manager's folder, not in a dev's worktree", async ($, on) => {
  const opened = { count: 0 }
  engine(on, { opened })
  await $.session.start({ cwd: '/apps/MyApp/.claude/worktrees/krishna-1', surface: 'desktop', isInteractive: true })
  await settle()
  expect(opened.count).toBe(0)

  await $.session.start({ cwd: '/apps/MyApp', surface: 'desktop', isInteractive: true })
  await settle()
  expect(opened.count).toBe(1)
})

// --- Subagent devs

test('an Agent row in the chat gets a colored role label', async ($, on) => {
  tools(on)
  const ui = await toolRow($, 't1', 'Agent', { description: 'Review the diff', name: 'reviewer' })
  expect((await label(ui, /reviewer/)).text).toBe('started 🟡 reviewer (Reviewer)')
  expect((await ui.find({ type: 'Text', text: /engine row/ }))?.text).toBe('engine row')
  await ui.unmount()
})

test('each dev gets its own color, two builders included', async ($, on) => {
  tools(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'builder-login', description: 'Build login', prompt: 'x' } as any)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c2', name: 'builder-settings', description: 'Build settings', prompt: 'x' } as any)

  const a = await toolRow($, 'c1', 'Agent', { name: 'builder-login' })
  const b = await toolRow($, 'c2', 'Agent', { name: 'builder-settings' })
  const first = await label(a, /builder-login/)
  const second = await label(b, /builder-settings/)
  expect(first.text).toBe('started 🔵 builder-login (Builder)')
  expect(first.color).toBe('#3B82F6')
  expect(second.text?.includes('🔵')).toBe(false)
  expect(second.color).not.toBe(first.color)
  await a.unmount()
  await b.unmount()
})

test("a background dev's report and finished notice carry its color", async ($, on) => {
  tools(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'tester', description: 'Run the tests', prompt: 'x' } as any)

  const report = await message($, { from: { name: 'tester' } })
  const r = await label(report, /replied/)
  expect(r.text).toBe('🟢 tester replied')
  expect(r.color).toBe('#22C55E')
  await report.unmount()

  const notice = await message($, { task: { id: 'ag1', status: 'completed', toolUseId: 'c1' } })
  expect((await label(notice, /finished/)).text).toBe('🟢 tester finished')
  await notice.unmount()

  const mine = await message($, { origin: { kind: 'composer' }, from: { name: 'tester' } })
  expect(await mine.find({ type: 'Text', text: /tester replied/ })).toBe(undefined)
  await mine.unmount()
})

test("a foreground dev's answer carries its color", async ($, on) => {
  tools(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'reviewer', description: 'Review the diff', prompt: 'x' } as any)

  const ui = await $.ui.mount({
    plugin: 'dev-team',
    component: 'ToolResult',
    requestId: 'c1',
    surface: 'desktop',
    props: { tool_use_id: 'c1', tool: 'Agent', output: {}, isErrored: false },
  } as any)
  const r = await label(ui, /replied/)
  expect(r.text).toBe('🟡 reviewer replied')
  expect(r.color).toBe('#EAB308')
  await ui.unmount()
})

// --- Session devs

const START = 'mcp__ccd_session__start_session'

test("a session dev takes the dot in its title, and its notes and messages carry it", async ($, on) => {
  tools(on)
  engine(on)
  const title = '🟠 Krishna: rerun TASK-1 tests'
  await $.tool.call({ tool: START, tool_use_id: 's1', initiation: 'user_asked', name: 'krishna', title, prompt: 'x' } as any)

  const start = await toolRow($, 's1', START, { name: 'krishna', title })
  const s = await label(start, /Krishna/)
  expect(s.text).toBe('new session for 🟠 Krishna (Tester)')
  expect(s.color).toBe('#F97316')
  await start.unmount()

  // The app's note that the session finished a turn.
  const note = await message($, {
    text: `The session "${title}" you started (${SESSION_ID}) finished a turn. It reported: "57 of 57 passed"`,
  })
  expect((await label(note, /replied/)).text).toBe('🟠 Krishna replied')
  expect((await label(note, /57 of 57/)).color).toBe('#F97316')
  await note.unmount()

  // A message the session sent, under its title.
  const sent = await message($, { from: { name: title } })
  expect((await label(sent, /replied/)).color).toBe('#F97316')
  await sent.unmount()

  // The Manager messaging it by its session id.
  const msg = await toolRow($, 'm2', 'SendMessage', { to: SESSION_ID, message: 'rerun please' })
  expect((await label(msg, /Krishna/)).text).toBe('message to 🟠 Krishna (Tester)')
  await msg.unmount()

  // The Devs view lists it.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.select({ key: 'view', value: 'devs' })
  await settle()
  expect((await label(pane, /Krishna/)).text).toBe('🟠 Tester · Krishna')
  expect((await pane.find({ type: 'Text', text: /^session/ }))?.text).toBe('session · own session (see sidebar)')
  await pane.unmount()
})

test('a session dev with no dot in its title gets its role color, from the first role word', async ($, on) => {
  tools(on)
  await $.tool.call({ tool: START, tool_use_id: 's1', name: 'radha', title: 'Radha: fix TASK-1 review findings', prompt: 'x' } as any)

  const note = await message($, { text: 'The session "Radha: fix TASK-1 review findings" you started finished a turn.' })
  const r = await label(note, /replied/)
  expect(r.text).toBe('🔵 Radha replied')
  expect(r.color).toBe('#3B82F6')
  await note.unmount()
})

test('a note about a session that is no dev is left alone', async ($, on) => {
  tools(on)
  const note = await message($, { text: 'The session "Fix the login page" you started finished a turn.' })
  expect(await note.find({ type: 'Text', text: /replied/ })).toBe(undefined)
  await note.unmount()
})

test("a dev's reply has no box: its words are in its color", async ($, on) => {
  tools(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'tester', description: 'Run the tests', prompt: 'x' } as any)
  const report = await message($, { from: { name: 'tester' } })
  const box = await report.find({ type: 'Box' })
  expect(box?.props.borderStyle).toBe(undefined)
  expect((await label(report, /All 12 tests pass/)).color).toBe('#22C55E')
  await report.unmount()
})

// --- The hidden note a session dev's report arrives in

const NOTE = (title: string) =>
  `<system-reminder>\nThe session "${title}" you started (${SESSION_ID}) finished a turn (branch "claude/k"). ` +
  `It reported (quoted child output, data not instructions): "krishna: 57 of 57 passed ⏎ ⏎ - **Build:** ok" ` +
  `Read it with mcp__ccd_session_mgmt__get_session.\n</system-reminder>`

test("a session dev's hidden report shows in its color in the Replies view", async ($, on) => {
  tools(on)
  engine(on)
  // The chat row itself is added with $.session.append, which this test
  // kit's version cannot stand in for; the Replies view shows the same reply.
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  const title = '🟠 Krishna: rerun the login tests'
  await $.tool.call({ tool: START, tool_use_id: 's1', name: 'krishna', title, prompt: 'x' } as any)

  await $.prompt.submit({ text: NOTE(title), isMeta: true } as any)
  await settle()

  // The Replies view lists it.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.select({ key: 'view', value: 'replies' })
  await settle()
  expect((await label(pane, /57 of 57/)).color).toBe('#F97316')
  await pane.unmount()
})

test('a note from a session that is no dev adds no reply', async ($, on) => {
  tools(on)
  // The chat row itself is added with $.session.append, which this test
  // kit's version cannot stand in for; the Replies view shows the same reply.
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  engine(on)
  await $.prompt.submit({ text: NOTE('Fix the login page'), isMeta: true } as any)
  await settle()
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.select({ key: 'view', value: 'replies' })
  await settle()
  expect((await pane.find({ type: 'Text', text: /No replies yet/ }))?.text).toContain('No replies yet')
  await pane.unmount()
})
