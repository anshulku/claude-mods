import type { DevInfo, DevMap, Todos } from '../types'

export const TODO_FILE = 'TODO.md'

// One color per role; anything else gets a steady color from its name.
const ROLE_COLORS: Record<string, string> = {
  Builder: '#3B82F6',
  Tester: '#10B981',
  Reviewer: '#F59E0B',
  Manager: '#A855F7',
}
const EXTRA_COLORS = [
  '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1',
  '#14B8A6', '#E11D48', '#8B5CF6', '#0EA5E9', '#CA8A04',
]

export function roleOf(text: string): string {
  const t = text.toLowerCase()
  if (/review/.test(t)) return 'Reviewer'
  if (/test|qa\b|verify/.test(t)) return 'Tester'
  if (/manag|lead/.test(t)) return 'Manager'
  if (/build|dev|implement|write|code/.test(t)) return 'Builder'
  return 'Helper'
}

export function colorOf(role: string, name: string): string {
  if (ROLE_COLORS[role]) return ROLE_COLORS[role]
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return EXTRA_COLORS[hash % EXTRA_COLORS.length]
}

/**
 * A new dev's color: its role's color while no other dev has it, else the
 * first color no dev has yet, so every dev in the session has its own.
 */
export function pickColor(map: DevMap, role: string, name: string): string {
  const used = new Set(Object.values(map).map(d => d.color))
  const first = ROLE_COLORS[role]
  if (first && !used.has(first)) return first
  const free = [...Object.values(ROLE_COLORS), ...EXTRA_COLORS].find(c => !used.has(c))
  return free ?? colorOf(role, name)
}

/** The dev a key names (tool_use_id, agentId or name), else one made up from the name. */
export function devFor(map: DevMap, key: string | undefined, name: string): DevInfo {
  const known = (key && map[key]) || map[name]
  if (known) return known
  const role = roleOf(name)
  return { label: name, role, color: colorOf(role, name) }
}

export const pct = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

/** Reads TODO.md's headings and `- [ ]` / `- [x]` items. */
export function parseTodo(source: string): Todos {
  const lines = source.split('\n').flatMap((raw, line) => {
    const item = raw.match(/^\s*[-*] \[( |x|X)\] (.*)$/)
    if (item) return [{ line, text: item[2], kind: 'item' as const, isDone: item[1] !== ' ' }]
    const heading = raw.match(/^#{1,6} (.*)$/)
    if (heading) return [{ line, text: heading[1], kind: 'heading' as const, isDone: false }]
    return []
  })
  return { isFound: true, lines }
}

/** Flips the checkbox on one line of TODO.md's text. */
export function toggleLine(source: string, line: number): string {
  const rows = source.split('\n')
  const row = rows[line] ?? ''
  rows[line] = /\[ \]/.test(row) ? row.replace('[ ]', '[x]') : row.replace(/\[(x|X)\]/, '[ ]')
  return rows.join('\n')
}

/** The look of a bar: a colored fill of `percent` on a track. */
export function barStyle(surface: string) {
  const isTerminal = surface === 'terminal'
  return {
    track: isTerminal ? 'userMessageBackground' : 'promptBorder',
    height: isTerminal ? 1 : 0.3,
  }
}
