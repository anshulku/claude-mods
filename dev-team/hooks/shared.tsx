import type { DevInfo, DevMap, TodoLine, Todos } from '../types'

export const TODO_FILE = 'TODO.md'

/**
 * The palette: every color is one a dot emoji shows, so a dev's dot in a
 * session title (the sidebar) and its color in the chat match.
 */
export const DOTS: { dot: string; color: string }[] = [
  { dot: '🔵', color: '#3B82F6' },
  { dot: '🟢', color: '#22C55E' },
  { dot: '🟡', color: '#EAB308' },
  { dot: '🟣', color: '#A855F7' },
  { dot: '🟠', color: '#F97316' },
  { dot: '🔴', color: '#EF4444' },
  { dot: '🟤', color: '#A16207' },
  { dot: '⚪', color: '#9CA3AF' },
  { dot: '⚫', color: '#4B5563' },
]

// The first dev of each role gets its role's dot.
const ROLE_DOTS: Record<string, string> = {
  Builder: '🔵',
  Tester: '🟢',
  Reviewer: '🟡',
  Manager: '🟣',
}

const DOT_PATTERN = /^\s*(🔵|🟢|🟡|🟣|🟠|🔴|🟤|⚪|⚫)\s*/u

export const colorOfDot = (dot: string) => DOTS.find(d => d.dot === dot)?.color ?? '#3B82F6'

/** The dot a title starts with, if any. */
export function dotIn(title: string): string | undefined {
  return title.match(DOT_PATTERN)?.[1]
}

/** A title without its leading dot. */
export const stripDot = (title: string) => title.replace(DOT_PATTERN, '').trim()

/** The dev's name a session title starts with: "Krishna: rerun tests" → "Krishna". */
export function nameInTitle(title: string): string {
  const plain = stripDot(title)
  const head = plain.split(/[:·—–-]\s/)[0]
  return (head || plain).trim()
}

// The words that name a role; the first of them in a name or title wins, so
// "fix review findings" is a Builder and "rerun tests after fixes" a Tester.
const ROLE_WORDS: [string, RegExp][] = [
  ['Reviewer', /review/],
  ['Tester', /test|\bqa\b|verif/],
  ['Manager', /manag|\blead/],
  ['Builder', /build|\bdev\b|developer|implement|\bwrite|\bcode|\bfix/],
]

export function roleOf(text: string): string {
  const t = text.toLowerCase()
  let best = { role: 'Helper', at: Infinity }
  for (const [role, word] of ROLE_WORDS) {
    const at = t.search(word)
    if (at >= 0 && at < best.at) best = { role, at }
  }
  return best.role
}

/** A steady dot for a name, when no dev map is at hand. */
export function dotOf(role: string, name: string): string {
  if (ROLE_DOTS[role]) return ROLE_DOTS[role]
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const extras = DOTS.filter(d => !Object.values(ROLE_DOTS).includes(d.dot))
  return extras[hash % extras.length]?.dot ?? '🔵'
}

/**
 * A new dev's dot: the one its title already starts with (the Manager's
 * choice), else its role's while no other dev has it, else the first one no
 * dev has yet, so every dev in the session has its own.
 */
export function pickDot(map: DevMap, role: string, name: string, title = ''): string {
  const chosen = dotIn(title)
  if (chosen) return chosen
  const used = new Set(Object.values(map).map(d => d.dot))
  const first = ROLE_DOTS[role]
  if (first && !used.has(first)) return first
  const free = DOTS.find(d => !used.has(d.dot))
  return free?.dot ?? dotOf(role, name)
}

/** The keys a dev's name or title is looked up by. */
export const keyOf = (text: string) => stripDot(text).toLowerCase()

/** The dev any of these keys names, else undefined. */
export function findDev(map: DevMap, ...keys: (string | undefined)[]): DevInfo | undefined {
  for (const key of keys) {
    if (!key) continue
    const found = map[key] ?? map[keyOf(key)] ?? map[keyOf(nameInTitle(key))]
    if (found) return found
  }
  return undefined
}

/** The dev a key names, else one made up from the name. */
export function devFor(map: DevMap, key: string | undefined, name: string): DevInfo {
  const known = findDev(map, key, name)
  if (known) return known
  const role = roleOf(name)
  const dot = dotIn(name) ?? dotOf(role, name)
  return { label: stripDot(name), role, dot, color: colorOfDot(dot), kind: 'agent' }
}

/** One dev under all the keys it can be met by. */
export function withDev(map: DevMap, dev: DevInfo, keys: (string | undefined)[]): DevMap {
  const next = { ...map }
  for (const key of keys) if (key) next[keyOf(key)] = dev
  for (const key of keys) if (key) next[key] = dev
  return next
}

/** Every dev once, sessions and subagents, in the order they started. */
export function uniqueDevs(map: DevMap): DevInfo[] {
  const seen = new Map<string, DevInfo>()
  for (const dev of Object.values(map)) seen.set(`${dev.kind}:${dev.label}`, dev)
  return [...seen.values()].sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
}

