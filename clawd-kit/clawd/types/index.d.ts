/** Bumped when the band has to be laid out again: another strip, colour, size or pace. */
export type Frame = number

declare module 'claude-code' {
  interface PluginState {
    clawd: { isOn: boolean; frame: Frame }
  }
}
