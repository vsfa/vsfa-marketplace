import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { ActionRow, LedgerRow } from '../types'

const PANE = 'aof-ledger'
// Folder holding the ledger, within the session's working directory only:
// the project root's aof_orchestrator folder, or the working directory itself.
const BASES = ['aof_orchestrator', '.']

const rows = atom({ plugin: 'aof-mod', key: 'rows' } as const, [] as LedgerRow[], { shape: 'rows-1' })
const actions = atom({ plugin: 'aof-mod', key: 'actions' } as const, [] as ActionRow[], { shape: 'actions-1' })
const selected = atom({ plugin: 'aof-mod', key: 'selected' } as const, '', { shape: 'selected-1' })
const detail = atom({ plugin: 'aof-mod', key: 'detail' } as const, '', { shape: 'detail-1' })
const error = atom({ plugin: 'aof-mod', key: 'error' } as const, '', { shape: 'error-1' })

const clean = (cell: string) => cell.trim().replace(/^`+|`+$/g, '').trim()

function parseLedger(text: string): LedgerRow[] {
  const out: LedgerRow[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('|')) continue
    const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(clean)
    if (cells.length < 4) continue
    if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue // separator
    const [id = '', status = '', name = '', memory = ''] = cells
    if (/^(subagent\s*)?(unique\s*)?id$/i.test(id) || /^status$/i.test(status)) continue // header
    out.push({ id, status, name, memory })
  }
  return out
}


type Field = { label: string; lines: string[] }

