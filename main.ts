// THE WORLD IN ONE PAGE - a 1024x1024 newspaper front page for Friday 27 November 2026,
// drawn pixel by pixel from code (Node 22, standard library only). No image files,
// no fonts on disk, no network: every mark is a rect, line, polygon or circle, and
// every letter is a 5x7 bitmap glyph defined below.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
//
// The page carries: a lead story with art, six detailed tiles, fifteen numbered
// briefs, a region tally computed from the story list, an hour-by-hour UTC axis,
// a locator map whose pins carry the story numbers, and a box of counts derived
// from the same data. Nothing in those blocks is typed by hand twice.

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

type RGB = [number, number, number];

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

const PAPER: RGB = [245, 240, 230];
const INK: RGB = [23, 19, 15];
const ACCENT: RGB = [179, 18, 27];
const PALE: RGB = [231, 223, 206];
const LAND: RGB = [219, 208, 189];
const MID: RGB = [74, 66, 57];
const DOT: RGB = [237, 230, 217];
const WHITE: RGB = [250, 247, 240];

// ---------------------------------------------------------------- raster core

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
}

function rectOutline(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

// Thick line: square brush of side t stepped along the dominant axis.
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const r = Math.floor(t / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    fillRect(x - r, y - r, t, t, c);
  }
}

function dashed(x0: number, y0: number, x1: number, y1: number, dash: number, gap: number, t: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len === 0) return;
  const ux = dx / len;
  const uy = dy / len;
  let d = 0;
  while (d < len) {
    const e = Math.min(d + dash, len);
    thickLine(Math.round(x0 + ux * d), Math.round(y0 + uy * d), Math.round(x0 + ux * e), Math.round(y0 + uy * e), t, c);
    d = e + gap;
  }
}

function polygon(pts: number[][], c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ay = a[1];
      const by = b[1];
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        const t = (y - ay) / (by - ay);
        xs.push(a[0] + t * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.round(xs[i]);
      const xb = Math.round(xs[i + 1]);
      fillRect(xa, y, xb - xa, 1, c);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d <= r && d > r - t) setPx(x, y, c);
    }
  }
}

function rotRect(cx: number, cy: number, w: number, h: number, deg: number, c: RGB): void {
  const a = (deg * Math.PI) / 180;
  const co = Math.cos(a);
  const si = Math.sin(a);
  const pts = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => [Math.round(cx + x * co - y * si), Math.round(cy + x * si + y * co)]);
  polygon(pts, c);
}

// ---------------------------------------------------------------- 5x7 font

