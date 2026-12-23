import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'
import { Valley } from '../hooks/valley/valley.js'

// The mod end to end: session events in, cells on screen out. Which show follows which event is checked in detail by
// tools/valley/check.mjs; these tests catch the wiring, a frame the terminal would refuse, and a timer left running.

const COLUMNS = 78
const LONG = { timeoutMs: 30_000 } // GOTCHAS 15
const BAND = {
  plugin: 'clawd',
  component: 'AbovePrompt',
  requestId: 'band',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 30,
    bodyColumns: COLUMNS,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const
type $T = Parameters<TestBody>[0]
const UP = { name: 'valley', since: 0 } // as /clawd valley leaves it

const decode = (text: string) => {
  const raw = atob(text),
    b = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) b[i] = raw.charCodeAt(i)
  return new Uint32Array(b.buffer)
}

type Screen = { cells: Uint32Array; rows: number; blits: number; asked: number; site: string; refused: number; isCovered: boolean }
/** What is on screen, from the drawing and every repaint after it. Its hooks go in before the first `$` call. */
async function begin(
  $: $T,
  on: On,
  { stored: also = {} as Record<string, unknown>, draft = '', shared = undefined as { bulbs: unknown } | undefined } = {},
) {
  const screen: Screen = { cells: new Uint32Array(), rows: 0, blits: 0, asked: 0, site: '', refused: 0, isCovered: false }
  const box: { text: string; tokens?: number } = { text: draft, tokens: 50_000 }
  const clock = mock.clock(on)
  const stored = { strip: UP, ...also }
  if (shared === undefined) mock.store(on, stored)
  else {
    // a store another window writes to as well
    on('store.get', (_, e) => ({ value: e.key === 'bulbs' ? shared.bulbs : e.key === 'strip' ? UP : undefined }))
    on('store.set', (_, e) => {
      if (e.key === 'bulbs') shared.bulbs = e.value
      return { value: { isSet: true, version: 1 } }
    })
  }
  on('command.register', () => ({ value: { command: 'clawd' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: undefined }))
  on('settings.read', () => ({ value: {} }))
  on('prompt.read', () => {
    screen.asked += 1
    return { value: { text: box.text, cursor: 0 } }
  })
  on('tool.check', () => ({ decision: 'allow' }))
  on('session.state', (_, e) => ({ status: e.status }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('agent.spawn', () => ({ model: 'x', agentId: 'a1' }))
  on('agent.report', (_, e) => ({ text: e.text }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200_000, ...(box.tokens === undefined ? {} : { tokens: box.tokens }) }, rateLimits: [] },
  }))
  on('ui.render', { component: 'Spinner' }, ($, e) => $.ui.resolve(e).Text({ children: '' }))
  on('ui.blit', (_, e) => {
    if (screen.isCovered) {
      screen.refused += 1
      return { value: { deny: 'no Raster of its own is mounted' } }
    }
    screen.site = e.requestId
    if ('cells' in e) {
      screen.cells = decode(e.cells)
      screen.rows = e.rows ?? screen.rows
      screen.blits += 1
    }
    return { value: {} }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return { clock, screen, box }
}

// A scene is recognised by its own packed frames: the one sharing the most drawn cells with the screen.
const book = new Valley({ columns: COLUMNS })
const SCENES = ['camp4', 'think', 'fail', 'search', 'web', 'forge', 'magic', 'helpers', 'needs', 'full', 'brick']
const album = new Map<string, Uint32Array[]>()
for (const id of SCENES) {
  const reel = book.reels.get(id)?.open()
  if (reel === undefined) throw new Error(`no clip ${id}`)
  const shots: Uint32Array[] = []
  for (let f = 0; f < reel.clip.n; f += 1) {
    if (f % 6 === 0) shots.push(reel.cells.slice())
    reel.next()
  }
  album.set(id, shots)
}
function placeOf(cells: Uint32Array) {
  let best = '',
    top = 0
  for (const [id, shots] of album) {
    const from = book.startOf(book.reels.get(id))
    for (const shot of shots) {
      let same = 0,
        all = 0
      for (let r = 0; r < 7; r += 1)
        for (let c = 0; c < COLUMNS; c += 1) {
          const p = (r * (shot.length / 21) + c + from) * 3,
            o = (r * COLUMNS + c) * 3
          if (shot[p] === 0x20 && shot[p + 2] === book.back) continue
          all += 1
          if (shot[p] === cells[o] && shot[p + 1] === cells[o + 1] && shot[p + 2] === cells[o + 2]) same += 1
        }
      if (same / all > top) {
        top = same / all
        best = id
      }
    }
  }
  return best
}
const start = ($: $T, text = 'go') => $.turn.start({ text, turnId: 't' })
const finish = ($: $T, answer = 'Done.') => $.turn.complete({ answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' })
const use = ($: $T, tool: string, id: string, agentId?: string) =>
  $.tool.check({ tool, input: {}, tool_use_id: id, ...(agentId ? { agentId } : {}) })
/** The tool is done: its result joins the conversation, which is the only word of it a mod gets in a real session. */
const used = ($: $T, tool: string, id: string, failed = false, agentId?: string) =>
  $.session.append({
    message: {
      type: 'user',
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: id, content: 'x', ...(failed ? { is_error: true } : {}) }],
    },
    door: 'tool-result',
    origin: { kind: 'tool', tool },
    uuid: `r-${id}`,
    ...(agentId ? { agentId } : {}),
  })

test('the strip: one legal seven-row raster, a click sheet over it, and no Button', async ($, on) => {
  await begin($, on)
  const ui = await $.ui.mount(BAND)
  const art = await ui.find({ key: 'strip' })
  expect(art?.type).toBe('Raster')
  expect(art?.props.rows).toBe(7)
  expect(art?.props.columns).toBe(COLUMNS)
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  // under the picture the sheet never gets a click (0.6.0: he ignored every one), so it comes last
  const order = JSON.stringify((await ui.find({ type: 'Box' }))?.children)
  expect(order).toContain('touch')
  expect(order.indexOf('touch')).toBeGreaterThan(order.indexOf('Raster'))
  // and it draws itself anew at the picture's pace, or the picture under it stands still (2026-12-22)
  const sheet = JSON.stringify(await ui.drawn({ in: 'touch' }))
  await ui.advance(200)
  expect(JSON.stringify(await ui.drawn({ in: 'touch' }))).not.toBe(sheet)
  const cells = decode(String(art?.props.cells)),
    pairs = new Set<string>()
  expect(cells.length).toBe(COLUMNS * 7 * 3)
  for (let i = 0; i < cells.length; i += 3) {
    expect((cells[i] ?? 0) >= 0x20 && (cells[i] ?? 0) <= 0xffff).toBe(true)
    pairs.add(`${cells[i + 1]},${cells[i + 2]}`)
    for (const v of [cells[i + 1] ?? 0, cells[i + 2] ?? 0]) expect(((v >> 4) & 0x0f0f0f) === (v & 0x0f0f0f)).toBe(true) // only colours the terminal shows as they are
  }
  expect(pairs.size).toBeLessThanOrEqual(1024)
  expect(placeOf(cells)).toBe('camp4')
  await ui.unmount()
})

test('each kind of work takes him to its own place, and a finished turn brings him home', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await clock.advance(200)
  await start($)
  for (const [i, [tool, place]] of [
    ['Read', 'search'],
    ['WebFetch', 'web'],
    ['Bash', 'forge'],
    ['Write', 'magic'],
  ].entries()) {
    await use($, tool ?? '', `c${i}`)
    await clock.advance(7000)
    expect(placeOf(screen.cells)).toBe(place)
    await used($, tool ?? '', `c${i}`)
  }
  await finish($)
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('camp4')
  await ui.unmount()
})

test('a finished tool lets him go back to thinking, a failed one trips him, and a failure of a helper is not his', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await start($)
  await use($, 'Read', 'c1')
  await clock.advance(7000)
  await used($, 'Read', 'c1')
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('think')
  await use($, 'Edit', 'c2')
  await clock.advance(7000)
  await used($, 'Bash', 'h1', true, 'a1')
  await clock.advance(3000)
  expect(placeOf(screen.cells)).toBe('forge')
  await used($, 'Edit', 'c2', true)
  let fell = false
  for (let i = 0; i < 10; i += 1) {
    await clock.advance(500)
    fell ||= placeOf(screen.cells) === 'fail'
  }
  expect(fell).toBe(true)
  await ui.unmount()
})

