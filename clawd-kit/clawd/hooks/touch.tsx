import type { ClientModule } from 'claude-code'

// A see-through sheet over the band that says where a left click landed; the strip knows whether that was him.
// It has to lie on top to get the click, and the picture is not repainted under a sheet that stays as it is, so it draws
// itself anew at the picture's own pace. That happens here in the terminal, without a word to the mod (GOTCHAS 19).
// Not a Button: a Button's colours flip under the pointer and leave holes in block art (GOTCHAS 1).

type Sheet = { columns: number; rows: number; pace: number }
type State = { front: boolean; pace: number; n: number; stop: () => void }

const Touch: ClientModule<Sheet, State> = ({ columns, rows, pace }, surface) => {
  const front = surface.isWindowFocused
  const was = surface.state
  if (was?.front !== front) surface.post({ front }) // when the sheet appears, and whenever the window is entered or left
  if (was?.front !== front || was.pace !== pace) {
    was?.stop()
    let n = was?.n ?? 0
    const stop = surface.every(pace, () => {
      n += 1
      surface.setState({ front, pace, n, stop })
    })
    surface.setState({ front, pace, n, stop })
  }
  surface.onPointer(e => {
    // a click can be what brought you back, and only the last message of a frame arrives
    if (e.type === 'down' && (e.button ?? 'left') === 'left') surface.post({ x: e.x, y: e.y, front })
  })
  const { Box } = surface.elements
  return <Box key={`${was?.n ?? 0}`} width={columns} height={rows} />
}

export default Touch
