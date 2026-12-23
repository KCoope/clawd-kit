/** How many rows the strip takes. */
export const ROWS: number
/** Rows the big run needs. */
export const RUN_NEEDS: number
export const RUN_ROWS: number
export const LEAST_COLUMNS: number

type Clip = { id: string; place: string; rows: number; fps: number; n: number; loop: number }

type Reel = { clip: Clip; frame: number; cells: Uint32Array; open: () => Reel; next: () => void }

/** Clawd's valley: told what the session is doing, it steps and draws. See valley.js. */
export class Valley {
  constructor(options?: {
    colour?: 'orange' | 'blue'
    columns?: number
    maxRows?: number
    clear?: boolean
    shades?: boolean
    plain?: boolean
    bulbs?: number
    left?: number
  })
  colour: 'orange' | 'blue'
  columns: number
  rows: number
  maxRows: number
  bulbs: number
  working: boolean
  /** Is this the window you are in? Set false, he draws half as often. */
  front: boolean
  /** The colour of an empty cell. */
  back: number
  reel: Reel
  reels: Map<string, Reel>
  startOf(reel: unknown): number
  turnStart(): void
  turnEnd(end?: { ok?: boolean; asks?: boolean }): number
  toolStart(tool: string): void
  toolEnd(): void
  toolFailed(): void
  wait(on: boolean): void
  pack(on: boolean): void
  packed(): void
  helperOut(): void
  helperBack(): void
  helpersGone(): void
  usage(left: number): void
  typed(): void
  minding(): boolean
  /** /clawd run: the big run now, or why not. */
  runNow(): 'off' | 'busy' | 'short'
  press(): void
  hits(x: number, y: number): boolean
  wake(): void
  arrive(): void
  heroColumn(): number
  resize(columns: number): void
  step(seconds: number): boolean
  delay(): number
  draw(): Uint32Array
}
