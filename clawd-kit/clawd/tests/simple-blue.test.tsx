import { expect, test } from 'claude-code/testing'
import { PEAKS } from '../hooks/simple/peaks'
import { Simple } from '../hooks/simple/simple'
import { TICK_MS, bandOf, begin, touches } from './screen'

// His head row's top, standing: one row above his legs, which stand on row 4.
const STANDING = 3
const HOP_TICKS = 12
// The test kit fails any test past 5 s; the nap, mountain and turn-around tests run thousands of
// ticks and can pass 5 s on a busy machine (GOTCHAS 15), so they get 30 s.
const LONG = { timeoutMs: 30_000 }
const WIDTH = 7
const MOUNTAIN = new Set(['▟', '▙', '█'].map(g => g.codePointAt(0)))
// His rows as the pixel converter draws them (7 wide, 2 rows).
const HEAD = { open: '▄█▜█▛█▄', right: '▄█▛██▜▄', left: '▄▛██▜█▄', shut: '▄█████▄', crouch: '▄▄▄▄▄' }
const LEGS = { stand: '▜▜▀▛▛', step: '▛▛▀▜▜', curled: '▀█████▀' }

const BAND = bandOf(80)
const WORKING = { ...BAND, props: { ...BAND.props, isWorking: true } }
type Begin = Parameters<typeof begin>
const start = ($: Begin[0], on: Begin[1], engineDraws = false) => begin($, on, { theme: 'custom:clawd-blue', look: PEAKS, engineDraws })

test('he stands whole in the snow: two rows, part of the picture, no Button', async ($, on) => {
  const { screen, mount } = await start($, on)

  const ui = await mount(BAND)
  const scene = await ui.find({ key: 'strip' })
  expect(scene?.type).toBe('Raster')
  expect(scene?.props.columns).toBe(80)
  expect(scene?.props.rows).toBe(6)
  // The terminal flips a Button's colours under the pointer, which leaves holes in block art.
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  for (const [i, text] of [HEAD.open, LEGS.stand].entries()) {
    expect(screen.text(i)).toBe(text)
  }
  expect(screen.left(0) + WIDTH - 1).toBe(screen.left(1) + 5) // legs sit inside his width
  await ui.unmount()
})

test('his eyes are black in every pose, wherever he looks, and the window never shows through them', async ($, on) => {
  const { screen, mount } = await start($, on)
  const ui = await mount(BAND)
  expect(screen.eyes()).toBe(2)
  await ui.unmount()
  for (const pose of ['stand', 'step', 'tuck', 'apex', 'crouch'] as const)
    for (const look of ['open', 'left', 'right', 'shut'] as const) {
      const eyes = PEAKS.sprite(pose, look).flatMap(({ text, eyes: at }) => at.map(i => [...text][i] ?? ''))
      expect(eyes).toHaveLength(look === 'shut' ? 0 : 2)
      expect(eyes.every(g => '▛▜▙▟'.includes(g))).toBe(true) // the rest of the cell is his coat, or black would stick out of him
    }
})

test('a click: he crouches, springs up three rows, and lands squashed', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  await ui.point('down')
  await ui.redraw()
  expect(screen.text(0)).toBe(HEAD.crouch) // ready to spring
  expect(screen.top(0)).toBe(STANDING)
  for (const top of [STANDING - 1, STANDING - 2, STANDING - 3]) {
    await clock.advance(TICK_MS)
    expect(screen.top(0)).toBe(top)
  }
  expect(screen.text(0)).not.toBe(HEAD.crouch) // stretched out in the air (open or blinking)
  await clock.advance(TICK_MS * (HOP_TICKS - 3))
  expect(screen.top(0)).toBe(STANDING)
  expect(screen.text(0)).toBe(HEAD.crouch) // squash on landing
  let upAgain = false // then he stands; a breathing crouch may fall on any one tick, so look at three
  for (let i = 0; i < 3; i += 1) {
    await clock.advance(TICK_MS)
    if (screen.text(0) !== HEAD.crouch) upAgain = true
  }
  expect(upAgain).toBe(true)
  await ui.unmount()
})

test('the pointer passing over him leaves him on the ground', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  await ui.point('enter')
  await ui.point('move')
  await ui.point('leave')
  await clock.advance(TICK_MS * 2)
  expect(screen.top(0)).toBe(STANDING)
  await ui.unmount()
})

