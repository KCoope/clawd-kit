import type { ClientModule } from 'claude-code'

// A see-through sheet under the band that says where a left click landed; the valley knows whether that was him.
// Not a Button: a Button's colours flip under the pointer and leave holes in block art (GOTCHAS 1).

type Size = { columns: number; rows: number }

const Touch: ClientModule<Size, { front: boolean }> = (size, surface) => {
  const front = surface.isWindowFocused
  if (surface.state?.front !== front) { // when the sheet appears, and whenever the window is entered or left
    surface.setState({ front })
    surface.post({ front })
  }
  surface.onPointer(e => {
    if (e.type === 'down' && (e.button ?? 'left') === 'left') surface.post({ x: e.x, y: e.y, front }) // a click can be what brought you back, and only the last message of a frame arrives
  })
  const { Box } = surface.elements
  return <Box width={size.columns} height={size.rows} />
}

export default Touch
