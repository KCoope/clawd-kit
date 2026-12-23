# Gotchas: read before changing this project

One entry per trap that cost time, written as a trip-wire: what breaks, how to spot it, the fix,
and the date. Number them; cite the number from the code that the trap touches.

1. **A Button under the pointer or the focus is drawn inverted.** On block art that reads as chunks
   of Clawd missing, and no prop turns it off. He is part of a picture, and a see-through `Client`
   sheet over it (`hooks/touch.tsx`) posts where a click landed. A test fails if a Button ever wraps him again. (2026-10-22)
2. **A hidden band's timer can't be counted in the test suite.** The kit allows one hook per event
   and `mock.clock` owns `clock.every`; a hidden tick writes no state. Prove a timer change with a
   throwaway copy that counts ticks and reports them through `/clawd`'s reply. Hidden, the old code
   ticked 6,666 times in ten minutes; it now stops after one. (2026-10-22)
3. **The plugins cache keeps a stale copy after an upgrade, and nothing loads it.** A folder
   marketplace's plugin is read from that folder (`~/.claude/mods/clawd`, which the installer
   replaces): the debug log says `Read hooks.json for plugin clawd ... mods\clawd`. Don't "fix" the
   cache copy. (2026-10-22)
4. **zsh's `$status` is read-only,** so `local status=$?` breaks the wrapper in zsh. The block uses
   `local code`. (2026-10-22)
5. **Apple Terminal.app takes OSC 11 (set the background) and ignores OSC 111 (put it back),** so a
   Mac window stayed brown. The wrapper tints only in Windows Terminal (`WT_SESSION`) and VS Code
   (`TERM_PROGRAM=vscode`); `CLAWD_WINDOW=1` forces it. (2026-10-22)
6. **Windows PowerShell 5.1 reads a file with no byte-order mark as ANSI.** Keep the `.ps1` files
   ASCII (`./check` fails otherwise). A profile is rewritten in its own encoding, and one with no mark
   and non-ASCII bytes is left alone. (2026-10-22)
7. **A checkout that turns LF into CRLF breaks `install.sh` in bash** (`$'\r': command not found`).
   `.gitattributes` keeps every text file LF. (2026-10-22)
8. **In the PowerShell test helper, a scriptblock sees the helper's variables first** (dynamic
   scope): a test that read `$r` got the helper's own `$r` and failed on a right answer. Name test
   values so they can't collide. (2026-10-22)
9. **A test's `on(...)` hooks must come before its first `$` call;** later ones are refused. (2026-10-22)
10. **On Windows, `command -v python3` can find the Microsoft Store's install prompt,** which exits
    49, so `./check` died and the pre-push hook refused the first push. `check` runs each candidate
    and keeps the first real Python 3. Run `./check` after every change to it. (2026-10-22)
11. **A click in classic mode stays with the terminal.** It turns into a one-cell text selection and
    the mod never hears it (seen in mintty). Fullscreen mode (`/tui fullscreen`) routes clicks to the
    mod. The install README tells people. (2026-11-22)
12. **Idle hops leave his sleep timer alone.** A hop that reset the quiet counter kept him awake for
    good. `jump(seq, wake)` takes `wake = false` for idle hops; the sleep test caught it. (2026-11-22)
13. **A terminal cell shows two colours at most:** its glyph's and its background. A tree pixel grid
    that puts three in one 2 x 2 cell (pine, trunk and nothing, say) cannot be drawn; `treeShape`
    refuses it at load, so every test fails at once. Keep the trunk under a whole cell, which means
    an odd number of cells wide. (2026-11-22)
14. **The test kit's `find({ type: 'Text', in: 'clawd-0' })` throws when that region is absent;** it
    does not return undefined. A crouch drops his top row and the top of a jump drops his legs row,
    so look up the row's Box first (`rowBox`) and read its text only when it is there. (2026-11-22)
15. **A test past 5 seconds fails as if broken.** The test kit gives each test 5000 ms unless it
    passes `{ timeoutMs }`; the nap and tree tests run thousands of ticks (2 to 4 s alone) and hit
    7.0 s and 6.4 s on a busy machine. They take `LONG` (30 s). A failure that names a long test
    and does not repeat on the next run is this. (2026-11-22)