test('a question to you stops everything else, whichever way it is asked', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await start($)
  await use($, 'Edit', 'c1')
  await clock.advance(3000)
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('needs')
  await $.session.state({ status: 'busy' })
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('forge')
  await used($, 'Edit', 'c1')
  await use($, 'AskUserQuestion', 'c2')
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('needs')
  await used($, 'AskUserQuestion', 'c2')
  await finish($, 'I can do either. **Which one do you want?**')
  await clock.advance(7000)
  expect(placeOf(screen.cells)).toBe('needs')
  await ui.unmount()
})

test('helpers: their own tool calls are not his, and he waits at the cabin until they are back', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await start($)
  await $.agent.spawn({
    tool_use_id: 'c1',
    prompt: '',
    description: '',
    subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' },
    parentModel: 'x',
    background: true,
    fork: false,
  })
  await use($, 'WebFetch', 'h1', 'a1')
  await clock.advance(12_000)
  expect(placeOf(screen.cells)).toBe('helpers')
  await $.agent.report({
    agentId: 'a1',
    subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' },
    status: 'completed',
    text: '',
  })
  await finish($)
  await clock.advance(14_000)
  expect(placeOf(screen.cells)).toBe('camp4')
  await ui.unmount()
})

test("a workflow's agent sends no report: its last turn brings it home", LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await start($)
  await $.agent.spawn({
    tool_use_id: 'c1',
    prompt: '',
    description: '',
    subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' },
    parentModel: 'x',
    background: true,
    fork: false,
  })
  await clock.advance(12_000)
  expect(placeOf(screen.cells)).toBe('helpers')
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 'h', reason: 'answer', agentId: 'a1' })
  await clock.advance(12_000)
  expect(placeOf(screen.cells)).toBe('think')
  await ui.unmount()
})