const GLYPHS: Record<string, string> = {
  " ": "00000/00000/00000/00000/00000/00000/00000",
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "11111/00100/00100/00100/00100/00100/11111",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10011/01111",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/10101/01010",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10011/10101/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11111/00010/00100/00010/00001/10001/01110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  ".": "00000/00000/00000/00000/00000/01100/01100",
  ",": "00000/00000/00000/00000/00110/00110/01100",
  "'": "00100/00100/01000/00000/00000/00000/00000",
  "\u00b7": "00000/00000/00000/01110/01110/00000/00000",
  "\u2014": "00000/00000/00000/11111/00000/00000/00000",
  "-": "00000/00000/00000/11111/00000/00000/00000",
  "+": "00000/00100/00100/11111/00100/00100/00000",
  "=": "00000/00000/11111/00000/11111/00000/00000",
  "*": "00000/10101/01110/11111/01110/10101/00000",
  "%": "11001/11010/00010/00100/01000/01011/10011",
  $: "00100/01111/10100/01110/00101/11110/00100",
  "#": "01010/01010/11111/01010/11111/01010/01010",
  '"': "01010/01010/00000/00000/00000/00000/00000",
  "/": "00001/00010/00010/00100/01000/01000/10000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "[": "01110/01000/01000/01000/01000/01000/01110",
  "]": "01110/00010/00010/00010/00010/00010/01110",
  ":": "00000/01100/01100/00000/01100/01100/00000",
  ";": "00000/00110/00110/00000/00110/00110/01100",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "?": "01110/10001/00001/00010/00100/00000/00100",
  "&": "01100/10010/10100/01000/10101/10010/01101",
  ">": "01000/00100/00010/00010/00010/00100/01000",
  "<": "00010/00100/01000/01000/01000/00100/00010",
};

const GLYPH_ROWS: Record<string, string[]> = {};
for (const k of Object.keys(GLYPHS)) GLYPH_ROWS[k] = GLYPHS[k].split("/");

const auditWarnings: string[] = [];

function textWidth(s: string, scale: number, sp: number): number {
  if (s.length === 0) return 0;
  return s.length * (6 * scale + sp) - sp;
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB, sp = 0, bold = false): number {
  const adv = 6 * scale + sp;
  // faux bold = one extra pass shifted a pixel right: keeps counters open so V/W/S stay distinct
  const passes = bold ? [0, 1] : [0];
  let cx = x;
  for (const raw of s.toUpperCase()) {
    const g = GLYPH_ROWS[raw] ?? (raw === " " ? null : GLYPH_ROWS["?"]);
    if (!g) {
      cx += adv;
      continue;
    }
    for (const dx of passes) {
      for (let r = 0; r < 7; r++) {
        const row = g[r];
        for (let col = 0; col < 5; col++) {
          if (row[col] === "1") fillRect(cx + col * scale + dx, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += adv;
  }
  return textWidth(s, scale, sp);
}

// Text that must stay inside a box: reports when it does not, so a layout
// mistake shows up in the build log instead of on the page.
function label(s: string, x: number, y: number, maxW: number, scale: number, c: RGB, sp = 0, bold = false): number {
  const w = textWidth(s, scale, sp);
  if (w > maxW) auditWarnings.push(`overwide ${w}>${maxW}: ${s}`);
  return drawText(s, x, y, scale, c, sp, bold);
}

function textCentered(s: string, cx: number, y: number, scale: number, c: RGB, sp = 0, bold = false): void {
  drawText(s, Math.round(cx - textWidth(s, scale, sp) / 2), y, scale, c, sp, bold);
}

function labelRight(s: string, xRight: number, y: number, maxW: number, scale: number, c: RGB, sp = 0, bold = false): void {
  label(s, Math.round(xRight - textWidth(s, scale, sp)), y, maxW, scale, c, sp, bold);
}

function wrapText(s: string, maxW: number, scale: number, sp = 0): string[] {
  const words = s.toUpperCase().split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur.length === 0 ? w : cur + " " + w;
    if (textWidth(t, scale, sp) <= maxW || cur.length === 0) {
      cur = t;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur.length > 0) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------- paper

function paperTexture(): void {
  fillRect(0, 0, W, H, PAPER);
  // pale halftone dots on a staggered grid: paper feel, no gradients.
  for (let y = 4; y < H; y += 9) {
    const off = (Math.floor(y / 9) % 2) * 4;
    for (let x = 4 + off; x < W; x += 9) fillRect(x, y, 2, 2, DOT);
  }
}

// ---------------------------------------------------------------- story data

type Region = "EUROPE" | "AFRICA" | "AMERICAS" | "ASIA" | "MIDDLE EAST" | "OCEANIA";
type Status = "REPORTED" | "CLAIM" | "ONGOING";

type Detailed = {
  n: number;
  region: Region;
  topic: string;
  place: string;
  source: string;
  status: Status;
  hour: string;
  headline: string;
  deck: string;
  icon: (x: number, y: number) => void;
  pin: [number, number]; // lon, lat
  pinOff: [number, number]; // label offset in px, hand-set so numbers never collide
};

type Brief = {
  n: number;
  region: Region;
  topic: string;
  place: string;
  source: string;
  status: Status;
  text: string;
  pin: [number, number];
};

// Every fact below was reported on 27 November 2026 (or is the day's first
// report of it); times are the hour of the first wire report, in UTC.
const LEAD: Detailed = {
  n: 1,
  region: "MIDDLE EAST",
  topic: "BLOCKADE",
  place: "GULF OF OMAN",
  source: "Reuters",
  status: "REPORTED",
  hour: "17:56",
  headline: "US DISABLES SHIP TRYING TO BREACH IRAN BLOCKADE",
  deck: "Munitions struck the Pacific Archer's stern; the crew is safe.",
  icon: iconShip,
  pin: [57.5, 25.2],
  pinOff: [6, -14],
};

const TILES: Detailed[] = [
  {
    n: 2,
    region: "MIDDLE EAST",
    topic: "CONFLICT",
    place: "KUWAIT",
    source: "AP",
    status: "REPORTED",
    hour: "10:20",
    headline: "DRONE KILLS TWO ITALIANS IN KUWAIT",
    deck: "Kuwait blames Iran and summons its envoy; Tehran denies it.",
    icon: iconDrone,
    pin: [47.9, 29.3],
    pinOff: [7, 2],
  },
  {
    n: 3,
    region: "AFRICA",
    topic: "JUSTICE",
    place: "KENYA",
    source: "Reuters",
    status: "REPORTED",
    hour: "06:00",
    headline: "CULT LEADER GUILTY OVER 123 DEATHS",
    deck: "Mackenzie, serving 200 years, convicted of manslaughter.",
    icon: iconGavel,
    pin: [36.8, -1.3],
    pinOff: [7, 2],
  },
  {
    n: 4,
    region: "ASIA",
    topic: "POLITICS",
    place: "TAIWAN",
    source: "Reuters",
    status: "REPORTED",
    hour: "14:30",
    headline: "TAIWAN CAMPAIGN ENDS AS CHINA SENDS JETS",
    deck: "Rallies end; Taipei reports more crossings of the median line.",
    icon: iconBallot,
    pin: [121.5, 25.0],
    pinOff: [7, -12],
  },
  {
    n: 5,
    region: "EUROPE",
    topic: "WAR",
    place: "UKRAINE",
    source: "AP",
    status: "REPORTED",
    hour: "09:10",
    headline: "ZELENSKYY WARNS OF A MAJOR RUSSIAN ATTACK",
    deck: "Trump says he told Putin to pull back; Kyiv sees stalling.",
    icon: iconMissile,
    pin: [30.5, 50.4],
    pinOff: [7, -12],
  },
  {
    n: 6,
    region: "OCEANIA",
    topic: "POLITICS",
    place: "NEW ZEALAND",
    source: "Reuters",
    status: "REPORTED",
    hour: "03:40",
    headline: "LUXON LOSES MAJORITY, SEEKS PARTNER",
    deck: "Coalition falls short and needs the Opportunity Party.",
    icon: iconColumn,
    pin: [174.8, -41.3],
    pinOff: [-26, 6],
  },
  {
    n: 7,
    region: "AMERICAS",
    topic: "ENERGY",
    place: "VENEZUELA",
    source: "Reuters",
    status: "CLAIM",
    hour: "20:27",
    headline: "US URGES CARACAS AND IRAQ TO QUIT OPEC",
    deck: "Sources: two founding members were pressed to leave.",
    icon: iconDerrick,
    pin: [-66.9, 10.5],
    pinOff: [-28, 0],
  },
];

const BRIEFS: Brief[] = [
  {
    n: 8,
    region: "MIDDLE EAST",
    topic: "ENERGY",
    place: "SAUDI ARABIA",
    source: "AFP",
    status: "REPORTED",
    text: "SAUDI ARABIA: Jazan refinery hit, 1 dead",
    pin: [42.5, 16.9],
  },
  {
    n: 9,
    region: "MIDDLE EAST",
    topic: "DEFENCE",
    place: "TURKEY",
    source: "Reuters",
    status: "REPORTED",
    text: "TURKEY: Mecca defence pact ratified",
    pin: [32.9, 39.9],
  },
  {
    n: 10,
    region: "AFRICA",
    topic: "HEALTH",
    place: "DR CONGO",
    source: "AFP",
    status: "ONGOING",
    text: "DR CONGO: Ebola cases pass 12,000",
    pin: [29.2, -1.7],
  },
  {
    n: 11,
    region: "AFRICA",
    topic: "LAW",
    place: "KENYA",
    source: "Reuters",
    status: "REPORTED",
    text: "KENYA: Ebola quarantine site voided",
    pin: [37.9, 0.4],
  },
  {
    n: 12,
    region: "ASIA",
    topic: "NUCLEAR",
    place: "NORTH KOREA",
    source: "KCNA",
    status: "CLAIM",
    text: "NORTH KOREA: Kim vows more warheads",
    pin: [125.7, 39.0],
  },
  {
    n: 13,
    region: "ASIA",
    topic: "BORDER",
    place: "INDIA",
    source: "PTI",
    status: "REPORTED",
    text: "INDIA: Border 'generally stable', China says",
    pin: [94.0, 28.0],
  },
  {
    n: 14,
    region: "AMERICAS",
    topic: "ECONOMY",
    place: "UNITED STATES",
    source: "AP",
    status: "CLAIM",
    text: "USA: Trump calls revised GDP 'fake'",
    pin: [-77.0, 38.9],
  },
  {
    n: 15,
    region: "EUROPE",
    topic: "SCIENCE",
    place: "MERCURY",
    source: "ESA",
    status: "ONGOING",
    text: "MERCURY: BepiColombo arrival delayed",
    pin: [8.6, 49.9],
  },
  {
    n: 16,
    region: "AMERICAS",
    topic: "SPACE",
    place: "UNITED STATES",
    source: "Reuters",
    status: "REPORTED",
    text: "USA: FCC clears million-satellite fleet",
    pin: [-122.4, 37.8],
  },
  {
    n: 17,
    region: "AMERICAS",
    topic: "SPORT",
    place: "JAMAICA",
    source: "Reuters",
    status: "REPORTED",
    text: "JAMAICA: Reggae Girlz reach World Cup",
    pin: [-76.8, 18.0],
  },
  {
    n: 18,
    region: "OCEANIA",
    topic: "SANCTIONS",
    place: "AUSTRALIA",
    source: "Reuters",
    status: "REPORTED",
    text: "AUSTRALIA: Sanctions over hate attacks",
    pin: [149.1, -35.3],
  },
  {
    n: 19,
    region: "OCEANIA",
    topic: "DEFENCE",
    place: "FIJI",
    source: "PACNEWS",
    status: "REPORTED",
    text: "FIJI: Vuvale defence pact in force",
    pin: [178.4, -18.1],
  },
  {
    n: 20,
    region: "EUROPE",
    topic: "COURTS",
    place: "FRANCE",
    source: "AFP",
    status: "ONGOING",
    text: "FRANCE: Depardieu ordered to stand trial",
    pin: [2.3, 48.9],
  },
  {
    n: 21,
    region: "AMERICAS",
    topic: "LAW",
    place: "CANADA",
    source: "CBC",
    status: "REPORTED",
    text: "CANADA: Quebec keeps symbols ban",
    pin: [-71.2, 46.8],
  },
  {
    n: 22,
    region: "EUROPE",
    topic: "NAVY",
    place: "RUSSIA",
    source: "TASS",
    status: "CLAIM",
    text: "RUSSIA: Submarine carries hypersonics",
    pin: [39.8, 64.6],
  },
];

const REGIONS: Region[] = ["EUROPE", "AFRICA", "AMERICAS", "ASIA", "MIDDLE EAST", "OCEANIA"];

// Every number printed about the page's own content is derived here.
const ALL_STORIES: { region: Region; topic: string; source: string; status: Status }[] = [
  LEAD,
  ...TILES,
  ...BRIEFS,
];

const regionCounts = REGIONS.map((r) => ({
  region: r,
  n: ALL_STORIES.filter((s) => s.region === r).length,
}));

const sourceCount = new Set(ALL_STORIES.map((s) => s.source)).size;
const claimCount = ALL_STORIES.filter((s) => s.status === "CLAIM").length;
const storyCount = ALL_STORIES.length;
const topicCount = new Set(ALL_STORIES.map((s) => s.topic)).size;

if (process.env.DEBUG_TALLY) {
  console.error("TALLY " + JSON.stringify({
    stories: storyCount,
    regions: regionCounts,
    sources: [...new Set(ALL_STORIES.map((s) => s.source))],
    sourceCount,
    topics: [...new Set(ALL_STORIES.map((s) => s.topic))],
    topicCount,
    claims: ALL_STORIES.filter((s) => s.status === "CLAIM").map((s) => s.place),
    statuses: [...new Set(ALL_STORIES.map((s) => s.status))],
  }));
}

// ---------------------------------------------------------------- masthead

function drawMasthead(): number {
  const M = 32;
  const INNER = 960;
  fillRect(M, 14, INNER, 4, INK);
  fillRect(M, 21, INNER, 3, INK);
  textCentered("THE WORLD IN ONE PAGE", 512, 30, 6, INK, 2, true);
  textCentered("FRIDAY 27 NOVEMBER 2026", 512, 78, 3, INK, 4);
  fillRect(M, 104, INNER, 4, INK);
  fillRect(M, 111, INNER, 3, INK);
  drawText("VOL. I \u00b7 NO. 27 \u00b7 LATE EDITION", M, 116, 2, MID, 2);
  labelRight("ALL TIMES UTC", 992, 116, 200, 2, MID, 2);
  fillRect(M, 134, INNER, 3, INK);
  return 140;
}

// ---------------------------------------------------------------- tally bar

function drawTally(y: number): number {
  const M = 32;
  const cell = 960 / 6;
  fillRect(M, y, 960, 2, INK);
  regionCounts.forEach((rc, i) => {
    const x = M + i * cell;
    if (i > 0) fillRect(x, y + 5, 1, 21, PALE);
    const num = String(rc.n).padStart(2, "0");
    const nx = x + 10;
    drawText(num, nx, y + 5, 3, ACCENT, 1, true);
    label(rc.region, nx + textWidth(num, 3, 1) + 7, y + 11, cell - 70, 1, MID, 1);
  });
  fillRect(M, y + 28, 960, 2, INK);
  return y + 30;
}

// ---------------------------------------------------------------- lead art

function drawLeadArt(ax: number, ay: number, w: number, h: number): void {
  // Every vertical offset below is authored against a 100 px tall plate and scaled
  // to the real height, so the picture never bleeds past its own frame.
  const k = h / 100;
  const Y = (v: number) => ay + Math.round(v * k);
  const horizon = 62;

  fillRect(ax, ay, w, h, WHITE);

  // pale sea so the ink hull reads against it
  fillRect(ax, Y(horizon), w, ay + h - Y(horizon), PALE);

  // sky marks: sun disc and two flat cloud rules
  const sunY = Y(26);
  const sunR = Math.max(6, Math.round(17 * k));
  circle(ax + 66, sunY, sunR, DOT);
  circle(ax + 66, sunY, Math.max(4, sunR - 6), WHITE);
  fillRect(ax + 268, Y(12), 54, Math.max(2, Math.round(3 * k)), DOT);
  fillRect(ax + 284, Y(21), 34, Math.max(2, Math.round(3 * k)), DOT);

  // ---- ship: bow left, ink silhouette
  polygon(
    [
      [ax + 128, Y(horizon - 2)],
      [ax + 396, Y(horizon - 2)],
      [ax + 370, Y(horizon + 22)],
      [ax + 154, Y(horizon + 22)],
    ],
    INK
  );
  // bridge block, funnel, mast
  fillRect(ax + 144, Y(30), 46, Y(horizon) - Y(30), INK);
  fillRect(ax + 151, Y(37), 9, Math.max(3, Math.round(7 * k)), PALE);
  fillRect(ax + 168, Y(37), 9, Math.max(3, Math.round(7 * k)), PALE);
  fillRect(ax + 151, Y(49), 9, Math.max(3, Math.round(7 * k)), PALE);
  fillRect(ax + 160, Y(14), 15, Y(30) - Y(14), INK);
  fillRect(ax + 155, Y(4), 3, Y(14) - Y(4), INK);

  // container stacks on deck: ink blocks
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const cx = ax + 200 + c * 30;
      const top = 30 + r * 10;
      if (cx > ax + 350) continue;
      fillRect(cx, Y(top), 26, Y(top + 8) - Y(top) + 1, INK);
    }
  }
  // deck rails: pale seams so the stacks read as rows of boxes
  fillRect(ax + 200, Y(38), 156, 2, PALE);
  fillRect(ax + 200, Y(48), 156, 2, PALE);

  // waterline: pale cut + foam ticks + wave rules
  fillRect(ax + 154, Y(horizon + 20), 216, 2, WHITE);
  for (let r = 0; r < 2; r++) {
    const wy = Y(horizon + 28 + r * 7);
    for (let x = ax + 8 + (r % 2) * 7; x < ax + w - 8; x += 30) {
      fillRect(x, wy, 17, 2, INK);
      fillRect(x + 21, wy, 5, 2, INK);
    }
  }

  // ---- aircraft: side view, nose right, so it reads as a plane and not a blob
  polygon(
    [
      [ax + 404, Y(26)],
      [ax + 404, Y(6)],
      [ax + 420, Y(26)],
    ],
    INK
  );
  fillRect(ax + 404, Y(26), 92, Math.max(4, Math.round(10 * k)), INK);
  polygon(
    [
      [ax + 496, Y(26)],
      [ax + 506, Y(31)],
      [ax + 496, Y(36)],
    ],
    INK
  );
  polygon(
    [
      [ax + 458, Y(36)],
      [ax + 434, Y(52)],
      [ax + 410, Y(52)],
      [ax + 438, Y(36)],
    ],
    INK
  );
  fillRect(ax + 428, Y(42), 20, Math.max(3, Math.round(7 * k)), INK);
  fillRect(ax + 432, Y(29), 4, Math.max(2, Math.round(4 * k)), PALE);
  fillRect(ax + 444, Y(29), 4, Math.max(2, Math.round(4 * k)), PALE);
  fillRect(ax + 456, Y(29), 4, Math.max(2, Math.round(4 * k)), PALE);
  fillRect(ax + 478, Y(29), 10, Math.max(2, Math.round(4 * k)), PALE);

  // ---- blockade: red dashed line across the water + tag
  dashed(ax + 380, Y(horizon + 30), ax + w - 10, Y(horizon + 30), 12, 8, 4, ACCENT);
  const tagH = Math.max(12, Math.round(20 * k));
  fillRect(ax + 250, Y(horizon + 12), 96, tagH, ACCENT);
  drawText("BLOCKADE", ax + 256, Y(horizon + 12) + Math.round((tagH - 14) / 2), 2, PAPER, 1);

  rectOutline(ax - 3, ay - 3, w + 6, h + 6, 3, INK);
}

// --------------------------------------------------------------------- lead

function drawLead(y: number): number {
  const M = 32;
  const artW = 600;
  const artH = 78;

  // number badge
  fillRect(M, y, 22, 22, INK);
  textCentered("1", M + 11, y + 4, 2, PAPER, 1);

  // kicker bar
  const kick = `${LEAD.region} \u00b7 ${LEAD.topic}`;
  const kw = textWidth(kick, 2, 2);
  fillRect(M + 30, y, kw + 20, 22, ACCENT);
  drawText(kick, M + 40, y + 4, 2, PAPER, 2);
  labelRight(`${LEAD.place} \u00b7 ${LEAD.hour} UTC`, 992, y + 4, 360, 2, MID, 2);

  // headline
  const hl = wrapText(LEAD.headline, 960, 5, 1);
  let hy = y + 28;
  for (const line of hl) {
    label(line, M, hy, 960, 5, INK, 1, false);
    hy += 42;
  }

  const bodyY = hy + 6;
  drawLeadArt(M, bodyY, artW, artH);

  // right column: deck, attribution
  const colX = 650;
  const colW = 342;
  fillRect(640, bodyY, 2, artH, INK);
  const deck = wrapText(LEAD.deck, colW, 2, 1);
  if (deck.length > 3) auditWarnings.push(`lead deck too long: ${deck.length} lines`);
  let dy = bodyY + 1;
  for (const line of deck) {
    label(line, colX, dy, colW, 2, MID, 1);
    dy += 16;
  }
  dy += 2;
  fillRect(colX, dy, colW, 1, PALE);
  // attribution sits alone on the rule: source first, status after, then nothing else
  label(`${LEAD.source} \u00b7 ${LEAD.status}`, colX, dy + 5, colW, 2, INK, 1, true);
  if (dy + 19 > bodyY + artH) auditWarnings.push(`lead column overflows art: dy=${dy} artH=${artH}`);

  return bodyY + artH + 3;
}

// ---------------------------------------------------------------- timeline

const TICKS: { hour: string; lines: string[] }[] = [
  { hour: "00:06", lines: ["SOLOMON IS", "M5.4 QUAKE"] },
  { hour: "03:40", lines: ["WELLINGTON", "COALITION SHORT"] },
  { hour: "06:00", lines: ["NAIROBI", "CULT VERDICT"] },
  { hour: "10:20", lines: ["KUWAIT", "DRONE KILLS 2"] },
  { hour: "17:56", lines: ["GULF OF OMAN", "SHIP DISABLED"] },
  { hour: "20:27", lines: ["WASHINGTON", "OPEC PRESSURE"] },
];

function drawTimeline(y: number): number {
  const M = 32;
  label("HOUR BY HOUR \u00b7 WHEN THE DAY BROKE, IN UTC", M, y, 600, 2, INK, 1, true);
  labelRight("AXIS 00:00 - 23:59", 992, y, 240, 1, MID, 1);

  const axisY = y + 36;
  fillRect(M, axisY, 960, 3, INK);
  // end caps and hour graduations every 3 h, so the axis reads as a clock face
  for (let h = 0; h <= 24; h += 3) {
    const x = M + Math.round((h / 24) * 958);
    fillRect(x, axisY + 3, 2, h % 6 === 0 ? 6 : 3, h % 6 === 0 ? INK : MID);
  }

  TICKS.forEach((t, i) => {
    const x = M + 80 + i * 160;
    circle(x, axisY + 1, 4, ACCENT);
    circle(x, axisY + 1, 2, PAPER);
    textCentered(t.hour, x, y + 17, 2, ACCENT, 1, true);
    t.lines.forEach((line, li) => {
      textCentered(line, x, axisY + 11 + li * 10, 1, MID, 1);
      if (textWidth(line, 1, 1) > 150) auditWarnings.push(`tick label wide: ${line}`);
    });
  });

  return axisY + 32;
}

// ---------------------------------------------------------------- pictograms

function iconBase(x: number, y: number, s = 44): void {
  fillRect(x, y, s, s, PALE);
  rectOutline(x, y, s, s, 2, INK);
}

function iconGavel(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  fillRect(x + 6 * u, y + 34 * u, 18 * u, 6 * u, INK);
  thickLine(x + 11 * u, y + 31 * u, x + 29 * u, y + 15 * u, Math.max(4, 5 * u), INK);
  rotRect(x + 31 * u, y + 11 * u, 21 * u, 10 * u, 45, INK);
  fillRect(x + 26 * u, y + 16 * u, 5 * u, 3 * u, PAPER);
}

function iconVirus(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const c = s / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    thickLine(x + c + Math.cos(a) * 9, y + c + Math.sin(a) * 9, x + c + Math.cos(a) * 16, y + c + Math.sin(a) * 16, 3, INK);
  }
  circle(x + c, y + c, 10, INK);
  circle(x + c - 4, y + c - 4, 2, PAPER);
  circle(x + c + 4, y + c - 2, 2, PAPER);
  circle(x + c, y + c + 4, 2, ACCENT);
}

function iconBallot(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  fillRect(x + 16 * u, y + 3 * u, 14 * u, 21 * u, PAPER);
  rectOutline(x + 16 * u, y + 3 * u, 14 * u, 21 * u, 2, INK);
  thickLine(x + 19 * u, y + 10 * u, x + 22 * u, y + 14 * u, 2, ACCENT);
  thickLine(x + 22 * u, y + 14 * u, x + 28 * u, y + 6 * u, 2, ACCENT);
  fillRect(x + 5 * u, y + 26 * u, 34 * u, 15 * u, INK);
  fillRect(x + 10 * u, y + 21 * u, 25 * u, 5 * u, INK);
  fillRect(x + 12 * u, y + 27 * u, 21 * u, 2, PAPER);
}

function iconSub(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  fillRect(x + 6 * u, y + 25 * u, 30 * u, 10 * u, INK);
  circle(x + 8 * u, y + 30 * u, 5 * u, INK);
  circle(x + 35 * u, y + 30 * u, 5 * u, INK);
  fillRect(x + 17 * u, y + 15 * u, 10 * u, 10 * u, INK);
  fillRect(x + 21 * u, y + 7 * u, 3 * u, 8 * u, INK);
  fillRect(x + 26 * u, y + 10 * u, 7 * u, 3 * u, INK);
  dashed(x + 4 * u, y + 39 * u, x + 40 * u, y + 39 * u, 7, 5, 2, ACCENT);
}

function iconChip(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  for (let i = 0; i < 4; i++) {
    fillRect(x + 10 * u + i * 8 * u, y + 3 * u, 3 * u, 6 * u, INK);
    fillRect(x + 10 * u + i * 8 * u, y + 35 * u, 3 * u, 6 * u, INK);
    fillRect(x + 3 * u, y + 10 * u + i * 8 * u, 6 * u, 3 * u, INK);
    fillRect(x + 35 * u, y + 10 * u + i * 8 * u, 6 * u, 3 * u, INK);
  }
  fillRect(x + 9 * u, y + 9 * u, 26 * u, 26 * u, INK);
  fillRect(x + 14 * u, y + 14 * u, 16 * u, 16 * u, PAPER);
  fillRect(x + 20 * u, y + 20 * u, 5 * u, 5 * u, ACCENT);
  fillRect(x + 14 * u, y + 20 * u, 6 * u, 2, INK);
  fillRect(x + 24 * u, y + 26 * u, 6 * u, 2, INK);
}

function iconScales(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  fillRect(x + 21 * u, y + 11 * u, 3 * u, 27 * u, INK);
  fillRect(x + 11 * u, y + 36 * u, 22 * u, 3 * u, INK);
  fillRect(x + 4 * u, y + 10 * u, 36 * u, 3 * u, INK);
  circle(x + 22 * u, y + 11 * u, 3 * u, INK);
  thickLine(x + 8 * u, y + 13 * u, x + 5 * u, y + 21 * u, 2, INK);
  thickLine(x + 36 * u, y + 13 * u, x + 39 * u, y + 21 * u, 2, INK);
  polygon(
    [
      [x + 1 * u, y + 22 * u],
      [x + 14 * u, y + 22 * u],
      [x + 12 * u, y + 30 * u],
      [x + 4 * u, y + 30 * u],
    ],
    INK
  );
  polygon(
    [
      [x + 30 * u, y + 22 * u],
      [x + 43 * u, y + 22 * u],
      [x + 41 * u, y + 30 * u],
      [x + 32 * u, y + 30 * u],
    ],
    INK
  );
}

// parliament: a domed house of representatives, so Oceania politics is not a column
function iconColumn(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  polygon(
    [
      [x + 28 * u, y + 4 * u],
      [x + 46 * u, y + 16 * u],
      [x + 10 * u, y + 16 * u],
    ],
    INK
  );
  fillRect(x + 24 * u, y + 0 * u, 3 * u, 6 * u, ACCENT);
  fillRect(x + 8 * u, y + 17 * u, 40 * u, 3 * u, INK);
  for (let i = 0; i < 4; i++) fillRect(x + 11 * u + i * 9 * u, y + 21 * u, 4 * u, 15 * u, INK);
  fillRect(x + 8 * u, y + 36 * u, 40 * u, 3 * u, INK);
  fillRect(x + 5 * u, y + 40 * u, 46 * u, 3 * u, INK);
}

function iconMissile(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  polygon(
    [
      [x + 22 * u, y + 18 * u],
      [x + 28 * u, y + 3 * u],
      [x + 34 * u, y + 18 * u],
    ],
    INK
  );
  fillRect(x + 22 * u, y + 18 * u, 12 * u, 22 * u, INK);
  polygon(
    [
      [x + 22 * u, y + 32 * u],
      [x + 12 * u, y + 44 * u],
      [x + 22 * u, y + 40 * u],
    ],
    INK
  );
  polygon(
    [
      [x + 34 * u, y + 32 * u],
      [x + 44 * u, y + 44 * u],
      [x + 34 * u, y + 40 * u],
    ],
    INK
  );
  polygon(
    [
      [x + 24 * u, y + 40 * u],
      [x + 32 * u, y + 40 * u],
      [x + 28 * u, y + 48 * u],
    ],
    ACCENT
  );
  fillRect(x + 24 * u, y + 23 * u, 8 * u, 2, PAPER);
}

// quadcopter seen from above: four rotors and a dark body
function iconDrone(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const c = s / 2;
  const arm = 13;
  const pts = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sy] of pts) {
    thickLine(x + c, y + c, x + c + sx * arm, y + c + sy * arm, 3, INK);
    circle(x + c + sx * arm, y + c + sy * arm, 6, MID);
    circle(x + c + sx * arm, y + c + sy * arm, 4, PALE);
    fillRect(x + c + sx * arm - 1, y + c + sy * arm - 1, 2, 2, INK);
  }
  fillRect(x + c - 5, y + c - 4, 10, 9, INK);
  fillRect(x + c - 3, y + c - 2, 6, 3, ACCENT);
}

// oil derrick: the story behind the OPEC pressure
function iconDerrick(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  thickLine(x + 26 * u, y + 5 * u, x + 12 * u, y + 42 * u, 2, INK);
  thickLine(x + 30 * u, y + 5 * u, x + 44 * u, y + 42 * u, 2, INK);
  for (let i = 0; i < 3; i++) {
    const yy = 16 + i * 9;
    thickLine(x + (26 - i * 4.6) * u, y + yy * u, x + (30 + i * 4.6) * u, y + yy * u, 1.6, INK);
  }
  fillRect(x + 24 * u, y + 2 * u, 8 * u, 4 * u, ACCENT);
  fillRect(x + 10 * u, y + 42 * u, 36 * u, 3 * u, INK);
  fillRect(x + 36 * u, y + 32 * u, 6 * u, 6 * u, ACCENT);
}

// container ship, for the lead number badge sit next to
function iconShip(x: number, y: number, s = 44): void {
  iconBase(x, y, s);
  const u = s / 56;
  polygon(
    [
      [x + 4 * u, y + 30 * u],
      [x + 50 * u, y + 30 * u],
      [x + 44 * u, y + 40 * u],
      [x + 10 * u, y + 40 * u],
    ],
    INK
  );
  fillRect(x + 8 * u, y + 24 * u, 26 * u, 6 * u, INK);
  fillRect(x + 36 * u, y + 14 * u, 10 * u, 16 * u, INK);
  fillRect(x + 39 * u, y + 18 * u, 4 * u, 4 * u, PAPER);
  fillRect(x + 26 * u, y + 8 * u, 3 * u, 16 * u, INK);
  dashed(x + 4 * u, y + 45 * u, x + 50 * u, y + 45 * u, 8, 5, 2, ACCENT);
}

// ---------------------------------------------------------------- tiles

const TILE_ICON = 40;
const TILE_GAP = 13; // icon column + gutter before the text column

function tileTextW(width: number): number {
  return width - TILE_ICON - TILE_GAP;
}

function measureTile(s: Detailed, width: number): number {
  const textW = tileTextW(width);
  const hl = wrapText(s.headline, textW, 3, 1);
  const dl = wrapText(s.deck, textW, 2, 1).slice(0, 2);
  return 17 + 4 + Math.max(TILE_ICON, Math.min(hl.length, 2) * 21) + 4 + dl.length * 15;
}

function drawTile(s: Detailed, x: number, y: number, width: number, height: number): void {
  // row 1: number badge, kicker, attribution - the cross-reference anchor
  fillRect(x, y, 18, 17, INK);
  textCentered(String(s.n), x + 9, y + 1, 1, PAPER, 1, true);
  const kick = `${s.place} \u00b7 ${s.topic}`;
  const kickMax = width - 24 - 148;
  if (textWidth(kick, 2, 1) > kickMax) auditWarnings.push(`tile ${s.n} kicker too wide: ${kick}`);
  label(kick, x + 24, y + 2, kickMax, 2, ACCENT, 1, true);
  const attrib = `${s.source} \u00b7 ${s.status}`;
  if (textWidth(attrib, 1, 1) > 140) auditWarnings.push(`tile ${s.n} attribution too wide: ${attrib}`);
  labelRight(attrib, x + width, y + 5, 140, 1, s.status === "CLAIM" ? ACCENT : MID, 1, s.status === "CLAIM");

  const tx = x + TILE_ICON + TILE_GAP;
  const textW = tileTextW(width);
  const hlAll = wrapText(s.headline, textW, 3, 1);
  const hl = hlAll.slice(0, 2);
  if (hlAll.length > 2) auditWarnings.push(`tile ${s.n} headline truncated: ${s.headline}`);
  let hy = y + 21;
  s.icon(x, hy + 1, TILE_ICON);
  for (const line of hl) {
    label(line, tx, hy, textW, 3, INK, 1, true);
    hy += 21;
  }
  const all = wrapText(s.deck, textW, 2, 1);
  const dl = all.slice(0, 2);
  if (all.length > 2) auditWarnings.push(`tile ${s.n} deck truncated: ${s.deck}`);
  let dy = hy + 4;
  for (const line of dl) {
    label(line, tx, dy, textW, 2, MID, 1);
    dy += 15;
  }
  if (dy > y + height + 2) auditWarnings.push(`tile ${s.n} overflow ${dy - y}/${height}`);
  // hairline under the tile keeps the grid legible without boxing every story in
  fillRect(x, y + height, width, 1, PALE);
}

function drawTiles(top: number, bottom: number): number {
  const M = 32;
  const colW = 468;
  const colX = [M, M + 492];
  const rows = [TILES.slice(0, 2), TILES.slice(2, 4), TILES.slice(4, 6)];
  const heights = rows.map((r) => Math.max(...r.map((s) => measureTile(s, colW))));
  const need = heights.reduce((a, b) => a + b, 0);
  const slack = bottom - top - need;
  const gap = Math.max(6, slack / (rows.length + 1));

  const boxes: number[][] = [];
  let y = top + gap * 0.4;
  rows.forEach((row, i) => {
    const h = heights[i];
    row.forEach((s, c) => {
      drawTile(s, colX[c], y, colW, h);
      boxes.push([s.n, colX[c], y, colW, h]);
    });
    y += h + gap;
  });
  if (process.env.DEBUG_LAYOUT) console.error("BOXES " + JSON.stringify(boxes));
  return y - gap;
}

// ---------------------------------------------------------------- map

// Coarse land blocks in lon/lat. Deliberately schematic: a locator strip, not an atlas.
const LAND_BLOCKS: number[][][] = [
  // North America
  [
    [-168, 65], [-150, 70], [-130, 70], [-110, 72], [-92, 73], [-78, 70], [-64, 60], [-56, 50],
    [-66, 45], [-70, 42], [-76, 35], [-81, 26], [-90, 29], [-97, 26], [-105, 22], [-112, 29],
    [-118, 34], [-124, 40], [-128, 50], [-140, 58], [-155, 58],
  ],
  // Central and South America
  [
    [-86, 15], [-78, 9], [-70, 12], [-60, 10], [-52, 5], [-44, -2], [-36, -6], [-38, -15],
    [-42, -23], [-50, -30], [-58, -38], [-66, -45], [-72, -52], [-74, -44], [-72, -32],
    [-70, -18], [-78, -6], [-81, 4],
  ],
  // Greenland
  [[-45, 60], [-30, 68], [-20, 72], [-30, 78], [-50, 78], [-58, 72], [-55, 64]],
  // Africa
  [
    [-17, 14], [-8, 5], [5, 4], [9, -1], [9, -8], [13, -17], [16, -28], [20, -35], [27, -33],
    [33, -26], [36, -18], [40, -12], [41, -2], [44, 3], [51, 12], [43, 12], [37, 15], [33, 22],
    [34, 31], [28, 36], [16, 38], [4, 36], [-8, 33], [-16, 22],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 44], [3, 43], [8, 44], [13, 45], [18, 42], [24, 40], [28, 41],
    [36, 42], [44, 45], [50, 48], [56, 52], [60, 58], [55, 64], [42, 68], [30, 70], [22, 68],
    [14, 64], [8, 58], [2, 55], [-3, 50], [-6, 44],
  ],
  // Asia
  [
    [44, 45], [52, 50], [60, 55], [68, 60], [80, 66], [95, 70], [110, 73], [128, 72], [145, 70],
    [165, 66], [172, 62], [160, 60], [150, 55], [142, 50], [132, 43], [128, 36], [122, 30],
    [120, 22], [110, 20], [104, 10], [100, 5], [96, 8], [92, 20], [86, 21], [78, 9], [72, 20],
    [64, 24], [57, 25], [50, 30], [45, 38],
  ],
  // Australia
  [
    [113, -22], [118, -18], [124, -14], [130, -11], [137, -12], [142, -11], [146, -17],
    [151, -23], [153, -28], [150, -36], [143, -38], [135, -34], [128, -32], [118, -34], [114, -29],
  ],
  // New Zealand
  [[166, -46], [172, -44], [175, -40], [178, -37], [176, -36], [172, -40], [168, -43]],
  // Indonesia
  [[95, 5], [105, 0], [115, -2], [120, -5], [128, -8], [135, -4], [130, 2], [120, 4], [110, 2], [100, 6]],
  // Japan
  [[130, 32], [135, 35], [141, 40], [145, 44], [142, 40], [138, 36], [134, 33]],
  // Madagascar
  [[43, -12], [50, -15], [48, -25], [44, -25], [43, -17]],
  // British Isles
  [[-6, 50], [-3, 54], [-2, 58], [-5, 58], [-6, 54]],
];