16. **Match a Clawd's marketplace or plugin name whole.** `grep -w clawd` and PowerShell's
    `\bclawd\b` also match `clawd-peaks`, since `-` ends a word, and `claude plugin marketplace
    remove` exits 1 for a name that isn't there, so `install.sh` stopped partway. Both installers
    match the whole line (`> clawd$`). An installer test also checks the run finished: one that
    dies partway leaves the last install in place, which looks right. (2026-11-22)
17. **The installers ask which Clawd when their input is a terminal,** so a suite started from a
    terminal would sit at the question. `run` and `pick` in the bash suite read from /dev/null, and
    `Run` in the PowerShell suite pipes its input in. (2026-11-22)
18. **`classic.PostToolUse` and `classic.PostToolUseFailure` never reach a mod in a real session.** Claude
    Code's own security layer sends them past it (`bypassed by cc-plugin-sec-default` in the debug
    log) and leaves Claude a note about a skipped hook, which it may bring up in its answer. The test
    kit raises them happily, so tests pass. Use `session.append` at the door `tool-result` and read
    only the id and `is_error`. `tools/valley/check.mjs` fails on a classic hook.
    `session.compact` and `session.append` at the door `compaction` are sent past it the same way. The
    valley reads the words on the spinner line, then asks the session's size: a chat just packed down
    has none until the next answer. (2026-12-23)
19. **A still `Client` over a `Raster` holds back every repaint, and one under it never gets a click.**
    He stood frozen in a real window, so the sheet went underneath, and v0.6.0 shipped a valley that ignored
    every click. Both times every test was green: the kit hands a click straight to the sheet. The sheet now lies
    on top and draws itself anew at the picture's pace, with a new `key` each time (`hooks/touch.tsx`), for about
    one point of a core. `tests/session.test.py` clicks him in a real session and waits for the heart. (2026-12-23)
20. **A `Raster` holds 1,024 ink-and-paper pairs for about a second each,** then paints the nearest it
    still has: he turned red at the end of the big run, which passed 2,000 a second. 757 new pairs a
    second came out right, 1,250 did not. `tools/valley/thin.js` folds rare pairs, `tidy()` writes each
    cell one way round, and `check.mjs` holds every scene under 900. (2026-12-22)
21. **A `Raster` rounds every channel to multiples of 17,** which turns warm darks olive or grey.
    `palette.js` picks from those colours by eye instead. Without `COLORTERM=truecolor` mintty gets
    256 colours and it looks worse again. (2026-12-22)
22. **A test session closed within a few seconds counts as a fullscreen crash;** two in a row turn
    fullscreen mode off for that install (`fullscreenAutoDisabled` in `.claude.json`). Keep test
    sessions open 14 seconds or more. (2026-12-22)
23. **Git Bash's window (mintty 3.8.1) repaints a row for some still characters.** It takes a block that
    fills the right of its cell (2590, 2597, 2599 to 259b, 259d to 259f, and 259c) for one too wide to
    fit, and paints from there to whatever changed, on every draw. A dozen of them a scene made a
    draw cost 53 ms in a maximized window; without them it is 11 to 24. `soften()` in `valley.js`
    leaves them out there, and `CharNarrowing=100` in mintty's own settings turns the check off. (2026-12-23)
24. **Mintty draws the shades 2591, 2592 and 2593 as one even colour,** 25, 37 and 62 percent ink, so they
    give the steps that 20 and 21 take away. Other terminals may draw dots, so `register.tsx` uses them
    only where `TERM_PROGRAM` is `mintty`. (2026-12-23)
25. **A terminal test window that zooms its font after opening has fewer columns than it was asked for.**
    The scenes wrapped and every number was wrong for a day. Set the font size when it opens, and stop
    if the scene is wider than the window. (2026-12-23)
