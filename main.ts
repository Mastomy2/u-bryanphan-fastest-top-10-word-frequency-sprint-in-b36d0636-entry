import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fastest top-10 word frequency (least CPU wins).
// Strategy, from local benchmarks against latin1+Map / split / regex-match /
// numeric-packed Map variants on practice-sized and synthetic hidden-like
// inputs (short words, many distinct, prose, few distinct, long words):
//  - Words of 1-3 letters are counted in a direct base-27 array (no hashing,
//    no string allocation); the first three bytes are unrolled so short
//    words never pay for hashing at all.
//  - Longer words go into a custom open-addressing table over the raw bytes:
//    djb2-xor hash accumulated during the single scan, exact byte comparison
//    on a hash+length match (native Buffer.compare for long words), so hash
//    collisions can never merge different words. The table is allocated
//    lazily, so an all-short-words input never pays for it.
//  - Selection first finds the 10th-largest count (numeric pass only), then
//    materializes strings only for words at or above that threshold, with a
//    byte-wise pre-check for tied words.

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

const shortC = new Int32Array(19683); // 27^3, codes for 1-3 letter words

let cap = 0;
let starts = null;
let lens = null;
let counts = null;
let hashes = null;
let mask = 0;
let used = 0;
const usedSlots = [];

function initTable() {
  cap = 32768;
  while (cap < n / 9) cap <<= 1;
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Uint32Array(cap);
  mask = cap - 1;
}

function grow() {
  const os = starts, ol = lens, oc = counts, oh = hashes;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Uint32Array(cap);
  usedSlots.length = 0;
  for (let j = 0; j < os.length; j++) {
    if (!oc[j]) continue;
    let h = oh[j] & mask;
    while (counts[h]) h = (h + 1) & mask;
    starts[h] = os[j];
    lens[h] = ol[j];
    counts[h] = oc[j];
    hashes[h] = oh[j];
    usedSlots.push(h);
  }
}

function insert(h, len, st, end) {
  if (!starts) initTable();
  const hu = (h ^ (h >>> 16)) >>> 0;
  let slot = hu & mask;
  while (true) {
    if (!counts[slot]) {
      starts[slot] = st;
      lens[slot] = len;
      counts[slot] = 1;
      hashes[slot] = hu;
      used++;
      usedSlots.push(slot);
      if (used * 10 > cap * 7) grow();
      return;
    }
    if (hashes[slot] === hu && lens[slot] === len) {
      const s0 = starts[slot];
      let eq;
      if (len > 32) {
        eq = buf.compare(buf, st, end, s0, s0 + len) === 0;
      } else {
        eq = true;
        for (let j = 0; j < len; j++) {
          if (buf[s0 + j] !== buf[st + j]) { eq = false; break; }
        }
      }
      if (eq) { counts[slot]++; return; }
    }
    slot = (slot + 1) & mask;
  }
}

let i = 0;
while (i < n) {
  const c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const st = i;
  const c1 = st + 1 < n ? buf[st + 1] : 0;
  if (c1 < 97 || c1 > 122) { shortC[c - 96]++; i = st + 1; continue; }
  const c2 = st + 2 < n ? buf[st + 2] : 0;
  if (c2 < 97 || c2 > 122) { shortC[(c - 96) * 27 + (c1 - 96)]++; i = st + 2; continue; }
  const c3 = st + 3 < n ? buf[st + 3] : 0;
  if (c3 < 97 || c3 > 122) {
    shortC[((c - 96) * 27 + (c1 - 96)) * 27 + (c2 - 96)]++;
    i = st + 3;
    continue;
  }
  let h = 5381;
  h = ((h << 5) + h) ^ c;
  h = ((h << 5) + h) ^ c1;
  h = ((h << 5) + h) ^ c2;
  i = st + 3;
  let d;
  while (i < n) {
    d = buf[i];
    if (d < 97 || d > 122) break;
    h = ((h << 5) + h) ^ d;
    i++;
  }
  insert(h, i - st, st, i);
}

function decode(code) {
  let s = '';
  while (code > 0) {
    const r = code % 27;
    s = String.fromCharCode(96 + r) + s;
    code = (code - r) / 27;
  }
  return s;
}

// Numeric pass: distinct count and the ten largest counts.
const topCounts = [];
let distinct = 0;
function feedCount(c) {
  distinct++;
  if (topCounts.length < 10) {
    topCounts.push(c);
    if (topCounts.length === 10) topCounts.sort((a, b) => b - a);
    return;
  }
  if (c > topCounts[9]) {
    let j = 8;
    while (j >= 0 && topCounts[j] < c) { topCounts[j + 1] = topCounts[j]; j--; }
    topCounts[j + 1] = c;
  }
}
for (let code = 1; code < 19683; code++) {
  const c = shortC[code];
  if (c) feedCount(c);
}
for (let u = 0; u < usedSlots.length; u++) feedCount(counts[usedSlots[u]]);

const top = []; // [word, count], count desc then word asc
function consider(w, c) {
  if (top.length === 10) {
    const l = top[9];
    if (c < l[1] || (c === l[1] && w > l[0])) return;
  }
  let j = top.length - 1;
  while (j >= 0 && (top[j][1] < c || (top[j][1] === c && top[j][0] > w))) j--;
  top.splice(j + 1, 0, [w, c]);
  if (top.length > 10) top.length = 10;
}

if (distinct <= 10) {
  for (let code = 1; code < 19683; code++) {
    const c = shortC[code];
    if (c) consider(decode(code), c);
  }
  for (let u = 0; u < usedSlots.length; u++) {
    const j = usedSlots[u];
    consider(buf.toString('latin1', starts[j], starts[j] + lens[j]), counts[j]);
  }
} else {
  const T = topCounts[9];
  for (let code = 1; code < 19683; code++) {
    const c = shortC[code];
    if (c >= T) consider(decode(code), c);
  }
  for (let u = 0; u < usedSlots.length; u++) {
    const j = usedSlots[u];
    const c = counts[j];
    if (c < T) continue;
    if (c === T && top.length === 10 && top[9][1] === T) {
      // Byte-wise pre-check against the current 10th word before allocating.
      const worst = top[9][0];
      const s0 = starts[j];
      const len = lens[j];
      const wl = worst.length;
      const m = len < wl ? len : wl;
      let cmp = 0;
      for (let x = 0; x < m; x++) {
        const d = buf[s0 + x] - worst.charCodeAt(x);
        if (d) { cmp = d; break; }
      }
      if (!cmp) cmp = len - wl;
      if (cmp >= 0) continue;
    }
    consider(buf.toString('latin1', starts[j], starts[j] + lens[j]), c);
  }
}

let out = '';
for (let j = 0; j < top.length; j++) out += top[j][0] + ' ' + top[j][1] + '\n';
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);