test('a phone on the same session leaves him moving in the terminal', async ($, on) => {
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => $.ui.resolve(e).Text({ children: '' }))
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await clock.advance(1000)
  const phone = await $.ui.mount({ ...BAND, surface: 'mobile' })
  const before = screen.blits
  await clock.advance(2000)
  expect(screen.blits).toBeGreaterThan(before + 5)
  await phone.unmount()
  await ui.unmount()
})

test('a bulb lit in another window counts here too', LONG, async ($, on) => {
  const shared = { bulbs: 2 as unknown }
  const { clock } = await begin($, on, { shared })
  const ui = await $.ui.mount(BAND)
  await clock.advance(200)
  shared.bulbs = 6
  await start($)
  await use($, 'Edit', 'c1')
  await clock.advance(500)
  await used($, 'Edit', 'c1')
  await finish($)
  expect(shared.bulbs).toBe(7)
  await ui.unmount()
})

// session.compact never reached the mod past Claude Code's own safety mod, so the scene never played (2026-12-23)
test(
  'packing the chat down: the spinner starts it, a chat with no size yet brings out the brick, stopping it does not',
  LONG,
  async ($, on) => {
    const { clock, screen, box } = await begin($, on)
    const ui = await $.ui.mount(BAND)
    const says = async (message: string | null) => {
      await (
        await $.ui.mount({
          plugin: 'clawd',
          component: 'Spinner',
          requestId: 'spin',
          surface: 'terminal',
          props: { word: 'Baking', message, suffix: '\u2026', mode: 'requesting' },
        })
      ).unmount()
    }
    const later = async () => {
      const seen = new Set<string>()
      for (let i = 0; i < 12; i += 1) {
        await clock.advance(500)
        seen.add(placeOf(screen.cells))
      }
      return seen
    }
    await start($)
    await says('Fixing the compact view')
    expect((await later()).has('full')).toBe(false)
    await says('Compacting conversation')
    expect((await later()).has('full')).toBe(true)
    await says(null)
    expect((await later()).has('brick')).toBe(false)
    await says('Compacting conversation')
    await later()
    box.tokens = undefined
    await $.session.state({ status: 'idle' })
    expect((await later()).has('brick')).toBe(true)
    await ui.unmount()
  },
)
test('the ninth finished job opens the big run and closes it again; a draft in the box holds it back', LONG, async ($, on) => {
  const { clock, screen, box } = await begin($, on, { stored: { bulbs: 8 } })
  const ui = await $.ui.mount(BAND)
  const rowsNow = async () => Number((await ui.find({ key: 'strip' }))?.props.rows)
  const job = async (id: string) => {
    await start($)
    await use($, 'Edit', id)
    await clock.advance(500)
    await used($, 'Edit', id)
    await finish($)
  }
  await job('c1')
  let tallest = 0
  for (let i = 0; i < 20; i += 1) {
    await clock.advance(1000)
    tallest = Math.max(tallest, await rowsNow())
  }
  expect(tallest).toBe(24)
  expect(await rowsNow()).toBe(7)
  for (let i = 2; i < 10; i += 1) {
    await job(`c${i}`)
    await clock.advance(1000)
  }
  box.text = 'half a thought'
  await job('c10')
  for (let i = 0; i < 20; i += 1) {
    await clock.advance(1000)
    expect(await rowsNow()).toBe(7)
  }
  expect(screen.asked).toBeGreaterThan(0)
  await ui.unmount()
})