26. **Dots can't draw a shape.** Braille comes from the terminal's font, which bunches a cell's dots together
    with a gap two to three times as wide before the next cell's. The moon, the mountains and the fish fell
    apart on screen, while our own GIFs spaced the dots evenly and looked fine. Shapes are made of blocks
    (`dab()` in `engine.js`), a drawn cell holds one loose dot at most (`check.mjs`; live snow may add one),
    and `paint()` puts dots where Git Bash's window does. (2026-12-23)
27. **There is no band above the prompt while a question box or a permission prompt is open.** The valley's
    "needs you" scene played to nobody for a day, in 23 photos out of 23, with its test green: the test
    looked at the cells sent, never at whether anything drew them. Over a question he is now drawn from
    `ui.render` on `AskUserQuestion` (12 rows at most, a `Raster` is allowed, `$.ui.blit` repaints it).
    A permission prompt (`Ask`) takes text only, gives it just the rows the chat leaves blank, and adds
    "7 plugin lines not shown" to the prompt, so he stays out of it. (2026-12-23)
28. **A mod can read the theme but not set one of ours,** and `/theme` saves the pick a moment after its
    window closes: read at once it is still the old one, 250 ms later it is right. `import()` is refused
    too, so both colours' frames load at the start. (2026-12-23)
29. **`tool.call` from a mod opens no permission prompt, and a test session needs no login:** point
    `ANTHROPIC_BASE_URL` at a small server on 127.0.0.1 that answers with the tool call you want to see. (2026-12-23)
30. **A theme that comes with a plugin has a longer name:** picked from the one-line install, `Clawd Blue` is
    saved as `custom:clawd:clawd-blue`, from the installer as `custom:clawd-blue`. He stayed orange in the blue
    theme until the mod and both window blocks knew the two forms. (2026-12-23)
31. **Both installs are called `clawd@clawd`, and the first one there wins.** Over the one-line install, the zip's
    installer only refreshed the copy that reads GitHub and then said "blue, with the valley strip" while he
    stayed orange and simple. It now looks at where the marketplace points, and takes the other one out first.
    The other way round, Claude Code refuses by itself and says why. (2026-12-23)
32. **The themes sit in `clawd/looks/`, not `clawd/themes/`.** Claude Code lists a plugin's `themes/` folder by
    itself, so the zip install, which copies them to your own themes folder, would list each one twice. The
    one-line install names the folder in `.claude-plugin/marketplace.json`; `claude plugin validate` says it
    does not read that path, but `/theme` does list them. (2026-12-23)
33. **Laying the band out again on every tick is what costs, not the drawing.** The simple strip, 20 rows of text laid
    out seven times a second, took 7.4% of a core; the same scene as one picture, repainted with `$.ui.blit`, takes
    2.9%. Bump `frame` only for a new strip, colour, size or pace. A test counts it. (2026-12-23)
34. **Claude Code's plain lists look different in each terminal:** `claude plugin list` marks a name with `>` in Git
    Bash and with `❯` in Windows Terminal, VS Code and most others. The installers looked for `>`, so for most people
    they never saw a Clawd that was already there, and v0.6.0 left a dead entry behind for the old blue one. The
    suites looked for `>` too, in Git Bash, and passed. Read the lists with `--json`; the suites now run as if in
    Windows Terminal. (2026-12-23)
35. **An eye drawn as a hole, or in a near-night colour, looks see-through:** the simple Clawd's eyes were gaps in his
    glyphs, so the window showed through them. The valley's were a dark brown or navy that the baker took for the
    night and gave the terminal's own colour. His eyes are pure black, `#000000`, as on Claude Code's welcome screen,
    and the step that clears the shadow round a small helper's feet leaves pure black alone. Keep any new dark detail
    well away from the night colours, or pure black. (2026-12-23)
36. **A terminal cell splits across or up, never both:** the bars thinner than half a cell are always the whole row
    tall. Crouched, his eyes sit half in one row and half in the next, so a shiver of a quarter cell drew a tall black
    line down one eye. Anything small that doesn't fill its rows moves by half cells; `check.mjs` looks for the line in
    every frame. (2026-12-23)