test('only a left click makes him jump; a right click is left to the terminal', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  await ui.point('down', 'right')
  await clock.advance(TICK_MS)
  expect(screen.top(0)).toBe(STANDING)
  await ui.unmount()
})

test('idle, he breathes: a crouch for two ticks in every ten, never leaving the ground', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  let crouched = 0
  for (let i = 0; i < 20; i += 1) {
    await clock.advance(TICK_MS)
    expect(screen.top(0)).toBe(STANDING)
    if (screen.text(0) === HEAD.crouch) crouched += 1
  }
  expect(crouched).toBeGreaterThanOrEqual(3)
  expect(crouched).toBeLessThanOrEqual(5)
  await ui.unmount()
})

test('after three quiet minutes he curls up asleep with z, the snow still falling slowly; a press wakes him', LONG, async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  await clock.advance(200_000)
  expect(screen.text(0)).toBe(HEAD.crouch)
  expect(screen.text(1)).toBe(LEGS.curled) // eyes shut, curled up
  const held = screen.draws
  const where = screen.left(0)
  const before = screen.words.join()
  let sawZ = false
  for (let i = 0; i < 40; i += 1) {
    await clock.advance(TICK_MS)
    if (screen.has(['z', 'Z'])) sawZ = true
  }
  // a quarter of the pace: about one redraw in four ticks, never none
  expect(screen.draws - held).toBeGreaterThanOrEqual(8)
  expect(screen.draws - held).toBeLessThanOrEqual(12)
  expect(screen.words.join()).not.toBe(before)
  expect(screen.left(0)).toBe(where)
  expect(sawZ).toBe(true)

  await ui.point('down')
  await clock.advance(TICK_MS)
  expect(screen.top(0)).toBe(STANDING - 1)
  expect(screen.text(0)).not.toBe(HEAD.crouch) // awake and up, no longer curled
  expect(screen.has(['z', 'Z'])).toBe(false)
  await ui.unmount()
})

test('napping against the right edge his z shows on his left', LONG, async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  // the band shrinks no narrower than 19 columns, so bring its edge to a nap from column 12 on
  let napX = 0
  for (let nap = 0; nap < 4 && napX < 12; nap += 1) {
    if (nap > 0) await ui.point('down')
    await clock.advance(200_000)
    napX = screen.left(1)
  }
  expect(napX).toBeGreaterThanOrEqual(12)
  const narrow = napX + WIDTH
  await ui.redraw({ ...BAND.props, bodyColumns: narrow })
  expect(screen.text(1)).toBe(LEGS.curled)
  let sawZ = false
  for (let i = 0; i < 12; i += 1) {
    await clock.advance(TICK_MS)
    if (screen.has(['z', 'Z'])) sawZ = true
  }
  expect(sawZ).toBe(true)
  await ui.unmount()
})

test('a band drawn after the timer gave up starts the scene again', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  await clock.advance(TICK_MS * 3) // ticks with no band drawn yet: the timer stops
  const ui = await mount(BAND)
  const before = screen.draws
  await clock.advance(TICK_MS * 3)
  expect(screen.draws).toBeGreaterThan(before)
  await ui.unmount()
})

test('while Claude works he clears every mountain and never touches one', LONG, async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(WORKING)

  let highest = STANDING
  let framesWithMountains = 0
  for (let tick = 0; tick < 300; tick += 1) {
    await clock.advance(TICK_MS)
    if (screen.words.some((v, i) => i % 3 === 0 && MOUNTAIN.has(v))) framesWithMountains += 1
    highest = Math.min(highest, screen.top(0))
  }
  expect(framesWithMountains).toBeGreaterThan(30)
  expect(highest).toBe(STANDING - 3)
  const crossed = touches(new Simple(PEAKS), 600, glyph => MOUNTAIN.has(glyph))
  expect(crossed.frames).toBeGreaterThan(60)
  expect(crossed.found).toEqual([])
  await ui.unmount()
})