function drawMap(bx: number, by: number, bw: number, bh: number): void {
  const lonToX = (lon: number) => bx + ((lon + 180) / 360) * bw;
  const latToY = (lat: number) => by + ((76 - lat) / 132) * bh;

  fillRect(bx, by, bw, bh, WHITE);

  // graticule every 30 degrees
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = Math.round(lonToX(lon));
    for (let y = by; y < by + bh; y += 4) fillRect(x, y, 1, 2, DOT);
  }
  for (let lat = 60; lat >= -60; lat -= 30) {
    const y = Math.round(latToY(lat));
    for (let x = bx; x < bx + bw; x += 4) fillRect(x, y, 2, 1, DOT);
  }
  // equator and prime meridian read stronger than the rest of the grid
  for (let x = bx; x < bx + bw; x += 6) fillRect(x, Math.round(latToY(0)), 3, 1, PALE);
  for (let y = by; y < by + bh; y += 6) fillRect(Math.round(lonToX(0)), y, 1, 3, PALE);

  for (const block of LAND_BLOCKS) {
    polygon(
      block.map(([lon, lat]) => [Math.round(lonToX(lon)), Math.round(latToY(lat))]),
      LAND
    );
  }
  rectOutline(bx - 2, by - 2, bw + 4, bh + 4, 2, INK);

  // briefs first, as small crosses, so numbered pins always sit on top
  for (const b of BRIEFS) {
    const x = Math.round(lonToX(b.pin[0]));
    const y = Math.round(latToY(b.pin[1]));
    fillRect(x - 3, y, 7, 1, MID);
    fillRect(x, y - 3, 1, 7, MID);
  }

  // numbered pins for the paged stories
  for (const s of [LEAD, ...TILES]) {
    const x = Math.round(lonToX(s.pin[0]));
    const y = Math.round(latToY(s.pin[1]));
    circle(x, y, 5, PAPER);
    circle(x, y, 4, ACCENT);
    circle(x, y, 2, PAPER);
    const txt = String(s.n);
    const tw = textWidth(txt, 1, 1);
    const lx = Math.max(bx + 2, Math.min(bx + bw - tw - 5, x + s.pinOff[0]));
    const ly = Math.max(by + 1, Math.min(by + bh - 13, y + s.pinOff[1]));
    fillRect(lx - 2, ly - 2, tw + 3, 11, PAPER);
    drawText(txt, lx, ly, 1, INK, 1, true);
    fillRect(lx - 2, ly - 2, 1, 11, ACCENT);
  }
}

