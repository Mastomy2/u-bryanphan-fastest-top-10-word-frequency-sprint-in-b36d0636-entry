# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Mastomy2/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Mastomy2/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636): read the text in `/input/<id>.in` (lowercase words a-z separated by whitespace) and write the ten most frequent words to `/output/<id>.out` as `<word> <count>`, count descending then word ascending. Least CPU time wins.

## Approach

`main.ts` (plain JavaScript, Node 22 standard library only) makes one pass over the raw bytes:

- Words of 1-3 letters are counted in a direct base-27 array — no hashing, no string allocation; the first three bytes are unrolled so short words never pay for hashing.
- Longer words go into a custom open-addressing hash table over the bytes (djb2-xor accumulated during the scan), with exact byte comparison on every hash+length match — native `Buffer.compare` for long words — so hash collisions can never merge different words. The table is allocated lazily, so an all-short-words input never pays for it.
- Selection finds the 10th-largest count with a numeric-only pass, then materializes strings only for words at or above that threshold, byte-checking tied words before allocating.

Chosen by local benchmarks against latin1+Map, split/regex-match, and numeric-packed-Map variants on the practice example plus synthetic hidden-like inputs (1-2 letter words, 38k/88k distinct, prose frequencies, few distinct, long shared-prefix words); the hybrid was fastest overall, roughly 2-3x the latin1+Map reference shape on this machine.

## Run

```sh
node main.ts   # reads /input/<id>.in, writes /output/<id>.out
```
