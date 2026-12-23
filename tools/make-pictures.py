"""Draws the README's pictures from the mod's own frames.

    python tools/make-pictures.py                    every picture
    python tools/make-pictures.py simple             only the simple strip's
    python tools/make-pictures.py valley [state...]  only the valley's, or only those states

Every picture comes in orange and in blue. The simple strip's, docs/simple/<colour>/*.gif, are recorded under
`claude plugin test` in a temporary copy of the mod and drawn cell by cell the way a terminal draws them: block
glyphs as exact quarters, the ground line as the top eighth of a cell, anything else in a font. The valley's,
docs/valley/<colour>/*.gif, come from tools/valley/record.mjs, which plays the mod's own player (needs Node). All
are twice their shown size, so they stay sharp on high-density screens. The valley's come out the same on every
run; the simple strip's snow and trees differ. Needs Pillow.
"""
import json, os, shutil, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLUMNS, ROWS, TICK_MS = 72, 6, 90
CW, CH = 12, 24  # one cell; the README shows two pictures to a row, so this is twice the size on the page
DEFAULT = 0x01000000
GLYPH = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█"
FONTS = {  # first one found; text for ASCII, symbols for the snowflakes and heart
    "text": ["C:/Windows/Fonts/consola.ttf", "/System/Library/Fonts/Menlo.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"],
    "symbols": ["C:/Windows/Fonts/seguisym.ttf", "/System/Library/Fonts/Apple Symbols.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"],
}
LOOKS = {
    "orange": {"window": 0x211812, "sprite": 0xD97757},
    "blue": {"window": 0x0F1724, "sprite": 0x7CC4FF},
}

# Each state is the strip itself, played again until a take shows what its caption says.
RECORDER = """import { test } from 'claude-code/testing'
import { PEAKS } from '../hooks/simple/peaks'
import { Simple } from '../hooks/simple/simple'
import { TREES } from '../hooks/simple/trees'

const COLUMNS = %(columns)d
type Shot = { cells: number[]; rows: { top: number; left: number; text: string }[]; x: number; lift: number }
const span = (shots: Shot[]) => Math.max(...shots.map(s => s.x)) - Math.min(...shots.map(s => s.x))
const highest = (shots: Shot[]) => Math.max(...shots.map(s => s.lift))

test('record', { timeoutMs: 120_000 }, async () => {
  const all: Record<string, Record<string, Shot[]>> = {}
  for (const [colour, look] of Object.entries({ orange: TREES, blue: PEAKS })) {
    const states: Record<string, { play: (s: Simple, film: (ticks: number) => void) => void; shows: (shots: Shot[]) => boolean }> = {
      // the run-up, then a jump over the tallest thing in his way
      running: { play: (s, film) => { s.work(true); s.turnStart(); for (let i = 0; i < 330; i += 1) s.advance(); film(150) }, shows: shots => highest(shots.slice(50, 110)) === Math.max(...look.hop) && s_tall(shots.slice(50, 110)) },
      waiting: { play: (s, film) => { film(110) }, shows: shots => span(shots) >= 16 && span(shots) <= 40 && highest(shots) === 0 && shots.at(-1)?.x === shots.at(-20)?.x },
      done: { play: (s, film) => { s.work(true); s.turnStart(); for (let i = 0; i < 60; i += 1) s.advance(); film(14); s.work(false); s.turnEnd(); film(20) }, shows: shots => highest(shots.slice(0, 14)) === 0 && highest(shots) === 1 && span(shots) === 0 },
      napping: { play: (s, film) => { for (let i = 0; i < 1995; i += 1) s.advance(); film(80) }, shows: shots => span(shots) === 0 && (shots[0]?.x ?? 0) > 12 && (shots[0]?.x ?? 0) < 45 },
      clicked: { play: (s, film) => { for (let i = 0; i < 30; i += 1) s.advance(); film(6); s.press(); film(18) }, shows: shots => span(shots) === 0 && highest(shots.slice(0, 5)) === 0 },
    }
    const s_tall = (shots: Shot[]) => shots.some(s => (s.rows[0]?.top ?? 9) === 0)
    all[colour] = {}
    for (const [name, state] of Object.entries(states)) {
      for (let takes = 1; ; takes += 1) {
        if (takes > 600) throw new Error(`no take shows ${name}`)
        const strip = new Simple(look), shots: Shot[] = []
        strip.resize(COLUMNS)
        const take = () => shots.push({ cells: [...strip.scene()], rows: strip.clawd().map((p, r) => ({ top: look.top + r - strip.lift(), left: strip.x + p.left, text: p.text })), x: strip.x, lift: strip.lift() })
        state.play(strip, ticks => { for (let i = 0; i < ticks; i += 1) { strip.advance(); take() } })
        if (!state.shows(shots)) continue
        all[colour][name] = shots
        break
      }
    }
  }
  console.log('FRAMES' + JSON.stringify(all))
})
"""


def font(kind, size):
    for path in FONTS[kind]:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    sys.exit("make-pictures: no %s font found; add one to FONTS" % kind)


