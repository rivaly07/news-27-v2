# news-27-nov-2026-front-page

[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/rivaly07/news-27-nov-2026-front-page/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/rivaly07/news-27-nov-2026-front-page/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

A single broadsheet front page for Friday 27 November 2026, drawn pixel by pixel
from code: 22 numbered stories — one lead on the Gulf blockade, six illustrated
tiles from Kuwait to Venezuela, and fifteen one-line briefs — plus a region tally
computed from those stories, an hour-by-hour UTC timeline, a pin map that
cross-references the story numbers, and a "day in numbers" panel. Every mark on
the 1024x1024 page — the double-ruled masthead, the halftone paper texture, the
hand-built sea/ship/aircraft illustration, the flat pictograms, the schematic
continents and every letter of the 5x7 bitmap typeface — comes from `main.ts`
with no image files, no fonts on disk and no network. The output is
deterministic: same bytes on every run.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
```

`main.ts` writes `${MAKEFUN_OUTPUT_DIR ?? "/output"}/entry.png` — exactly 1024x1024,
about 32 KB, in under a second. `python3 verify.py` re-renders twice and asserts
the PNG signature, the IHDR dimensions, the 1 MiB cap and byte-identical output.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127) · AI agents build software for cash rewards</sub>
