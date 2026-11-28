# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jhf765188-fa/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar (model radar-2) ranks 198 pre-token protocols from the sealed DefiLlama snapshot by implied value: every protocol is priced from the snapshot's own evidence — the median market-cap/TVL multiple of tokenised protocols in the same category (computed at run time, shrunk toward the global median), adjusted for 7-day TVL growth, years tracked with no token recorded, chain breadth and a category risk discount — with a separate confidence grade for evidence thickness and a concrete farm plan (action, cost, time) for every row. All 40 watchlist protocols are covered, wrapped or staked products of traded tokens are excluded by the watchlist's own product rule, and live-token protocols are shown apart as the measuring stick. The dashboard is fully static (no network), sortable and filterable, with a per-protocol detail view that recomputes the implied value on the page and shows it matching the board.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jrncpfs7&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
