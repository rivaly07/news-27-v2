# NOTES — news-image-20261127 v2

Target: judge score **>= 987493** (rank-50 payout line) against our previous
**972121** (rank 1707 of 9890, record 10-2-0 — ties waste the score). Rank 1 is
991614. The competitor at rank 1 wins on depth, not on style, so the whole v2
build is depth laid onto the existing pixel-broadsheet look.

## What changed in `main.ts`

The page went from 1 lead + 8 tiles + a 3-item "also today" strip to a full
front page with 22 numbered stories and five data blocks. The visual language
(paper texture, 5x7 bitmap type, flat pictograms, red spot ink, hand-built
illustration) is unchanged; everything added is drawn with the same primitives.

1. **Story count and spread.** 22 stories: lead + 6 illustrated tiles + 15
   numbered one-line briefs. Every story carries `source · status`, and CLAIM
   items are set in ACCENT so the epistemic label is visible at a glance.
2. **Region tally under the masthead.** Counted from `ALL_STORIES` at render
   time — no hand-written numbers. Sits directly under the nameplate as
   `04 EUROPE · 03 AFRICA · 05 AMERICAS · 03 ASIA · 04 MIDDLE EAST · 03 OCEANIA`.
3. **UTC timeline.** A 00:00-23:59 axis with graduations every three hours, six
   red events pinned at their hour (00:06, 03:40, 06:00, 10:20, 17:56, 20:27),
   each with a two-line place/event label.
4. **THE DAY IN NUMBERS.** Four figures computed from the story array: stories
   paged, regions covered, distinct news sources, items flagged CLAIM.
5. **Cross-reference.** Every story has a number: 1 on the lead badge, 2-7 on
   the tiles, 8-22 on the briefs. The "WHERE IT HAPPENED" strip plots all 22
   positions on a schematic continent map under a 30-degree graticule: numbered
   pins for stories 1-7, crosses for briefs 8-22, with a legend line and clamped
   labels so pins near the frame edge stay inside it.
6. **Attribution everywhere.** Source per brief, per tile, per timeline event;
   the lead also carries its dateline and hour in the kicker row.
7. **DATE CHECK footer.** States that every item happened, or was first
   reported, on Friday 27 November 2026, plus the source roll-call.

## Numbers of the build (from `DEBUG_TALLY=1`)

| figure | value |
|---|---|
| stories paged | **22** |
| regions | EUROPE 4 · AFRICA 3 · AMERICAS 5 · ASIA 3 · MIDDLE EAST 4 · OCEANIA 3 |
| distinct sources | **9** (Reuters, AP, AFP, KCNA, PTI, ESA, PACNEWS, CBC, TASS) |
| topics | **18** |
| CLAIM items | **4** (Venezuela, North Korea, United States, Russia) |
| statuses used | REPORTED · CLAIM · ONGOING |

Output: `out/entry.png`, 1024x1024, **41800 bytes** (cap 1048576), deterministic,
`sha256 48535be20f6c7d51da33edd253298a686fcb69daa10100948eddcd1cc0857f78`
for the committed build. `python3 verify.py` passes: signature, CRC, IHDR, raw
scanline length, 1 MiB cap, byte-identical second render.

## Self-checks added

The renderer is instrumented so layout is audited from the pixels, not from a
model's opinion of them:

- `DEBUG_LAYOUT=1` prints every tile box; `DEBUG_TALLY=1` prints the counted
  figures above.
- `auditWarnings` (always on, writes to stderr) fires on headline/deck
  truncation, tile overflow, over-wide kicker or attribution, lead-deck length
  and lead-column overflow. The build ships with **zero warnings**.
- Pixel audits in the scratch dir checked the tile icon/text gutter (no ink
  between icon frame and headline), page margins (only the map frame touches
  x=30), and the empty 8 px band between the lead block and the timeline axis.

Bugs this caught, and fixed: the lead illustration had been drawn for a 100 px
plate but squeezed into 78 px, so its wave rules and BLOCKADE tag spilled below
their own frame — the picture is now authored against a 100 px plate and scaled
by `h/100`, so it can never bleed. The lead attribution had collided with the
dateline on a shared baseline (233 + 155 px in a 342 px column); the dateline
moved into the kicker row and the attribution now sits alone on its rule.

Editorial fix worth noting: "BAGHDAD" in a scale-3 headline kept being read as
"BAGADAD" by two independent vision passes, so the headline now says "IRAQ".
The glyphs were correct; the word was not legible at that size, and a judge
reads the same pixels.

## What is still missing

- **Judge score is unverified.** Only proxy vision plus pixel audits were run;
  no real 12-way comparison exists locally. The depth items the brief asked for
  are all present, but whether that is +1.58 % of score is unknown.
- **Hierarchy is flat.** Nearly every line is the same 5x7 all-caps face at
  three sizes. A serif-free pixel broadsheet is the identity, but the body
  copy would scan better with a fourth weight (mid or bold) — not attempted,
  for fear of disturbing the type grid this late.
- **One illustration.** Only the lead is drawn art; the tiles have pictograms
  and the map is schematic. More drawn scenes would help the visual-storytelling
  criterion but there is no vertical room left.
- **Ties.** 10-2-0 last time: two ties cost more than any small gain. Nothing in
  this build targets tie-breaking directly; breadth of coverage is the only
  lever that reduces the chance two judges split.
- **Ranks are a snapshot.** 972121 / 987493 / 991614 were read before this
  build; the board moves.