/**
 * The session a Manager-side note is about: the title quoted in
 * `The session "<title>" you started`, as the app writes it.
 */
export function sessionTitleIn(text: string): string | undefined {
  return text.match(/[Tt]he session "([^"]+)"/)?.[1]
}

/** The session id in that note: `The session "<title>" you started (local_...)`. */
export function sessionIdIn(text: string): string | undefined {
  return text.match(/you started \((local_[0-9a-f-]{8,})\)/)?.[1]
}

/** A part of the Manager's reply: about one dev (a line that opens with its name), or not. */
export type Chunk = { dev?: DevInfo; text: string }

const ANY_DOT = /^\s*(🔵|🟢|🟡|🟣|🟠|🔴|🟤|⚪|⚫)\s*/u

/** The dev a line opens with: "- 🔵 **Radha**: done" or "Radha finished ...". */
export function devAtStart(line: string, list: DevInfo[]): DevInfo | undefined {
  const head = line
    .replace(/^\s*(?:[-*•]|\d+[.)])?\s*/, '')
    .replace(/^[*_]+/, '')
    .replace(ANY_DOT, '')
    .replace(/^[*_]+/, '')
    .toLowerCase()
  return list.find(d => {
    const name = d.label.toLowerCase()
    return name.length > 1 && head.startsWith(name) && !/[\p{L}\p{N}]/u.test(head.charAt(name.length))
  })
}

/**
 * The Manager's reply cut where it talks about a dev: a line opening with a
 * dev's name starts that dev's part, which runs to the next blank line, the
 * next dev's line or a heading. Code blocks are left whole.
 */
export function chunksByDev(text: string, map: DevMap): Chunk[] {
  const list = uniqueDevs(map)
  const chunks: Chunk[] = []
  let current: Chunk | undefined
  let isCode = false
  const close = () => {
    if (current) chunks.push(current)
    current = undefined
  }
  for (const line of text.split('\n')) {
    const fence = /^\s*```/.test(line)
    const dev = isCode || fence ? undefined : devAtStart(line, list)
    if (fence) isCode = !isCode
    if (dev) {
      close()
      current = { dev, text: line }
    } else if (current?.dev && (line.trim() === '' || /^\s*#/.test(line) || fence)) {
      close()
      current = { text: line }
    } else if (current) {
      current.text += `\n${line}`
    } else {
      current = { text: line }
    }
  }
  close()
  return chunks
}

/** Markdown as plain text for a Text: no bold, code ticks or leading dot. */
export function plainText(markdown: string): string {
  return markdown
    .split('\n')
    .map(line => line.replace(/^(\s*(?:[-*•]\s*)?)(?:\*\*|__)?(?:🔵|🟢|🟡|🟣|🟠|🔴|🟤|⚪|⚫)\s*/u, '$1'))
    .join('\n')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

/** When a limit resets, as "Fri 3:00 PM (in 2h 14m)"; undefined when it can't be read. */
export function resetText(resetsAt: string | undefined, now = Date.now()): string | undefined {
  if (!resetsAt) return undefined
  const asNumber = Number(resetsAt)
  const ms = Number.isFinite(asNumber) ? (asNumber < 1e12 ? asNumber * 1000 : asNumber) : Date.parse(resetsAt)
  if (!Number.isFinite(ms)) return undefined
  const when = new Date(ms).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
  const left = Math.max(0, Math.round((ms - now) / 60000))
  const days = Math.floor(left / 1440)
  const hours = Math.floor((left % 1440) / 60)
  const minutes = left % 60
  const span = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
  return `${when} (in ${span})`
}

/**
 * The report quoted in the app's note that a session the Manager started
 * finished a turn: `It reported (...): "<report>" Read it with ...`. The
 * app writes line breaks in it as ⏎.
 */
export function reportIn(text: string): string | undefined {
  const quoted = text.match(/It reported[^:]*:\s*"([\s\S]*?)"\s*(?:Read it with|$)/)?.[1]
  if (quoted === undefined) return undefined
  return quoted.replace(/\s*⏎\s*/g, '\n').trim()
}

/** The first `lines` lines of a reply, with a note of how many more there are. */
export function clip(text: string, lines: number): string {
  const rows = text.split('\n')
  if (rows.length <= lines) return text
  return `${rows.slice(0, lines).join('\n')}\n… ${rows.length - lines} more lines`
}

export const pct = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

/** Reads TODO.md's headings and `- [ ]` / `- [x]` items. */
export function parseTodo(source: string): Todos {
  const lines = source.split('\n').flatMap((raw, line): TodoLine[] => {
    const item = raw.match(/^\s*[-*] \[( |x|X)\] (.*)$/)
    if (item) return [{ line, text: item[2] ?? '', kind: 'item', isDone: item[1] !== ' ' }]
    const heading = raw.match(/^#{1,6} (.*)$/)
    if (heading) return [{ line, text: heading[1] ?? '', kind: 'heading', isDone: false }]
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

/** Whether a session runs inside a dev's worktree, rather than the Manager's folder. */
export const isDevWorktree = (cwd: string) => /\/\.claude\/worktrees\//.test(cwd)