TEXT, SYMBOLS = font("text", 20), font("symbols", 18)


def record():
    tmp = tempfile.mkdtemp(prefix="clawd-pictures-")
    try:
        copy = os.path.join(tmp, "clawd")
        shutil.copytree(os.path.join(ROOT, "clawd-kit", "clawd"), copy, ignore=shutil.ignore_patterns("tests"))
        os.makedirs(os.path.join(copy, "tests"))
        with open(os.path.join(copy, "tests", "record.test.tsx"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(RECORDER % {"columns": COLUMNS})
        out = subprocess.run([shutil.which("claude") or "claude", "plugin", "test", copy], capture_output=True, encoding="utf-8", errors="replace")
        text = out.stdout + out.stderr
        if "FRAMES" not in text:
            sys.exit("make-pictures: no frames recorded:\n%s" % text[-2000:])
        return json.loads(text[text.index("FRAMES") + 6:].split("\n")[0])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def rgb(word, fallback):
    return fallback if word == DEFAULT else ((word >> 16) & 255, (word >> 8) & 255, word & 255)


def cell(d, cx, cy, ch, fg, bg):
    x0, y0 = cx * CW, cy * CH
    d.rectangle([x0, y0, x0 + CW - 1, y0 + CH - 1], fill=bg)
    if ch in GLYPH and ch != " ":
        m, hw, hh = GLYPH.index(ch), CW // 2, CH // 2
        for bit, (qx, qy) in zip((1, 2, 4, 8), ((0, 0), (1, 0), (0, 1), (1, 1))):
            if m & bit:
                d.rectangle([x0 + qx * hw, y0 + qy * hh, x0 + qx * hw + hw - 1, y0 + qy * hh + hh - 1], fill=fg)
    elif ch == "▔":
        d.rectangle([x0, y0, x0 + CW - 1, y0 + CH // 8 - 1], fill=fg)
    elif ch.strip():
        d.text((x0 + CW / 2, y0 + CH / 2), ch, fill=fg, font=TEXT if ord(ch) < 128 else SYMBOLS, anchor="mm")


def draw(frame, colour):
    window, sprite = rgb(LOOKS[colour]["window"], None), rgb(LOOKS[colour]["sprite"], None)
    img = Image.new("RGB", (COLUMNS * CW, ROWS * CH), window)
    d = ImageDraw.Draw(img)
    words = frame["cells"]
    for cy in range(ROWS):
        for cx in range(COLUMNS):
            i = (cy * COLUMNS + cx) * 3
            cell(d, cx, cy, chr(words[i]), rgb(words[i + 1], (0xEE, 0xEE, 0xEE)), rgb(words[i + 2], window))
    for row in frame["rows"]:
        for i, ch in enumerate(row["text"]):
            if 0 <= row["top"] < ROWS:
                cell(d, row["left"] + i, row["top"], ch, sprite, window)
    return img


def simple():
    for colour, states in record().items():
        folder = os.path.join(ROOT, "docs", "simple", colour)
        os.makedirs(folder, exist_ok=True)
        for state, frames in states.items():
            imgs = [draw(f, colour) for f in frames]
            path = os.path.join(folder, state + ".gif")
            imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=TICK_MS, loop=0)
            print("wrote docs/simple/%s/%s.gif: %d frames, %d bytes" % (colour, state, len(imgs), os.path.getsize(path)))


def valley(states):
    script = os.path.join(ROOT, "tools", "valley", "record.mjs")
    known = subprocess.run(["node", script, "--list"], capture_output=True, encoding="utf-8", check=True).stdout.split()
    for colour, state in ((c, s) for c in LOOKS for s in states or known):
        folder = os.path.join(ROOT, "docs", "valley", colour)
        os.makedirs(folder, exist_ok=True)
        out = subprocess.run(["node", script, state, colour], capture_output=True, check=True).stdout
        head, pixels = out.split(b"\n", 1)
        head = json.loads(head)
        w, h = head["width"], head["height"]
        colours = [v for c in head["palette"] for v in ((c >> 16) & 255, (c >> 8) & 255, c & 255)]
        imgs = []
        for i, letters in enumerate(head["letters"]):
            img = Image.frombytes("P", (w, h), pixels[i * w * h:(i + 1) * w * h])
            img.putpalette(colours)
            d = ImageDraw.Draw(img)
            d.fontmode = "1"  # whole pixels: a palette has no room for soft edges
            for x, y, ch, ink in letters:
                d.text((x, y), ch, fill=ink, font=TEXT if ord(ch) < 128 else SYMBOLS, anchor="mm")
            imgs.append(img)
        path = os.path.join(folder, state + ".gif")
        imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=head["ms"], loop=0, disposal=1)
        print("wrote docs/valley/%s/%s.gif: %d frames, %d colours, %d bytes" % (colour, state, len(imgs), head["colours"], os.path.getsize(path)))


def main():
    what = sys.argv[1:2]
    if what != ["valley"]:
        simple()
    if what != ["simple"]:
        valley(sys.argv[2:])


if __name__ == "__main__":
    main()
