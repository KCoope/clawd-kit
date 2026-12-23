import { atom, read, update } from 'claude-code'
import type { Register, Timer } from 'claude-code'
import { PEAKS } from './simple/peaks'
import { pick } from './pick'
import { ROWS as SIMPLE_ROWS, Simple, TICK_MS } from './simple/simple'
import { TREES } from './simple/trees'
import { LEAST_COLUMNS, ROWS, RUN_NEEDS, Valley } from './valley/valley.js'

// Clawd above the prompt, in two strips and two colours.
// The simple strip (simple.ts) is drawn as it goes. The valley (valley.js) plays packed frames and decides which show is
// on: drawing such a scene here takes 60 to 110 ms a frame, so they are drawn ahead of time (tools/valley/bake.mjs).
// Either way the band is one picture with a click sheet over it, and a tick sends only the picture: laying the whole band
// out again each tick cost the simple strip three times what the valley costs (7.4% of a core at rest, 2026-12-23).
// This file tells whichever is on what the session is doing, and puts it on screen. /clawd picks the strip, kept for this
// install; the colour comes from the theme, which a mod may read and not set (2026-12-23). Before 0.6.0 each look was a
// mod of its own, and swapping meant running the installer.
// It watches tool calls through `tool.check` and `session.append`, never `tool.call`: a hook there turns off some of a
// tool's own behaviour, and this one only looks. `$` is allowed only at call sites.

const isOn = atom({ plugin: 'clawd', key: 'isOn' } as const, true)
const frame = atom({ plugin: 'clawd', key: 'frame' } as const, 0)

type Strip = 'simple' | 'valley'
type Colour = 'orange' | 'blue'
const LOOKS = { orange: TREES, blue: PEAKS }
const THEMES = { orange: 'Clawd', blue: 'Clawd Blue' }
/**
 * The colour a theme asks for: one of Clawd's own decides, any other leaves it to the installer's pick. The installer's
 * themes are custom:clawd and custom:clawd-blue; the one-line install's are custom:clawd:clawd and custom:clawd:clawd-blue.
 */
const colourOf = (theme: unknown): Colour => {
  const his = /^custom:(?:clawd:)?clawd(-blue)?$/.exec(String(theme))
  return his ? (his[1] ? 'blue' : 'orange') : pick.colour
}
const NIGHT = { orange: '#211812', blue: '#0f1724' } // what the installer's window colour says it is

const MOST_COLUMNS = 512
const HIDDEN_MS = 1000 // between tries while something covers him, so he costs next to nothing there
const DRAFT_MS = 300 // between looks at your draft, only around the big run
const ASKS = new Set(['AskUserQuestion', 'ExitPlanMode']) // these wait on you, not on the computer

let strip: Strip = pick.strip
let colour: Colour = pick.colour
const simple = new Simple(LOOKS[colour])
let valley: Valley | undefined // only while it is the strip
let bulbs = 0 // lit so far, as last read
let left = 100 // share of the usage limit left
let window = '' // the window's own colour, when the installer's block set one
let mintty = false // Git Bash's window draws shades as an even colour, and is slow with some blocks: see valley.js
let site: string | undefined // the band's requestId while he is drawn
let drawn = { columns: 0, rows: 0, pace: 0 } // the size last put on screen, and the pace its click sheet was given
let timer: Timer | undefined
let start: (() => void) | undefined // starts the timer, or changes its pace; set once the session is up
let pace = 0 // the timer's milliseconds
let last = 0 // the clock at the last step
let looked = 0 // the clock at the last look at your draft
let busy = false
let unseen = 0 // repaints refused in a row: a menu or a permission prompt is where he was
let hasTouch = true // false where the click sheet can't run
let front = true // is this the window you are in
let inTurn = false // is Claude at work on a prompt of yours
let met = false // has he been drawn since the mod loaded
let packing = false // is the conversation being summarized to make room
const open = new Set<string>() // tool calls under way in the main conversation
const asking = new Set<string>() // those among them that wait on you
const helpers = new Set<string>()

