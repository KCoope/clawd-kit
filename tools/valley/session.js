// A pretend session for the player's check: [seconds, what happens, the chat line it writes].
const say = (s, c = 0xe6dcd2, dot = 0) => ({ s, c, dot });
const RED = 0xe07a6e;
const GREEN = 0x8fbf7f;
const BLUE = 0x9db8e8;
const HEAD = 0xd97757;
const DIM = 0x8f837a;
const TEXT = 0xe6dcd2;
export const BEFORE = [
  say('> Tidy the spacing on the login page', DIM),
  say(''),
  say('● Edited login.css', DIM, DIM),
  say('● Done. Every field now lines up.', DIM, DIM),
  say(''),
];
export const SESSION = [
  [2.5, v => v.turnStart(), [say('> Make the checkout total update live'), say(''), say('✻ Thinking', HEAD)]],
  [9, v => v.toolStart('Grep'), [say('● Searched for "cart total"', TEXT, GREEN)], 1],
  [
    17.5,
    v => {
      v.toolEnd();
      v.toolStart('WebFetch');
    },
    [say('● Read a page on rounding money', TEXT, GREEN)],
  ],
  [
    25.5,
    v => {
      v.toolEnd();
      v.toolStart('Agent');
      v.helperOut();
      v.helperOut();
      v.helperOut();
    },
    [say('● Sent out 3 helpers: tests, styles, docs', TEXT, GREEN)],
  ],
  [29, v => v.helperBack(), []],
  [30.2, v => v.helperBack(), []],
  [
    31.4,
    v => {
      v.helperBack();
      v.toolEnd();
    },
    [say('    3 helpers came back', DIM)],
  ],
  [34, v => v.toolStart('Write'), [say('● Wrote total.js, a new file', TEXT, GREEN)]],
  [
    41,
    v => {
      v.toolEnd();
      v.toolStart('Edit');
    },
    [say('● Edited cart.js', TEXT, GREEN), say('    + total = items.reduce(addPrice, 0)', GREEN)],
  ],
  [
    47,
    v => {
      v.toolEnd();
      v.toolStart('Bash');
      v.toolFailed();
    },
    [say('● Ran the tests', TEXT, RED), say('    1 failed: half a cent rounds the wrong way', RED)],
  ],
  [
    53,
    v => v.wait(true),
    [say(''), say('  Which way should half a cent round?', BLUE), say('  1. Up'), say('  2. To the nearest even cent')],
  ],
  [
    64,
    v => {
      v.wait(false);
      v.toolStart('Edit');
    },
    [say('> 1'), say(''), say('● Edited total.js', TEXT, GREEN)],
  ],
  [
    70,
    v => {
      v.toolEnd();
      v.turnEnd({ ok: true });
    },
    [say('● Done. The total now updates as the cart changes.', TEXT, GREEN)],
  ],
  [88, null, []],
];
export const START = { bulbs: 8, left: 90 };