test('standing his legs stay apart; running they step and he looks ahead', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const still = await mount(BAND)
  expect(screen.text(1)).toBe(LEGS.stand)
  await still.unmount()

  const ui = await mount(WORKING)
  const legs = new Set<string>()
  const heads = new Set<string>()
  for (let i = 0; i < 8; i += 1) {
    await clock.advance(TICK_MS)
    if (screen.top(0) === STANDING) {
      legs.add(screen.text(1))
      heads.add(screen.text(0))
    }
  }
  expect([...legs].sort()).toEqual([LEGS.stand, LEGS.step].sort())
  expect([...heads]).toEqual([HEAD.right])
  await ui.unmount()
})

test('work starting with him off to the right: he walks back facing left, turns, then runs facing right', LONG, async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)
  const HOME = 4

  // Let him wander until he is well right of where he runs (well inside three quiet minutes).
  let ticks = 0
  while (screen.left(0) <= HOME + 8 && ticks < 1900) {
    await clock.advance(TICK_MS)
    ticks += 1
  }
  expect(screen.left(0)).toBeGreaterThan(HOME + 8)

  await ui.redraw(WORKING.props)
  const seen: string[] = [] // facing on each tick: L walking back, F mid-turn, R running
  for (let i = 0; i < 80 && !(seen.length > 2 && seen[seen.length - 1] === 'R' && seen[seen.length - 2] === 'R'); i += 1) {
    await clock.advance(TICK_MS)
    const head = screen.text(0)
    const left = screen.left(0)
    if (left > HOME + 1 && head === HEAD.right) throw new Error(`back-pedalling: facing right at column ${left} while walking left`)
    if (head === HEAD.left) seen.push('L')
    else if (head === HEAD.open) seen.push('F')
    else if (head === HEAD.right) seen.push('R')
  }
  const order = seen.filter((s, i) => s !== seen[i - 1]).join('')
  expect(order).toBe('LFR')
  await ui.unmount()
})

test('he notices work starting: a "!" over his head for a moment', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  expect(screen.has(['!'])).toBe(false)
  await ui.redraw(WORKING.props)
  expect(screen.has(['!'])).toBe(true)
  await clock.advance(TICK_MS * 10)
  expect(screen.has(['!'])).toBe(false)
  await ui.unmount()
})

test('when work ends he gives a happy little hop', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(WORKING)
  await clock.advance(TICK_MS * 3)

  await ui.redraw(BAND.props)
  await clock.advance(TICK_MS)
  expect(screen.top(0)).toBe(STANDING - 1)
  await clock.advance(TICK_MS * 3)
  expect(screen.top(0)).toBe(STANDING)
  await ui.unmount()
})

test('landing kicks up a puff of snow on both sides, gone a few ticks later', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)
  const left = screen.left(0) // his widest row
  // a puff is a '·' in the ground's colour; falling '·' flakes are other colours
  const puffs = () =>
    [left - 1, left + WIDTH].filter(cx => screen.word(cx, 4) === '·'.codePointAt(0) && screen.word(cx, 4, 1) === 0xd9e4f0).length

  await ui.point('down')
  await clock.advance(TICK_MS * HOP_TICKS)
  expect(puffs()).toBe(2)
  await clock.advance(TICK_MS * 4)
  expect(puffs()).toBe(0)
  await ui.unmount()
})

test('a press sends a heart floating up beside him, gone a moment later', async ($, on) => {
  const { clock, screen, mount } = await start($, on)
  const ui = await mount(BAND)

  expect(screen.has(['♥'])).toBe(false)
  await ui.point('down')
  await clock.advance(TICK_MS)
  expect(screen.has(['♥'])).toBe(true)
  await clock.advance(TICK_MS * 10)
  expect(screen.has(['♥'])).toBe(false)
  await ui.unmount()
})

test('/clawd hides the band and gives it back to the engine', async ($, on) => {
  const { mount } = await start($, on, true)

  // as typed at the prompt: this build's command input carries args, origin and presentation
  const typed = { command: 'clawd', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const
  const hidden = await $.command.run(typed)
  expect(hidden.text).toMatch(/hidden/)
  const ui = await mount(BAND)
  expect(await ui.find({ key: 'strip' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()

  const shown = await $.command.run(typed)
  expect(shown.text).toMatch(/back/)
})

test('a narrow band is left to the engine', async ($, on) => {
  const { mount } = await start($, on, true)

  const ui = await mount({ ...BAND, props: { ...BAND.props, bodyColumns: 12 } })
  expect(await ui.find({ key: 'strip' })).toBeUndefined()
  await ui.unmount()
})