const encode = (words: Uint32Array): string => {
  const bytes = new Uint8Array(words.buffer, words.byteOffset, words.byteLength) as Uint8Array & { toBase64?: () => string }
  if (bytes.toBase64) return bytes.toBase64()
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}
const stop = () => {
  timer?.cancel()
  timer = undefined
}
/** The packing is over. A chat just summarized has no size until Claude's next answer; one that was stopped still has its own. */
const packed = (done: boolean) => {
  packing = false
  if (done) valley?.packed()
  else valley?.pack(false)
}
/** About how many rows a question box takes, at its longest question: he never pushes an answer out of sight. */
const boxRows = (questions: readonly unknown[], columns: number) => {
  const lines = (text: unknown) => Math.ceil(String(text ?? '').length / Math.max(20, columns - 10))
  return (
    11 +
    Math.max(
      0,
      ...(questions as { question?: unknown; options?: { label?: unknown; description?: unknown }[] }[]).map(
        q => lines(q.question) + (q.options ?? []).reduce((sum, o) => sum + lines(o.label) + lines(o.description), 0),
      ),
    )
  )
}
/** Did the answer end by asking something? Its last line, without the marks around it, ends in a question mark. */
const endsOnQuestion = (answer: string) => /\?["')*_`\s]*$/.test(answer.trim())
/** Share of the usage limit left, from whichever window is fuller; a plan without one leaves the fire full. */
const leftOf = (limits: readonly { kind: string; percentUsed: number }[]) =>
  100 - Math.min(100, Math.max(0, ...limits.filter(l => l.kind === 'five_hour' || l.kind === 'seven_day').map(l => l.percentUsed)))

/** The valley that is up right now. */
const current = () => valley
/** Puts the valley up in today's colour, caught up with a session that may be well under way. */
const settle = () => {
  drawn = { columns: 0, rows: 0, pace: 0 }
  if (strip === 'simple') {
    valley = undefined
    return
  }
  valley = new Valley({ colour, clear: window === NIGHT[colour], shades: mintty, plain: mintty, bulbs, left })
  valley.front = front
  if (inTurn) valley.turnStart()
  for (const _ of helpers) valley.helperOut()
  if (asking.size > 0) valley.wait(true)
  if (packing) valley.pack(true)
}
/** Changes his colour, if the theme asks for another. */
const dress = (wanted: Colour) => {
  if (wanted === colour) return false
  colour = wanted
  simple.dress(LOOKS[colour])
  settle()
  return true
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'clawd',
      description:
        'Hide Clawd or bring him back, pick his strip (/clawd simple, /clawd valley), or send him down the mountain (/clawd run)',
      argumentHint: 'simple | valley | run',
      immediate: true,
    })
    // the installer's block says which colour it gave the window, so the valley can let it show through
    window = (await $.env.get('CLAWD_NIGHT')) ?? ''
    mintty = (await $.env.get('TERM_PROGRAM')) === 'mintty'
    const stored = await $.store.get('isOn')
    simple.best = Number((await $.store.get('best')) ?? 0) || 0
    bulbs = Number((await $.store.get('bulbs')) ?? 0) || 0
    // a pick made with /clawd holds until the installer is told something new
    const kept = (await $.store.get('strip')) as { name?: unknown; since?: unknown } | undefined
    strip = kept?.since === pick.since && (kept.name === 'valley' || kept.name === 'simple') ? kept.name : pick.strip
    colour = colourOf(await $.settings.read({ key: 'theme' }))
    simple.dress(LOOKS[colour])
    settle()

    /** One tick of whichever is on; true when there is something new to show. */
    const step = async (valley: Valley | undefined) => {
      if (valley === undefined) {
        const moved = simple.advance()
        return front ? moved : simple.advance() || moved // half as many draws there, at the same pace
      }
      const now = await $.clock.now()
      const passed = Math.min(300, now - last)
      last = now
      if (now - looked >= DRAFT_MS && valley.minding()) {
        looked = now
        if ((await $.prompt.read()).text !== '') valley.typed() // the big run never plays over your typing
      }
      if (packing && now - looked >= DRAFT_MS) {
        // a helper still out keeps the session busy, so nothing else says it is over
        looked = now
        if (!(await $.session.usage()).context.tokens) packed(true)
      }
      const moved = valley === current() && valley.step(passed / 1000)
      if (bulbs === 9 && valley.bulbs === 0) {
        bulbs = 0
        await $.store.set('bulbs', 0) // only now has the big run been had
      }
      return moved
    }
    const tick = async () => {
      if (site === undefined) {
        stop()
        return
      } // nothing on screen: the next draw starts it again
      if (busy) return
      busy = true
      try {
        const valley = current() // the one on when this began: /clawd may put up another while it waits
        const moved = await step(valley)
        if (valley !== current() || site === undefined) return
        start?.()
        // a new height is a new band, and the sheet keeps the picture's pace; while something covers him there is no sheet
        if ((valley !== undefined && valley.rows !== drawn.rows) || (unseen === 0 && pace !== drawn.pace)) {
          await update($, frame, n => n + 1)
          return
        }
        if (!moved) return
        const { deny } = await $.ui.blit({
          requestId: site,
          key: 'strip',
          cells: encode((valley ?? simple).draw()),
          columns: drawn.columns,
          rows: drawn.rows,
        })
        unseen = deny === undefined ? 0 : unseen + 1
      } finally {
        busy = false
      }
    }
    start = () => {
      const want = unseen > 20 ? HIDDEN_MS : (valley?.delay() ?? (front ? TICK_MS : TICK_MS * 2))
      if (timer !== undefined && pace === want) return
      stop()
      pace = want
      timer = $.clock.every(want, () => {
        void tick()
      })
    }
    await update($, isOn, () => stored !== false)
    return next(e)
  })

  on('command.run', { command: 'clawd' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    if (word === 'orange' || word === 'blue') {
      return {
        text:
          word === colour ? `Clawd is ${word} already.` : `Clawd takes his colour from your theme. Run /theme and pick ${THEMES[word]}.`,
      }
    }
    if (word === 'simple' || word === 'valley') {
      bulbs = Number((await $.store.get('bulbs')) ?? 0) || 0
      if (word !== strip) {
        strip = word
        settle()
      }
      await $.store.set('strip', { name: word, since: pick.since })
      await $.store.set('isOn', true)
      await update($, isOn, () => true)
      await update($, frame, n => n + 1)
      return {
        text:
          word === 'valley'
            ? 'The valley is up. Run /clawd simple for the simple strip.'
            : 'The simple strip is up. Run /clawd valley for the valley.',
      }
    }
    if (word === 'run') {
      if (valley === undefined) return { text: 'The snowboard run is in the valley. Run /clawd valley first.' }
      if (!(await read($, isOn))) return { text: 'Clawd is hidden. Run /clawd to bring him back first.' }
      const answer = valley.runNow()
      if (answer === 'busy') return { text: 'He is working. Run it again when Claude is done.' }
      // the band gets half the window, so each row it is short of takes two
      if (answer === 'short')
        return {
          text: `The snowboard run needs a taller window. Make this one ${(RUN_NEEDS - valley.maxRows) * 2} lines taller and try again.`,
        }
      return { text: 'Off he goes.' }
    }
    if (word !== '')
      return {
        text: 'Run /clawd simple or /clawd valley to pick a strip, /clawd run for the snowboard run, or /clawd alone to hide Clawd or bring him back.',
      }
    const isUp = !(await read($, isOn))
    await update($, isOn, () => isUp)
    await $.store.set('isOn', isUp)
    if (isUp) {
      simple.wake()
      valley?.wake()
    } else stop()
    return { text: isUp ? 'Clawd is back above the prompt.' : 'Clawd is hidden. Run /clawd to bring Clawd back.' }
  })

  // The theme window has closed: his colour goes with the theme picked there. The pick is saved a moment later, so read at
  // once it is still the old one (measured 2026-12-23).
  on('command.run', { command: 'theme' }, async ($, e, next) => {
    const answer = await next(e)
    let looks = 0
    const wait = $.clock.every(250, () => {
      looks += 1
      if (looks >= 12) wait.cancel()
      void (async () => {
        if (!dress(colourOf(await $.settings.read({ key: 'theme' })))) return
        wait.cancel()
        await update($, frame, n => n + 1)
      })()
    })
    return answer
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && dress(colourOf(await $.settings.read({ key: 'theme' })))) await update($, frame, n => n + 1) // picked in another window
    if (e.agentId === undefined) {
      inTurn = true
      open.clear()
      asking.clear()
      if (packing) packed(false)
      simple.turnStart()
      valley?.turnStart()
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      inTurn = false
      open.clear()
      simple.turnEnd()
    }
    if (e.agentId === undefined && strip === 'simple') void $.store.set('best', simple.best)
    if (e.agentId === undefined && valley !== undefined) {
      const before = (valley.bulbs = Math.min(9, Math.max(0, Number((await $.store.get('bulbs')) ?? 0) || 0))) // another window may have lit some
      bulbs = valley.turnEnd({ ok: e.reason === 'answer', asks: e.reason === 'answer' && endsOnQuestion(e.answer) })
      if (bulbs !== before) await $.store.set('bulbs', bulbs)
    }
    if (e.agentId !== undefined && helpers.delete(e.agentId)) valley?.helperBack() // a workflow's agents and teammates send no report
    return next(e)
  })

  on('tool.check', ($, e, next) => {
    if (e.agentId === undefined && e.tool_use_id !== undefined && !open.has(e.tool_use_id)) {
      open.add(e.tool_use_id)
      if (ASKS.has(e.tool)) {
        asking.add(e.tool_use_id)
        valley?.wait(true)
      } else valley?.toolStart(e.tool)
    }
    return next(e)
  })

  // A tool's result joins the conversation: all he takes from it is whose it is and whether it failed. The classic
  // after-events never reach a mod in a real session, and trying leaves Claude a note about a skipped hook (2026-12-22).
  on('session.append', { door: 'tool-result' }, ($, e, next) => {
    if (e.agentId === undefined)
      for (const block of e.message.content) {
        const id = block.type === 'tool_result' ? String(block.tool_use_id) : ''
        if (!open.delete(id)) continue
        if (asking.delete(id)) valley?.wait(false)
        else if (block.is_error === true) valley?.toolFailed()
        else valley?.toolEnd()
      }
    return next(e)
  })

  on('session.state', async ($, e, next) => {
    // a menu you opened yourself is not Claude waiting on you
    valley?.wait(e.status === 'waiting' && e.waitingFor !== 'dialog open')
    if (e.status === 'idle') {
      helpers.clear() // a stopped helper sends no report
      valley?.helpersGone()
      if (packing) packed(!(await $.session.usage()).context.tokens)
    }
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.agentId !== undefined && !helpers.has(started.agentId)) {
      helpers.add(started.agentId)
      valley?.helperOut()
    }
    return started
  })

  on('agent.report', ($, e, next) => {
    if (helpers.delete(e.agentId)) valley?.helperBack()
    return next(e)
  })

  // Packing the chat down: the line that says what Claude is doing names it. `session.compact` and the summary joining the
  // conversation would say so too, but Claude Code's own safety mod sends both past everybody else (2026-12-23).
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (helpers.has(e.requestId)) return next(e) // a helper's own line
    const now = /^\s*compacting\b/i.test(e.props.message ?? '')
    if (now && !packing) {
      packing = true
      valley?.pack(true)
    } else if (!now && packing) packed(!(await $.session.usage()).context.tokens)
    return next(e)
  })

  on('session.measure', ($, e, next) => {
    left = leftOf(e.rateLimits)
    valley?.usage(left)
    return next(e)
  })

  // From the sheet over the band: a click, and he jumps if it landed on him, or whether this window is the one you are in.
  on('ui.message', ($, e, next) => {
    if (!e.module.endsWith('touch.tsx')) return next(e)
    const at = e.data as { x?: unknown; y?: unknown; front?: unknown }
    if (typeof at?.front === 'boolean') {
      front = at.front
      if (valley !== undefined) valley.front = front
    }
    const him = valley ?? simple
    if (typeof at?.x === 'number' && typeof at.y === 'number' && him.hits(at.x, at.y)) him.press()
    return {}
  })

  on('ui.fault', ($, e, next) => {
    if (e.module.endsWith('touch.tsx')) {
      hasTouch = false
      $.ui.log(`Clawd is drawn without his click: ${e.reason}`, { to: 'debug' })
    }
    return next(e)
  })

  // While Claude's question box is open there is no band above the prompt, so he waves from above the box instead. Before
  // 0.6.0 the valley's "needs you" scene played to nobody: the band it was drawn in is gone exactly then (2026-12-23).
  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const box = await next(e)
    const isUp = await read($, isOn)
    await read($, frame)
    const { columns: wide = 0, rows: tall = 0 } = e.viewport ?? {}
    if (e.surface !== 'terminal' || !isUp || valley === undefined || wide < LEAST_COLUMNS || tall < ROWS + boxRows(e.props.questions, wide))
      return box
    const { Box, Raster } = $.ui.resolve(e)
    const columns = Math.min(wide, MOST_COLUMNS)
    valley.maxRows = ROWS // the box allows 12 rows above it: never the big run
    if (columns !== valley.columns) valley.resize(columns)
    if (site !== e.requestId) {
      site = e.requestId
      last = await $.clock.now()
      valley.wait(true)
      valley.arrive() // at once: you are being asked now
    }
    met = true
    unseen = 0
    start?.()
    drawn = { columns, rows: valley.rows, pace }
    return (
      <Box flexDirection="column">
        <Raster key="strip" columns={columns} rows={drawn.rows} cells={encode(valley.draw())} />
        {box}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e) // a phone on the same session draws its own
    const isUp = await read($, isOn)
    await read($, frame) // bumped by a change of strip, colour, size or pace
    const { hasSurvey, isCollapsed, isWorking, maxRows, bodyColumns } = e.props
    const [rowsNeeded, columnsNeeded] = strip === 'simple' ? [SIMPLE_ROWS, simple.look.width + 12] : [ROWS, LEAST_COLUMNS]
    if (!isUp || hasSurvey || maxRows < rowsNeeded || bodyColumns < columnsNeeded) {
      site = undefined
      return next(e)
    }
    const columns = Math.min(bodyColumns, MOST_COLUMNS)
    const { Box, Client, Raster } = $.ui.resolve(e)

    if (valley === undefined) {
      simple.work(isWorking)
      if (columns !== simple.width) simple.resize(columns)
    } else {
      if (site === undefined) {
        last = await $.clock.now()
        if (drawn.columns > 0) valley.arrive()
      }
      valley.maxRows = maxRows
      if (columns !== valley.columns) valley.resize(columns)
      // loaded in the middle of a turn: pick up the work already under way. Only then: running /clawd counts as working too
      if (isWorking && !valley.working && !packing && !met) valley.turnStart()
    }
    site = isCollapsed ? undefined : e.requestId
    met = true
    unseen = 0
    if (!isCollapsed) start?.() // a timer that stopped for want of a band starts again
    drawn = { columns, rows: valley?.rows ?? SIMPLE_ROWS, pace }

    const { rows } = drawn
    return (
      <Box width={columns} height={rows}>
        <Raster key="strip" columns={columns} rows={rows} cells={encode((valley ?? simple).draw())} />
        {/* over the picture, or no click reaches it; the big run is not for clicking, and has more to paint */}
        {hasTouch && rows <= ROWS && (
          <Box position="absolute" top={0} left={0}>
            <Client key="touch" module="./touch.tsx" props={{ columns, rows, pace }} width={columns} height={rows} />
          </Box>
        )}
      </Box>
    )
  })
}
