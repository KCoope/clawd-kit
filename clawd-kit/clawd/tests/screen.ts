import { mock } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Look, Simple } from '../hooks/simple/simple'

// What the simple strip's tests look at: the cells last sent to the terminal, and him among them, found by his colour.

type $T = Parameters<TestBody>[0]
type Band = ReturnType<typeof bandOf>

export const TICK_MS = 90
const GROUND_ROW = 4 // where his legs stand

export class Screen {
  words = new Uint32Array()
  columns = 0
  draws = 0 // pictures sent since the start, not counting the band being laid out
  constructor(private look: Look) {}

  show(cells: string, columns: number) {
    const raw = atob(cells)
    this.words = new Uint32Array(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer)
    this.columns = columns
  }
  /** One of a cell's three words: 0 its glyph, 1 its colour, 2 its background. */
  word(x: number, y: number, which = 0) {
    return this.words[(y * this.columns + x) * 3 + which] ?? 0
  }
  has(glyphs: string[]) {
    const wanted = new Set(glyphs.map(g => g.codePointAt(0)))
    return this.words.some((v, i) => i % 3 === 0 && wanted.has(v))
  }

  /** The rows with him in them: which row, his first column, and what he shows there. */
  private him() {
    const rows: { y: number; left: number; text: string }[] = []
    for (let y = 0; y < 6; y += 1) {
      const his = Array.from({ length: this.columns }, (_, x) => x).filter(x => this.word(x, y, 1) === this.look.ink)
      if (his.length > 0) rows.push({ y, left: his[0] ?? 0, text: his.map(x => String.fromCodePoint(this.word(x, y))).join('') })
    }
    return rows
  }
  /** His black eyes: how many cells of him have black behind them, each all coat but for the one pixel that is the eye. */
  eyes() {
    return Array.from({ length: this.columns * 6 }, (_, i) => i).filter(
      i =>
        this.words[i * 3 + 1] === this.look.ink &&
        this.words[i * 3 + 2] === 0 &&
        '▛▜▙▟'.includes(String.fromCodePoint(this.words[i * 3] ?? 0)),
    ).length
  }
  /** Rows he is off the ground. With nothing on the ground row he is in the air, and his top row is there. */
  lift() {
    const rows = this.him()
    return rows.some(row => row.y === GROUND_ROW) ? 0 : this.look.top - (rows[0]?.y ?? NaN)
  }
  /** Part r of him, counted from his head. A crouch leaves the top one empty, a jump's top the legs (GOTCHAS 14). */
  private part(r: number) {
    return this.him().find(row => row.y === this.look.top + r - this.lift())
  }
  text(r: number) {
    return this.part(r)?.text ?? ''
  }
  top(r: number) {
    return this.part(r)?.y ?? NaN
  }
  left(r: number) {
    return this.part(r)?.left ?? NaN
  }
}

export const bandOf = (bodyColumns: number) => ({
  plugin: 'clawd',
  component: 'AbovePrompt' as const,
  requestId: 'band',
  surface: 'terminal' as const,
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
})

/** Starts the mod in a theme. Its hooks go in before the first `$` call. */
export async function begin($: $T, on: On, { theme, look, engineDraws = false }: { theme: string; look: Look; engineDraws?: boolean }) {
  const screen = new Screen(look)
  const relaid = { count: 0 } // times the whole band was asked for again
  const clock = mock.clock(on)
  mock.store(on)
  on('env.get', () => ({ value: undefined }))
  on('settings.read', () => ({ value: { theme } }))
  on('command.register', () => ({ value: { command: 'clawd' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('state.set', ($, e, next) => {
    if (e.plugin === 'clawd' && e.key === 'frame') relaid.count += 1
    return next(e)
  })
  on('ui.blit', (_, e) => {
    if ('cells' in e) {
      screen.show(e.cells, e.columns ?? screen.columns)
      screen.draws += 1
    }
    return { value: {} }
  })
  if (engineDraws) {
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return Text({ children: 'engine' })
    })
  }
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  /** Puts the band up, and keeps the screen in step when it is laid out again. */
  const mount = async (band: Band) => {
    const ui = await $.ui.mount(band)
    const see = async () => {
      const art = await ui.find({ key: 'strip' })
      if (art !== undefined) screen.show(String(art.props.cells), Number(art.props.columns))
    }
    await see()
    return {
      find: (query: Parameters<typeof ui.find>[0]) => ui.find(query),
      findAll: (query: Parameters<typeof ui.findAll>[0]) => ui.findAll(query),
      unmount: () => ui.unmount(),
      setWindowFocused: (on: boolean) => ui.setWindowFocused(on),
      redraw: async (props?: Parameters<typeof ui.redraw>[0]) => {
        await ui.redraw(props)
        await see()
      },
      /** The pointer over him, or `beside` columns away. */
      point: (type: 'down' | 'enter' | 'move' | 'leave', button: 'left' | 'right' = 'left', beside = 0) =>
        ui.pointer({
          type,
          x: screen.left(1) + 2 + beside,
          y: screen.top(1),
          ...(type === 'down' ? { button } : {}),
          in: 'touch',
        } as Parameters<typeof ui.pointer>[0]),
    }
  }
  return { clock, screen, mount, relaid }
}

/** The cells he and what comes his way both want, over a long run. Drawn over it he would hide it, so this asks the strip itself. */
export function touches(strip: Simple, ticks: number, isThing: (glyph: number, colour: number, back: number) => boolean) {
  const found: string[] = []
  let frames = 0 // with something in his way on screen
  strip.resize(80)
  strip.work(true)
  strip.turnStart()
  for (let tick = 0; tick < ticks; tick += 1) {
    strip.advance()
    const words = strip.scene()
    let any = false
    for (let i = 0; i < words.length; i += 3) {
      if (!isThing(words[i] ?? 0, words[i + 1] ?? 0, words[i + 2] ?? 0)) continue
      any = true
      const x = (i / 3) % 80
      const y = Math.floor(i / 3 / 80)
      if (strip.hits(x, y)) found.push(`tick ${tick} row ${y} column ${x}`)
    }
    if (any) frames += 1
  }
  return { found, frames }
}