// ---------------------------------------------------------------- bottom blocks

function drawNumbersBox(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, PALE);
  rectOutline(x, y, w, h, 3, INK);
  fillRect(x + 3, y + 3, w - 6, 1, INK);

  label("THE DAY IN NUMBERS", x + 10, y + 7, w - 20, 2, INK, 1, true);
  fillRect(x + 10, y + 23, w - 20, 2, INK);

  const stats: [string, string][] = [
    [String(storyCount), "STORIES PAGED"],
    [String(regionCounts.length), "REGIONS COVERED"],
    [String(sourceCount), "NEWS SOURCES"],
    [String(claimCount), "CLAIMS FLAGGED"],
  ];
  const colW = Math.floor((w - 26) / 2);
  stats.forEach(([num, cap], i) => {
    const sx = x + 11 + (i % 2) * colW;
    const sy = y + 27 + Math.floor(i / 2) * 31;
    drawText(num, sx, sy, 3, ACCENT, 1, true);
    label(cap, sx, sy + 23, colW - 8, 1, MID, 0);
  });
}

function drawBriefs(x: number, y: number, w: number, h: number): void {
  const cols = 3;
  const colW = Math.floor((w - 2 * 6) / cols);
  const perCol = Math.ceil(BRIEFS.length / cols);

  label(`MINUTE BRIEFS \u00b7 ${BRIEFS.length} MORE STORIES OF THE DAY`, x, y, w, 2, INK, 1, true);
  labelRight("NUMBER = STORY NUMBER \u00b7 RED BAR = CLAIM", x + w, y + 4, 420, 1, MID, 1);
  fillRect(x, y + 17, w, 2, INK);

  BRIEFS.forEach((b, i) => {
    const c = Math.floor(i / perCol);
    const r = i % perCol;
    const cx = x + c * (colW + 6);
    const cy = y + 20 + r * 12;
    const num = String(b.n).padStart(2, "0");
    drawText(num, cx, cy, 1, ACCENT, 1, true);
    const head = b.text;
    const wide = textWidth(head, 1, 0);
    label(head, cx + 16, cy, colW - 16 - textWidth(` ${b.source}`, 1, 0) - 3, 1, INK, 0);
    // source sits flush right, in grey, so the eye can scan the wires
    labelRight(b.source, cx + colW, cy, 60, 1, b.status === "CLAIM" ? ACCENT : MID, 0, b.status === "CLAIM");
    if (wide > colW - 40) auditWarnings.push(`brief ${b.n} long: ${head}`);
  });
  void h;
}

