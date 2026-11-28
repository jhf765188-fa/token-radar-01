# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar (model radar-5) ranks 198 pre-token protocols from the sealed DefiLlama snapshot by implied value: every protocol is priced from the snapshot's own evidence — the median market-cap/TVL multiple of tokenised protocols in the same category (computed at run time, shrunk toward the global median), with each adjustment term (the category anchor, growth, maturity, breadth, category risk) kept or dropped by held-out validation on the snapshot's own 128 priced peers: leave-one-out and walk-forward (older-listed half fits, newer-listed half tests), both error multiples printed on the board. On this snapshot the category peer multiple and maturity survived both runs (board model: leave-one-out x6.22, walk-forward x6.79); growth, breadth and category risk were dropped, so their multipliers are 1. Each row also carries a peer-dispersion range and the peer set behind its multiple, fitted launch odds by age band (estimates, scored held-out with a Brier score of 0.2131 against the base rate's 0.2476), an expected value at those odds, and a farm plan that ends in a net $/hour verdict (FARM / THIN / SKIP) with itemised per-chain gas and the deposit that flips the row to FARM. The cover prints the full accounting — 758 / 758 protocols: 198 ranked, 416 already tokenised in the reference lane, 144 pre-token products excluded by the watchlist's own product rule — and a self-check that re-derives rows in the browser. The dashboard is fully static (no network), sortable (including by odds, expected value and $/hour) and filterable (including by verdict), with a per-protocol detail view that recomputes the implied value on the page and shows it matching the board.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jrncpfs7&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