test('a run cut off by a new turn is not lost: all nine stay lit, and it plays when the next one ends', LONG, async ($, on) => {
  const shared = { bulbs: 8 as unknown }
  const { clock } = await begin($, on, { shared })
  const ui = await $.ui.mount(BAND)
  const rowsNow = async () => Number((await ui.find({ key: 'strip' }))?.props.rows)
  const job = async (id: string) => {
    await start($)
    await use($, 'Edit', id)
    await clock.advance(500)
    await used($, 'Edit', id)
    await finish($)
  }
  await job('c1')
  await clock.advance(3000) // the ninth bulb is lighting, and you send the next thing
  await start($)
  await clock.advance(2000)
  expect(await rowsNow()).toBe(7)
  expect(shared.bulbs).toBe(9)
  await finish($)
  let tallest = 0
  for (let i = 0; i < 20; i += 1) {
    await clock.advance(1000)
    tallest = Math.max(tallest, await rowsNow())
  }
  expect(tallest).toBe(24)
  expect(shared.bulbs).toBe(0)
  await ui.unmount()
})

test('/clawd run plays the big run on the spot, or says why not, and leaves the count alone', LONG, async ($, on) => {
  const shared = { bulbs: 3 as unknown }
  const { clock } = await begin($, on, { shared })
  const typed = { command: 'clawd', args: 'run' } as Parameters<typeof $.command.run>[0]
  const low = await $.ui.mount({ ...BAND, props: { ...BAND.props, maxRows: 11 } })
  expect((await $.command.run(typed)).text).toContain('6 lines taller')
  await low.unmount()
  const ui = await $.ui.mount(BAND)
  const rowsNow = async () => Number((await ui.find({ key: 'strip' }))?.props.rows)
  await start($)
  expect((await $.command.run(typed)).text).toContain('working')
  await finish($)
  await clock.advance(3000)
  expect((await $.command.run(typed)).text).toBe('Off he goes.')
  let tallest = 0
  for (let i = 0; i < 14; i += 1) {
    await clock.advance(1000)
    tallest = Math.max(tallest, await rowsNow())
  }
  expect(tallest).toBe(24)
  expect(await rowsNow()).toBe(7)
  expect(shared.bulbs).toBe(3)
  await ui.unmount()
})

test('a click on him makes him jump with a heart; a click beside him does nothing', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  const hearts = () => {
    let n = 0
    for (let i = 0; i < screen.cells.length; i += 3) if (screen.cells[i] === 0x2665) n += 1
    return n
  }
  await clock.advance(500)
  const him = book.heroColumn()
  await ui.pointer({ type: 'down', x: him + 30, y: 4, button: 'left', in: 'touch' })
  await clock.advance(300)
  expect(hearts()).toBe(0)
  await ui.pointer({ type: 'down', x: him, y: 4, button: 'left', in: 'touch' })
  await clock.advance(300)
  expect(hearts()).toBe(1)
  await ui.unmount()
})

test('he draws only as often as he needs: 7 a second at rest, 15 at work, half in a window you are not in', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on) // drawing 30 a second everywhere spun up a laptop's fans (2026-12-22)
  const ui = await $.ui.mount(BAND)
  const rate = async (settle: number) => {
    await clock.advance(settle)
    const from = screen.blits
    await clock.advance(3000)
    return (screen.blits - from) / 3
  }
  const between = (n: number, low: number, high: number) => {
    expect(n).toBeGreaterThanOrEqual(low)
    expect(n).toBeLessThanOrEqual(high)
  }
  between(await rate(1000), 5, 7)
  await ui.setWindowFocused(false)
  between(await rate(1000), 3, 4.1)
  await ui.setWindowFocused(true)
  await start($)
  await use($, 'Edit', 'c1')
  between(await rate(3000), 13, 16)
  await ui.setWindowFocused(false)
  between(await rate(500), 6, 8)
  await ui.unmount()
})

