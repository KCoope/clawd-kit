import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'
import { NIGHTS } from '../hooks/valley/palette.js'
import { PEAKS } from '../hooks/simple/peaks'
import { Simple } from '../hooks/simple/simple'
import { TREES } from '../hooks/simple/trees'

// Two strips and two colours: /clawd picks the strip, the theme picks the colour. Before 0.6.0 each look was a mod of
// its own, and swapping meant running the installer.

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
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const
type $T = Parameters<TestBody>[0]

async function begin(
  $: $T,
  on: On,
  { theme = 'custom:clawd', stored = {} as Record<string, unknown>, night = undefined as string | undefined } = {},
) {
  const box = { theme, kept: new Map(Object.entries(stored)), last: '' }
  const clock = mock.clock(on)
  on('store.get', (_, e) => ({ value: box.kept.get(e.key) }))
  on('store.set', (_, e) => {
    box.kept.set(e.key, e.value)
    return { value: { isSet: true, version: 1 } }
  })
  on('command.register', () => ({ value: { command: 'clawd' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', (_, e) => ({ value: e.name === 'CLAWD_NIGHT' ? night : undefined }))
  on('settings.read', () => ({ value: { theme: box.theme } }))
  on('command.run', { command: 'theme' }, () => ({ text: '' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }))
  on('ui.blit', (_, e) => {
    if ('cells' in e) box.last = e.cells
    return { value: {} }
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  // /theme answers first and saves the pick a moment later
  const pickTheme = async (name: string) => {
    await run($, 'theme')
    await clock.advance(100)
    box.theme = name
    await clock.advance(400)
  }
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return { clock, box, pickTheme }
}
type Ui = { find: (query: { type?: string; key?: string }) => Promise<{ props: Record<string, unknown> } | undefined> }
/** Which strip is up, and in which colour: read off what is drawn, never off the mod's own state. */
async function look(ui: Ui) {
  const raster = await ui.find({ key: 'strip' })
  if (raster === undefined) return 'none'
  const words = new Uint32Array(Uint8Array.from(atob(String(raster.props.cells)), c => c.charCodeAt(0)).buffer)
  const cells = (...coat: number[]) => words.filter((v, i) => i % 3 > 0 && coat.includes(v)).length
  if (raster.props.rows === 6) return `simple ${cells(PEAKS.ink) > 0 ? 'blue' : cells(TREES.ink) > 0 ? 'orange' : '?'}`
  return `valley ${cells(0xcc7755, 0xdd7755) > cells(0x66aaff, 0x66bbff, 0x66aaee) ? 'orange' : 'blue'}`
}
const run = ($: $T, command: string, args = '') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
const clawd = async ($: $T, args = '') => String((await run($, 'clawd', args)).text)

test('/clawd valley and /clawd simple swap the strip at once, and a hidden Clawd comes back with it', async ($, on) => {
  const { clock } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  expect(await look(ui)).toBe('simple orange')
  expect(await clawd($, 'valley')).toBe('The valley is up. Run /clawd simple for the simple strip.')
  await clock.advance(500)
  expect(await look(ui)).toBe('valley orange')
  expect(await clawd($, ' Simple ')).toBe('The simple strip is up. Run /clawd valley for the valley.')
  await clock.advance(500)
  expect(await look(ui)).toBe('simple orange')
  await clawd($)
  expect(await look(ui)).toBe('none')
  await clawd($, 'valley')
  expect(await look(ui)).toBe('valley orange')
  await ui.unmount()
})

test('the valley put up in a quiet session starts by the fire, and in the middle of a turn at work', async ($, on) => {
  const { clock, box } = await begin($, on)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } }) // running /clawd counts as working for a moment
  const at = async (word: string) => {
    await clawd($, word)
    await clock.advance(4000)
    return box.last
  }
  const quiet = await at('valley')
  await clawd($, 'simple')
  await $.turn.start({ turnId: 't1', text: 'hi' })
  const busy = await at('valley')
  const fire = (cells: string) => {
    const b = Uint8Array.from(atob(cells), c => c.charCodeAt(0))
    return new Uint32Array(b.buffer).filter(v => v === 0xffcc55 || v === 0xffaa33 || v === 0xff7722 || v === 0xff9933).length
  }
  expect(fire(quiet)).toBeGreaterThan(fire(busy))
  expect(fire(busy)).toBe(0)
  await ui.unmount()
})

test('the strip is remembered for the next session, until the installer is told something new', async ($, on) => {
  const { box } = await begin($, on, { stored: { strip: { name: 'valley', since: 0 } } })
  const ui = await $.ui.mount(BAND)
  expect(await look(ui)).toBe('valley orange')
  await clawd($, 'simple')
  expect(box.kept.get('strip')).toEqual({ name: 'simple', since: 0 })
  await ui.unmount()
})

test('a pick made before the installer was last told something no longer counts', async ($, on) => {
  await begin($, on, { stored: { strip: { name: 'valley', since: 1 } } })
  const ui = await $.ui.mount(BAND)
  expect(await look(ui)).toBe('simple orange')
  await ui.unmount()
})

test('a wrong word changes nothing and says what there is', async ($, on) => {
  const { box } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  expect(await clawd($, 'vally')).toBe(
    'Run /clawd simple or /clawd valley to pick a strip, /clawd run for the snowboard run, or /clawd alone to hide Clawd or bring him back.',
  )
  expect(await look(ui)).toBe('simple orange')
  expect(box.kept.has('strip')).toBe(false)
  await ui.unmount()
})

test('the theme makes him blue or orange, in either strip, as soon as /theme closes', async ($, on) => {
  const { clock, pickTheme } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await pickTheme('custom:clawd-blue')
  expect(await look(ui)).toBe('simple blue')
  await clawd($, 'valley')
  await clock.advance(500)
  expect(await look(ui)).toBe('valley blue')
  await pickTheme('custom:clawd')
  expect(await look(ui)).toBe('valley orange')
  await pickTheme('dark') // none of his: the installer's pick
  expect(await look(ui)).toBe('valley orange')
  await ui.unmount()
})

test('the themes that come with the one-line install count too', async ($, on) => {
  const { pickTheme } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  await pickTheme('custom:clawd:clawd-blue')
  expect(await look(ui)).toBe('simple blue')
  await pickTheme('custom:clawd:clawd')
  expect(await look(ui)).toBe('simple orange')
  await pickTheme('custom:clawd-blueish') // someone's own
  expect(await look(ui)).toBe('simple orange')
  await ui.unmount()
})

test('a theme picked in another window reaches him at the next turn', async ($, on) => {
  const { box } = await begin($, on)
  const ui = await $.ui.mount(BAND)
  box.theme = 'custom:clawd-blue'
  await $.turn.start({ turnId: 't1', text: 'hi' })
  expect(await look(ui)).toBe('simple blue')
  await ui.unmount()
})

test('/clawd blue names the theme to pick', async ($, on) => {
  await begin($, on)
  expect(await clawd($, 'blue')).toBe('Clawd takes his colour from your theme. Run /theme and pick Clawd Blue.')
  expect(await clawd($, 'orange')).toBe('Clawd is orange already.')
})

test('the valley shows the window through only where the window is its own night', async ($, on) => {
  const { pickTheme } = await begin($, on, {
    night: '#0f1724',
    theme: 'custom:clawd-blue',
    stored: { strip: { name: 'valley', since: 0 } },
  })
  const ui = await $.ui.mount(BAND)
  const see = async () => {
    // is any cell the terminal's own colour
    const raw = atob(String((await ui.find({ key: 'strip' }))?.props.cells)),
      b = Uint8Array.from(raw, c => c.charCodeAt(0))
    return new Uint32Array(b.buffer).some((v, i) => i % 3 === 2 && v === 0x01000000)
  }
  expect(NIGHTS.blue).toBe(0x0f1724)
  expect(await see()).toBe(true)
  await pickTheme('custom:clawd') // an orange valley in a window still navy
  expect(await see()).toBe(false)
  await ui.unmount()
})

test('dozing off as he lands leaves nothing frozen: pressed, he is up at once', async () => {
  for (let i = 0; i < 40; i += 1) {
    // the tick he lands in is one of these
    const strip = new Simple(PEAKS)
    strip.resize(80)
    for (let t = 0; t < 1990 + i; t += 1) strip.advance()
    strip.press()
    Object.assign(strip, { quiet: 5000 }) // three quiet minutes gone, in mid-hop
    for (let t = 0; t < 30; t += 1) strip.advance()
    strip.press()
    strip.advance()
    expect(strip.clawd()[0]?.text).not.toBe(PEAKS.sprite('crouch', 'open')[0]?.text)
  }
})
