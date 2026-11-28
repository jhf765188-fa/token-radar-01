# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar (model radar-6) ranks 198 pre-token protocols from the sealed DefiLlama snapshot by implied value: every protocol is priced from the snapshot's own evidence — the market-cap/TVL multiple of tokenised protocols in the same category (computed at run time, shrunk toward the global figure), with each adjustment term (the category anchor, growth, maturity, breadth, category risk) kept or dropped by held-out validation on the snapshot's own 128 priced peers: leave-one-out and walk-forward (older-listed half fits, newer-listed half tests), both error multiples printed on the board. On this snapshot the category peer multiple and maturity survived both runs; growth, breadth and category risk were dropped, so their multipliers are 1. Radar-6 gates the centre itself the same way: the plain median, a winsorised mean and a Huber location on log ratios were each scored on the same two runs with the surviving terms, and the Huber centre beat the median on both (leave-one-out x5.80 against x6.22, walk-forward x6.44 against x6.79), so this board's multiples are Huber-centred and its model scores x5.80 / x6.44; the winsorised mean (x6.56 / x6.98) was rejected and is printed with the numbers that rejected it. The board also states its ranges' measured worth: held-out, 38.3% of the priced peers' actual market caps fell inside the range the board would have shown them. Each row carries a peer-dispersion range and the peer table behind its multiple (every priced peer's own TVL, market cap and multiple, auditable end to end), fitted launch odds by age band (estimates, scored held-out with a Brier score of 0.2131 against the base rate's 0.2476), an expected value at those odds, and a farm plan that ends in a net $/hour verdict (FARM / THIN / SKIP) with itemised per-chain gas and the deposit that flips the row to FARM. The cover prints the full accounting — 758 / 758 protocols: 198 ranked, 416 already tokenised in the reference lane, 144 pre-token products excluded by the watchlist's own product rule — and a self-check that re-derives all 198 rows in the browser (198 of 198 implied values and 198 of 198 expected values match board.json exactly). The dashboard is fully static (no network), sortable (including by odds, expected value and $/hour) and filterable (including by verdict), with a two-protocol compare view, a one-click CSV export of the whole board, and a per-protocol detail view that recomputes the implied value on the page and shows it matching the board.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jrncpfs7&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
