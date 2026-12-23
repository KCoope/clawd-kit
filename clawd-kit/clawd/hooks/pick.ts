// What the installer was told; it writes this file again each time. The strip you pick with /clawd and the colour of your
// theme both come before it. `since` changes with every new answer, so a new answer beats an older /clawd.
type Pick = { strip: 'simple' | 'valley'; colour: 'orange' | 'blue'; since: number }
export const pick: Pick = { strip: 'simple', colour: 'orange', since: 0 }