// Reads "Task title: ...", "- Task status: ..." or '"Task output": ...' lines;
// lines that follow a field and are not a field themselves belong to it.
function parseTask(text: string): Record<string, Field> {
  const out: Record<string, Field> = {}
  let cur: Field | undefined
  for (const raw of text.split('\n')) {
    const m = raw.match(/^[\s\-*]*["`]?(Task (?:title|status|start time|end time|input|output))["`]?\s*:\s*(.*)$/i)
    if (m) {
      const label = m[1] ?? ''
      const rest = (m[2] ?? '').trim()
      const key = label.toLowerCase()
      cur = { label, lines: rest ? [rest] : [] }
      out[key] = cur
    } else if (cur && raw.trim()) {
      cur.lines.push(raw.trim())
    }
  }
  return out
}

// Splits on , or ; that sit outside parentheses.
function splitTop(s: string): string[] {
  const parts: string[] = []
  let depth = 0
  let buf = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth = Math.max(0, depth - 1)
    if ((ch === ',' || ch === ';') && depth === 0) {
      parts.push(buf)
      buf = ''
    } else buf += ch
  }
  parts.push(buf)
  return parts.map(x => x.trim()).filter(Boolean)
}

// A list when the value spans bullet lines, or holds several comma/semicolon
// separated items, or several space-separated paths.
function asList(lines: string[]): string[] | undefined {
  const bullets = lines.filter(l => /^([-*•]|\d+[.)])\s+/.test(l))
  if (bullets.length > 0 && bullets.length >= lines.length - 1) {
    return lines.map(l => l.replace(/^([-*•]|\d+[.)])\s+/, '')).filter(Boolean)
  }
  const joined = lines.join(' ')
  const parts = splitTop(joined)
  if (parts.length > 1) return parts
  const paths = joined.split(/\s+(?=\.\.?\/|https?:\/\/)/).map(x => x.trim()).filter(Boolean)
  if (paths.length > 1) return paths
  return undefined
}

// 12192026T10:48 -> 12/19/2026 10:48
function prettyTime(v: string): string {
  const m = v.match(/^(\d{2})(\d{2})(\d{4})T(\d{1,2}:\d{2})$/)
  return m ? `${m[1]}/${m[2]}/${m[3]} ${m[4]}` : v
}

function parseActions(text: string): ActionRow[] {
  const out: ActionRow[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('|')) continue
    const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(clean)
    if (cells.length < 3) continue
    if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue
    const [time = '', category = ''] = cells
    if (/^timestamp$/i.test(time)) continue
    out.push({ time, category, text: cells.slice(2).join(' | ') })
  }
  return out
}

async function findBase($: any): Promise<string | undefined> {
  for (const b of BASES) {
    if (await $.fs.exists(`${b}/subagents_ledger.MD`)) return b
  }
  return undefined
}

function memoryPath(base: string, memory: string): string {
  const m = memory.replace(/^\[.*?\]\((.*?)\)$/, '$1')
  if (m.includes('/')) return m
  return `${base}/sub_agents_memory/${m}`
}

async function refresh($: any) {
  try {
    const base = await findBase($)
    if (base === undefined) throw new Error('no ledger')
    const text: string = await $.fs.read(`${base}/subagents_ledger.MD`)
    const next = parseLedger(text)
    try {
      const tracker: string = await $.fs.read(`${base}/activity_tracker.MD`)
      const nextActions = parseActions(tracker)
      const prevActions = await read($, actions)
      if (JSON.stringify(prevActions) !== JSON.stringify(nextActions)) await update($, actions, () => nextActions)
    } catch {
      // no tracker yet: leave the actions as they are
    }
    const prev = await read($, rows)
    if (JSON.stringify(prev) !== JSON.stringify(next)) await update($, rows, () => next)
    if ((await read($, error)) !== '') await update($, error, () => '')
  } catch {
    const msg = `No aof_orchestrator/subagents_ledger.MD found from this directory.`
    if ((await read($, error)) !== msg) await update($, error, () => msg)
  }
}

async function select($: any, row: LedgerRow) {
  await update($, selected, () => row.id)
  let text: string
  try {
    const base = (await findBase($)) ?? 'aof_orchestrator'
    text = await $.fs.read(memoryPath(base, row.memory))
  } catch {
    text = `Could not read memory file: ${row.memory || '(none listed)'}`
  }
  await update($, detail, () => text)
}


export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'ledger',
      description: 'Open the AOF subagents ledger pane',
    })
    void $.ui.open({ id: PANE, title: 'Subagents ledger' })
    void refresh($)
    $.clock.every(3000, () => refresh($))
    return next(e)
  })

  on('command.run', { command: 'ledger' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Subagents ledger' })
    await refresh($)
    return { text: 'Subagents ledger pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, rows)
    const sel = await read($, selected)
    const err = await read($, error)
    const acts = await read($, actions)
    const actionRoom = Math.max(3, Math.floor(((e.viewport?.rows ?? 30) - 8) / 3))
    const color = (s: string) =>
      /complet|done/i.test(s) ? 'green' : /progress|running/i.test(s) ? 'yellow' : /fail|error/i.test(s) ? 'red' : undefined

    if (sel) {
      const row = list.find(r => r.id === sel)
      const text = await read($, detail)
      const task = parseTask(text)
      const outList = task['task output'] ? asList(task['task output'].lines) : undefined
      return (
        <Box flexDirection="column">
          <Button key="back" onPress={() => update($, selected, () => '')}>
            <Text bold>← Back to ledger</Text>
          </Button>
          <Text bold>{row?.name ?? sel}</Text>
          <Text>
            <Text dimColor>{sel} · </Text>
            <Text color={color(row?.status ?? '')}>{row?.status ?? ''}</Text>
          </Text>
          <Text dimColor>{row ? row.memory : ''}</Text>
          <Box flexDirection="column" marginTop={1} overflowY="scroll">
            {Object.keys(task).length === 0 && <Text>{text}</Text>}
            {task['task title'] && (
              <Text>
                <Text bold>Task title: </Text>
                <Text>{task['task title'].lines.join(' ')}</Text>
              </Text>
            )}
            {task['task status'] && (
              <Text>
                <Text bold>Task status: </Text>
                <Text color={color(task['task status'].lines.join(' '))}>{task['task status'].lines.join(' ')}</Text>
              </Text>
            )}
            {task['task start time'] && (
              <Text>
                <Text bold>Task start time: </Text>
                <Text>{prettyTime(task['task start time'].lines.join(' '))}</Text>
              </Text>
            )}
            {task['task end time'] && (
              <Text>
                <Text bold>Task end time: </Text>
                <Text>{prettyTime(task['task end time'].lines.join(' '))}</Text>
              </Text>
            )}
            {task['task input'] && (
              <Box flexDirection="column" marginTop={1}>
                <Text bold>Task input:</Text>
                <Box borderStyle="round" borderColor="cyan" paddingX={1} flexDirection="column">
                  <Text color="cyan">{task['task input'].lines.join(' ')}</Text>
                </Box>
              </Box>
            )}
            {task['task output'] && (
              <Box flexDirection="column" marginTop={1}>
                <Text bold>Task output:</Text>
                {outList ? (
                  outList.map((item, i) => <Text key={String(i)}>  • {item}</Text>)
                ) : (
                  <Text>{task['task output'].lines.join(' ')}</Text>
                )}
              </Box>
            )}
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        <Box justifyContent="center">
          <Text bold>AOF Inspector</Text>
        </Box>
        <Box justifyContent="center">
          <Text dimColor>{'─'.repeat(Math.max(10, Math.floor((e.viewport?.columns ?? 40) / 2)))}</Text>
        </Box>
        {err !== '' && <Text dimColor>{err}</Text>}
        <Box flexDirection="column" borderStyle="round" borderColor="gray" paddingX={1}>
          <Text bold>Orchestrator actions</Text>
          {acts.length === 0 && <Text dimColor>No actions recorded.</Text>}
          {acts.slice(-actionRoom).reverse().map((a, i) => (
            <Text key={String(i)} wrap="truncate-end">
              <Text dimColor>{prettyTime(a.time)} </Text>
              <Text color={a.category.toLowerCase() === 'decision' ? 'cyan' : undefined} bold>{a.category} </Text>
              <Text>{a.text}</Text>
            </Text>
          ))}
        </Box>
        <Box flexDirection="column" borderStyle="round" borderColor="gray" paddingX={1}>
          <Text bold>Subagents activity</Text>
          {err === '' && list.length === 0 && <Text dimColor>Ledger is empty.</Text>}
          {list.map(r => (
            <Button key={r.id} plain onPress={() => select($, r)}>
              <Box flexDirection="column">
                <Text>
                  <Text color={color(r.status)}>● </Text>
                  <Text bold>{r.name}</Text>
                </Text>
                <Text dimColor>
                  {r.status} · {r.id}
                </Text>
              </Box>
            </Button>
          ))}
        </Box>
      </Box>
    )
  })
}
