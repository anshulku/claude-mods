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

function engine(on: any, hasTodo = true) {
  const file = { text: TODO, written: [] as unknown[] }
  on('command.register', () => ({ value: { command: 'dev-team' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 84000, window: 200000, percent: 42 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 30 }],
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

test('the pane opens on Usage, on every surface', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Leader context/ }))?.text).toBe(
      'Leader context: 42%',
    )
    expect((await ui.find({ type: 'Text', text: /five hour/ }))?.text).toBe(
      'Usage (five hour): 30%',
    )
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
  expect((await ui.find({ type: 'Text', text: /Builder/ }))?.text).toBe(
    '● Builder · builder-settings',
  )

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
  engine(on, false)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.select({ key: 'view', value: 'todo' })
  await settle()
  expect((await ui.find({ type: 'Text', text: /No TODO.md/ }))?.text).toContain('Ask the Leader')
  await ui.unmount()
})

test('an Agent row in the chat gets a colored role label', async ($, on) => {
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })

  const ui = await $.ui.mount({
    plugin: 'dev-team',
    component: 'ToolUse',
    requestId: 't1',
    surface: 'desktop',
    props: {
      tool_use_id: 't1',
      tool: 'Agent',
      input: { description: 'Review the diff', name: 'reviewer' },
      isRunning: true,
      isErrored: false,
      isInterrupted: false,
    },
  } as any)

  expect((await ui.find({ type: 'Text', text: /Reviewer/ }))?.text).toBe('● Reviewer · reviewer')
  expect((await ui.find({ type: 'Text', text: /engine row/ }))?.text).toBe('engine row')
  await ui.unmount()
})

// --- Dev replies are colored like the dev that sent them.

function agentCalls(on: any) {
  let n = 0
  on('tool.call', () => ({ result: { agentId: `ag${++n}` } }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
}

async function label(ui: any, pattern: RegExp) {
  const found = await ui.find({ type: 'Text', text: pattern })
  return { text: found?.text, color: found?.props.color }
}

test('each dev gets its own color, two builders included', async ($, on) => {
  agentCalls(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'builder-login', description: 'Build login', prompt: 'x' } as any)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c2', name: 'builder-settings', description: 'Build settings', prompt: 'x' } as any)

  const row = (id: string, name: string) =>
    $.ui.mount({
      plugin: 'dev-team',
      component: 'ToolUse',
      requestId: id,
      surface: 'desktop',
      props: { tool_use_id: id, tool: 'Agent', input: { name }, isRunning: true, isErrored: false, isInterrupted: false },
    } as any)

  const a = await row('c1', 'builder-login')
  const b = await row('c2', 'builder-settings')
  const first = await label(a, /builder-login/)
  const second = await label(b, /builder-settings/)
  expect(first.text).toBe('● Builder · builder-login')
  expect(second.text).toBe('● Builder · builder-settings')
  expect(first.color).toBe('#3B82F6')
  expect(second.color).not.toBe(first.color)
  await a.unmount()
  await b.unmount()
})

test("a background dev's report and finished notice carry its color", async ($, on) => {
  agentCalls(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'tester', description: 'Run the tests', prompt: 'x' } as any)

  const message = (props: Record<string, unknown>) =>
    $.ui.mount({
      plugin: 'dev-team',
      component: 'UserMessage',
      requestId: 'm1',
      surface: 'desktop',
      props: { text: 'All 12 tests pass', origin: { kind: 'unclassified' }, isExpanded: false, ...props },
    } as any)

  const report = await message({ from: { name: 'tester' } })
  const r = await label(report, /replied/)
  expect(r.text).toBe('↩ Tester · tester replied')
  expect(r.color).toBe('#10B981')
  await report.unmount()

  const notice = await message({ task: { id: 'ag1', status: 'completed', toolUseId: 'c1' } })
  expect((await label(notice, /finished/)).text).toBe('↩ Tester · tester finished')
  await notice.unmount()

  // The person's own messages are left alone.
  const mine = await message({ origin: { kind: 'composer' } })
  expect(await mine.find({ type: 'Text', text: /↩/ })).toBe(undefined)
  await mine.unmount()
})

test("a foreground dev's answer carries its color", async ($, on) => {
  agentCalls(on)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'c1', name: 'reviewer', description: 'Review the diff', prompt: 'x' } as any)

  const ui = await $.ui.mount({
    plugin: 'dev-team',
    component: 'ToolResult',
    requestId: 'c1',
    surface: 'desktop',
    props: { tool_use_id: 'c1', tool: 'Agent', output: {}, isErrored: false },
  } as any)
  const r = await label(ui, /replied/)
  expect(r.text).toBe('↩ Reviewer · reviewer replied')
  expect(r.color).toBe('#F59E0B')
  await ui.unmount()
})
