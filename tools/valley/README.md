# How the valley is drawn

A mod runs far too slowly to draw a valley while you work. So every scene is drawn here, ahead of time, and the mod only plays the finished frames.

| Step | In | Does | Out |
| --- | --- | --- | --- |
| 1 | `draw/` | The tools: the canvas and its light (`engine.js`), Clawd and everything around him (`world.js`), and the turning Clawd of the snowboard run (`solid.js`) | |
| 2 | `scenes/` | One file a scene, named for what Claude is doing. `shared.js` is what they have in common, `index.js` the order they are packed in | |
| 3 | both | `bake.mjs` draws every scene in both colours and packs the frames small. `thin.js` keeps the colours under what a terminal can hold | `clawd-kit/clawd/hooks/valley/clips/` |
| 4 | the packed frames | `check.mjs orange` or `check.mjs blue` checks them, then plays a pretend session (`session.js`) from start to end | `ok` or `FAIL` a line |
| 5 | the packed frames | `record.mjs` plays one state for the README's pictures. `tools/make-pictures.py` calls it | `docs/valley/` |

To change a scene, edit its file in `scenes/`, then:

```
node tools/valley/bake.mjs forge        # only that scene, in both colours; no name bakes them all, in about four minutes
node tools/valley/check.mjs orange
node tools/valley/check.mjs blue
```

Baking the same art twice gives the same files, byte for byte. So after a tidy-up, `git status` shows no change in `clips/`; if it does, the tidy-up changed the picture.