function drawFooter(y: number): void {
  const M = 32;
  fillRect(M, y, 960, 3, INK);
  label(
    "DATE CHECK: EVERY ITEM HAPPENED, OR WAS FIRST REPORTED, ON FRIDAY 27 NOVEMBER 2026, UTC 00:00-23:59.",
    M,
    y + 9,
    700,
    1,
    MID,
    1
  );
  labelRight("DRAWN IN CODE \u00b7 NO PHOTOGRAPHS, NO WIRE IMAGES", 992, y + 9, 340, 1, MID, 1);
  labelRight(
    `SOURCES: ${[...new Set(ALL_STORIES.map((s) => s.source))].join(", ").toUpperCase()}`,
    992,
    y + 19,
    960,
    1,
    MID,
    1
  );
}

// ---------------------------------------------------------------- PNG

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function be32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(type.length);
  for (let i = 0; i < type.length; i++) typeBytes[i] = type.charCodeAt(i);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const out = new Uint8Array(12 + data.length);
  out.set(be32(data.length), 0);
  out.set(body, 4);
  const crc = crc32(body);
  out.set(be32(crc), 8 + data.length);
  return out;
}

function encodePNG(): Uint8Array {
  const ihdr = new Uint8Array(13);
  ihdr.set(be32(W), 0);
  ihdr.set(be32(H), 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = W * 3;
  const raw = new Uint8Array(H * (stride + 1));
  for (let y = 0; y < H; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(px.subarray(y * stride, y * stride + stride), y * (stride + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", new Uint8Array(0)),
  ];
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------------------------------------------------------------- main

function main(): void {
  paperTexture();

  const marks: [string, number][] = [];
  const mast = drawMasthead();
  marks.push(["masthead", mast]);

  const tally = drawTally(mast + 4);
  marks.push(["tally", tally]);

  const lead = drawLead(tally + 8);
  marks.push(["lead", lead]);

  const timeline = drawTimeline(lead + 8);
  marks.push(["timeline", timeline]);

  // bottom stack is laid out from the foot of the page so the grid never drifts
  const perCol = Math.ceil(BRIEFS.length / 3);
  const footerTop = H - 36;
  const briefsH = 23 + perCol * 12;
  const briefsTop = footerTop - 9 - briefsH;
  const mapH = 92;
  const boxH = 92;
  const mapTop = briefsTop - 6 - boxH - 16;
  marks.push(["map", mapTop]);
  marks.push(["briefs", briefsTop]);

  const tiles = drawTiles(timeline + 8, mapTop - 8);
  marks.push(["tiles", tiles]);

  label("WHERE IT HAPPENED", 32, mapTop, 300, 2, INK, 1, true);
  labelRight("PIN N = STORY N \u00b7 + = ONE OF THE BRIEFS \u00b7 30\u00b0 GRID", 992, mapTop + 3, 640, 1, MID, 1);
  drawMap(32, mapTop + 16, 608, mapH);

  drawNumbersBox(656, mapTop + 16, 336, boxH);

  drawBriefs(32, briefsTop, 960, briefsH);
  drawFooter(footerTop);

  for (const [name, v] of marks) process.stdout.write(`${name} ends ${Math.round(v)}\n`);
  if (tiles > mapTop - 2) process.stderr.write(`layout overflow: tiles end ${Math.round(tiles)} > ${mapTop - 6}\n`);
  for (const w of auditWarnings) process.stderr.write(`audit: ${w}\n`);

  const png = encodePNG();
  const dir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "entry.png"), png);
  process.stdout.write(`wrote ${png.length} bytes, tiles end ${Math.round(tiles)}\n`);
}

main();