test('drawn anew after you come back to the window, he is at full pace again', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const away = await $.ui.mount(BAND)
  await away.setWindowFocused(false)
  await clock.advance(1000)
  await away.unmount() // a question box took his place, and you came back to answer it
  const ui = await $.ui.mount(BAND)
  await clock.advance(1000)
  const from = screen.blits
  await clock.advance(3000)
  expect((screen.blits - from) / 3).toBeGreaterThanOrEqual(5)
  await ui.unmount()
})

test('/clawd hides him, stops the clock and is remembered; again brings him back', async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await clock.advance(1000)
  expect(screen.blits).toBeGreaterThan(3)
  const typed = { command: 'clawd', args: '' } as Parameters<typeof $.command.run>[0]
  expect((await $.command.run(typed)).text).toContain('hidden')
  await ui.redraw()
  expect(await ui.find({ key: 'strip' })).toBeUndefined()
  const held = screen.blits
  await clock.advance(3000)
  expect(screen.blits).toBe(held)
  expect((await $.command.run(typed)).text).toContain('back')
  await ui.redraw()
  await clock.advance(500)
  expect(screen.blits).toBeGreaterThan(held)
  await ui.unmount()
})

test('a survey, a short window or a narrow one gets its rows back', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await begin($, on)
  for (const props of [{ hasSurvey: true }, { maxRows: 6 }, { bodyColumns: 39 }]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, ...props } })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  }
})

const QUESTIONS = [
  {
    question: 'Which colour should the button be?',
    header: 'Colour',
    multiSelect: false,
    options: [
      { label: 'Blue', description: 'Matches the header' },
      { label: 'Orange', description: 'Matches the logo' },
    ],
  },
]
const boxIn = (rows: number, columns: number = COLUMNS) =>
  ({
    plugin: 'clawd',
    component: 'AskUserQuestion',
    requestId: 'c9',
    surface: 'terminal',
    viewport: { columns, rows, isFullscreen: true },
    props: { tool: 'AskUserQuestion', questions: QUESTIONS, tool_use_id: 'c9' },
  }) as const

test('while the question box is open he waves above it, and goes back to work once it is answered', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const band = await $.ui.mount(BAND)
  await start($)
  await use($, 'Edit', 'c1')
  await clock.advance(5000)
  await used($, 'Edit', 'c1')
  await use($, 'AskUserQuestion', 'c9')
  await band.unmount() // Claude Code draws no band while the box is open
  const box = await $.ui.mount(boxIn(44))
  const raster = await box.find({ key: 'strip' })
  expect(raster?.type).toBe('Raster')
  expect(raster?.props.rows).toBe(7) // 12 at most are allowed there
  await clock.advance(1000)
  expect(screen.site).toBe('c9')
  expect(placeOf(screen.cells)).toBe('needs')
  await used($, 'AskUserQuestion', 'c9')
  await box.unmount()
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } })
  await use($, 'Edit', 'c2')
  await clock.advance(7000)
  expect(screen.site).toBe('band')
  expect(placeOf(screen.cells)).toBe('forge')
  await ui.unmount()
})

test('he stays out of the question box where there is no room for him, or when he is hidden', async ($, on) => {
  await begin($, on)
  for (const at of [boxIn(20), boxIn(44, 39)]) {
    // a short window, a narrow one
    const ui = await $.ui.mount(at)
    expect(await ui.find({ key: 'strip' })).toBe(undefined)
    await ui.unmount()
  }
  await $.command.run({ command: 'clawd', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: COLUMNS } })
  const ui = await $.ui.mount(boxIn(44))
  expect(await ui.find({ key: 'strip' })).toBe(undefined)
  await ui.unmount()
})

test('covered by a permission prompt he tries once a second, and is back at full pace the moment he is seen', LONG, async ($, on) => {
  const { clock, screen } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await start($)
  await clock.advance(3000)
  screen.isCovered = true
  await clock.advance(5000)
  screen.refused = 0
  await clock.advance(10_000)
  expect(screen.refused).toBeLessThanOrEqual(11)
  expect(screen.refused).toBeGreaterThanOrEqual(5)
  screen.isCovered = false
  await clock.advance(1500)
  screen.blits = 0
  await clock.advance(2000)
  expect(screen.blits).toBeGreaterThanOrEqual(20)
  await ui.unmount()
})
