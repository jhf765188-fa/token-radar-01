// The token radar's model (radar-6): one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and ranks the
// full census of rankable pre-token protocols the snapshot carries: every protocol that records no
// token (no market cap, no CoinGecko id, no symbol) and is not a product of a token that already
// trades. The product exclusions are the house's own watchlist rule applied board-wide: no Bridge,
// Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX category, no name with a
// whole word wrapped, staked or staking, no name beginning with an exchange's name and no versioned
// pool of another protocol — so WBTC, Binance staked ETH and USDT0, which DefiLlama records with no
// token of their own, never pose as launches. The snapshot's live-token protocols are kept apart and
// shown at the market's own values; they are never mixed into the ranked board, but they are the
// board's measuring stick.
//
// Implied value follows only from the snapshot's own figures, in six stated steps:
//
//   1. Peer anchor. For each category, take the tokenised protocols in this same snapshot and their
//      market-cap / TVL ratios (each ratio clamped to [0.02, 2.5] so one outlier cannot rule a
//      category). The category multiple is the median of those ratios, shrunk toward the global
//      median with a prior weight of 4 peers, so a category with two peers leans on the market and
//      a category with fifteen stands on its own. A category with no tokenised peer uses the global
//      median. Nothing is hardcoded per protocol: the multiples are computed from the snapshot on
//      every run, and each row carries its peer count so a reader can see how thick the ice is.
//   2. Peer dispersion range. The same clamped peer ratios also give each category a 25th and a
//      75th percentile (linear interpolation between closest ranks), each shrunk toward the
//      global 25th / 75th percentile with the same prior weight of 4 peers, geometrically, exactly
//      like the median. A row's range is its TVL times the shrunk p25 (low) or p75 (high) multiple
//      times the row's other multipliers — growth, maturity, breadth and risk held
//      fixed — rounded like the implied value, with low <= implied <= high enforced. The range is
//      the honest width of the peer evidence: a category whose tokenised peers cluster tightly
//      brackets its pre-token rows tightly, and a scattered category admits a wide one. A category
//      with no tokenised peer uses the global p25 / p75.
//   3. Growth. growthMult = 1 + clamp(change_7d, -40, 60) / 100 x 0.6. An unreported change is
//      neutral (multiplier 1) and lowers the row's confidence instead of inventing momentum.
//   4. Maturity. maturityMult = 0.70 + min(age_days, 1095) / 1095 x 0.30: a protocol that has run
//      for years with no token has proved demand a young one has not. Unknown age counts as 365
//      days and lowers confidence.
//   5. Breadth. breadthMult = 1 + 0.04 x (min(chains, 5) - 1): each extra chain up to five is a
//      small, capped premium for distribution already built.
//   6. Category risk. Bridges, leveraged and derivatives categories are discounted (0.82-0.90) for
//      exploit and liquidation risk a plain TVL figure hides; an uncategorised protocol gets 0.95.
//
//   implied = max(1, round(tvl_usd x peer x growth x maturity x breadth x risk))
//   range   = round(tvl_usd x shrunk peer p25 / p75 x growth x maturity x breadth x risk)
//
// Two further figures are computed for every row, stored on it and shown in its detail view as
// context, but neither multiplies the implied value or its range: the category momentum (the
// median change_7d across every protocol in the row's category that reports one, tokenised and
// pre-token alike, stated as the multiplier 1 + clamp(median, -20, 20) / 100 x 0.3 it would be,
// and neutral unless at least 3 report) and the growth depth factor (1.0 at TVL >= $500M, 0.75
// at >= $50M, 0.5 below). Radar-3 let both figures into the value for one version; radar-4
// restored radar-2's headline formula exactly and kept the two as context, where they inform
// the reader without moving the number. Radar-5 keeps them as context still.
//
// Radar-5 adds three fitted layers on top of that formula, each computed from the snapshot at
// build time and each printed on the board:
//
//   7. Held-out validation. The value model is refitted on the snapshot's own priced peers
//      (protocols that record a market cap) and tested two ways: leave-one-out (each peer
//      predicted from a peer table fitted without it) and walk-forward (the peer table fitted
//      on the older-listed half of the dated peers, tested on the newer-listed half, ordered
//      by the listed_at date the snapshot records). The error multiple of a run is the
//      geometric mean of max(predicted / actual, actual / predicted) across its test peers.
//      Each adjustment term — the category peer multiple (against a global-only multiple),
//      growth, maturity, breadth and category risk — is then ablated in turn: a term is
//      dropped only when both runs independently prefer the model without it, because at
//      these peer counts a single run's preference is noise. The board is built with the
//      surviving terms, and both error multiples and every keep/drop verdict are printed
//      on the board, so the formula a reader sees is the one the snapshot's own record
//      voted for.
//   8. Launch odds (estimates). For each age band the snapshot supports, the share of
//      protocols that record a token, shrunk toward the snapshot's overall tokenised share
//      with a prior weight of 24 protocols. A row's odds are its age band's shrunk share —
//      a same-age track-record frequency from this one snapshot, labelled an estimate
//      everywhere it appears, not a launch forecast. The estimator is itself scored
//      held-out: fitted on alternating halves of the snapshot (by slug order), its Brier
//      score for predicting which protocols record a token is printed beside the base-rate
//      forecaster's. Expected value = implied value x odds is a separate column; the board
//      still ranks by implied value.
//   9. Farm verdicts. Each plan ends in a net $/hour call — FARM, THIN or SKIP — from stated
//      constants: an early-user pool of 8% of implied value, one genuine wallet's share of
//      that pool at 1 in 10,000, the plan's own itemised gas at the high end of its chain
//      band, the plan's active minutes (the hold is time locked, not time worked, and is
//      counted separately), and a $25/hour benchmark. The detail view shows the arithmetic
//      and the deposit at which the row would flip to FARM, with the reward assumed to
//      scale with deposit up to 4x the plan's own deposit.
//
// Radar-6 deepens the same three layers without moving their rules:
//
//   10. Robust centre, gated. Step 1's centre is a choice, not a given: three estimators of a
//       category's centre multiple — the plain median radar-5 shipped, a winsorised mean
//       (ratios winsorised at the list's own 10th-90th percentile, then averaged) and a Huber
//       location on log ratios (iteratively reweighted, MAD-scaled) — are each run through
//       the same two held-out runs as step 7, with the board's surviving terms. A robust
//       variant replaces the median only when it beats the median on BOTH runs; if both
//       qualify, the one with the lower combined error is adopted. The 25th-75th percentile
//       range of step 2 is not an estimator candidate and never changes. Every candidate's
//       two error multiples and the adopt/reject verdict are printed on the board, so a
//       rejected robust fit is shown with its numbers, not silently skipped.
//   11. Range coverage, measured. The board also prints what its ranges are worth: in the
//       leave-one-out run, the share of held-out priced peers whose actual market cap fell
//       inside the range the board would have shown them (their category's shrunk
//       25th-75th percentiles, fitted without them, run through their own multipliers).
//       A range that claims to bracket peer evidence is itself held to the peer record.
//
// Every multiplier a row uses is stored on the row, rounded to 4 decimals, and the implied value is
// computed from those rounded multipliers, so the dashboard recomputes the exact board number from
// the row's own figures. Confidence is a separate, stated score (TVL depth, known age, long record,
// reported growth, peer thickness, chain breadth): it never moves the value, it tells the reader
// how much of the number is evidence and how much is the model's prior. Radar-3 counts one more
// item of evidence than radar-2 did: a category momentum backed by at least three reporters in
// the snapshot, so the score now runs 0-8 (tiers unchanged: high at 5+, medium at 3-4). No
// protocol name is ever special-cased: the same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  ratio_floor: number;
  ratio_cap: number;
  peer_prior_weight: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_per_chain: number;
  breadth_max_chains: number;
  momentum_weight: number;
  momentum_clamp: number;
  momentum_min_reporters: number;
  depth_full_usd: number;
  depth_mid_usd: number;
  depth_full_factor: number;
  depth_mid_factor: number;
  depth_low_factor: number;
}

export const MODEL: ModelConstants = {
  ratio_floor: 0.02,
  ratio_cap: 2.5,
  peer_prior_weight: 4,
  growth_weight: 0.6,
  growth_floor: -40,
  growth_cap: 60,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_per_chain: 0.04,
  breadth_max_chains: 5,
  momentum_weight: 0.3,
  momentum_clamp: 20,
  momentum_min_reporters: 3,
  depth_full_usd: 500_000_000,
  depth_mid_usd: 50_000_000,
  depth_full_factor: 1,
  depth_mid_factor: 0.75,
  depth_low_factor: 0.5,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-7';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 30;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export type Confidence = 'high' | 'medium' | 'low';

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  range_low_usd: number;
  range_high_usd: number;
  confidence: Confidence;
  confidence_score: number;
  thesis: string;
  launch_odds: number;
  odds_band: string;
  expected_value_usd: number;
  farm_capital_usd: number;
  farm_reward_usd: number;
  farm_gas_low_usd: number;
  farm_gas_high_usd: number;
  farm_net_usd: number;
  farm_usd_per_hour: number;
  farm_verdict: FarmVerdict;
  farm_flip_deposit_usd: number | null;
  model: {
    peer_multiple: number;
    peer_count: number;
    global_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    depth_factor: number;
    category_momentum_pct: number;
    momentum_multiplier: number;
    momentum_reporters: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    risk_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: every figure the page needs to show and recompute the value. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  range_low_usd: number;
  range_high_usd: number;
  confidence: Confidence;
  confidence_score: number;
  thesis: string;
  launch_odds: number;
  odds_band: string;
  expected_value_usd: number;
  peer_names: string[];
  farm_capital_usd: number;
  farm_reward_usd: number;
  farm_gas_low_usd: number;
  farm_gas_high_usd: number;
  farm_net_usd: number;
  farm_usd_per_hour: number;
  farm_verdict: FarmVerdict;
  farm_flip_deposit_usd: number | null;
  peer_multiple: number;
  peer_count: number;
  global_multiple: number;
  growth_multiplier: number;
  depth_factor: number;
  category_momentum_pct: number;
  momentum_multiplier: number;
  momentum_reporters: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  risk_multiplier: number;
  farm_steps: string[];
  farm_cost_low_usd: number;
  farm_cost_high_usd: number;
  farm_active_minutes: number;
  farm_hold_days: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_multiple: number;
  peer_protocols: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  validation: ValidationResult;
  estimator: EstimatorResult;
  peer_figures: { global: PeerFigure[]; by_category: Record<string, PeerFigure[]> };
  odds: OddsModel;
  accounting: Accounting;
  farm_constants: typeof FARM_CONSTANTS;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list, computed on a sorted copy so the input order never matters. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The q-th percentile of a non-empty list, by linear interpolation between closest ranks. */
function percentile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 1) return s[0]!;
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo]!;
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

/**
 * Which of the model's adjustment terms are switched on. Radar-5 does not fix this by hand:
 * the held-out validation below fits the full term set and each one-term ablation on the
 * snapshot's priced peers and keeps a term only when removing it fails to lower the average
 * held-out log error. The board is then built with the surviving set.
 */
export interface ModelTerms {
  peer: boolean;
  growth: boolean;
  maturity: boolean;
  breadth: boolean;
  risk: boolean;
}

/** Every term on: the starting point the validation ablates from. */
export const ALL_TERMS: ModelTerms = { peer: true, growth: true, maturity: true, breadth: true, risk: true };

/** A protocol counts as a priced peer when it records a market cap and a positive TVL. */
export function isPricedPeer(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** The candidate centre estimators for a peer list's multiple: the plain median radar-5 shipped, and two robust alternatives radar-6 gates against it. */
export type EstimatorKey = 'median' | 'winsorized' | 'huber';

/** The candidates in the order the board prints them: the incumbent first, then the challengers. */
export const ESTIMATOR_LABELS: { key: EstimatorKey; label: string }[] = [
  { key: 'median', label: 'Category median (the radar-5 estimator)' },
  { key: 'winsorized', label: 'Winsorised mean (ratios winsorised at the list\u2019s 10th-90th percentile)' },
  { key: 'huber', label: 'Huber location on log ratios (iteratively reweighted, MAD-scaled)' },
];

/**
 * The centre of a list of clamped ratios under `estimator`. The median is the incumbent.
 * The winsorised mean clips the list at its own 10th-90th percentiles before averaging, so
 * the tails inform the centre without ruling it. The Huber location works on log ratios:
 * starting from the median log, each ratio is weighted by min(1, 1.345 x MAD / distance)
 * and the weighted mean is iterated to convergence, so a scattered category's centre is
 * pulled by its typical peers, not its extremes. All three are computed on the same clamped
 * ratios and shrunk the same way; only the centre moves.
 */
function ratioLocation(values: number[], estimator: EstimatorKey): number {
  if (estimator === 'winsorized') {
    const lo = percentile(values, 0.1);
    const hi = percentile(values, 0.9);
    let sum = 0;
    for (const v of values) sum += Math.min(hi, Math.max(lo, v));
    return sum / values.length;
  }
  if (estimator === 'huber') {
    const logs = values.map((v) => Math.log(v));
    let m = median(logs);
    for (let i = 0; i < 100; i++) {
      const mad = median(logs.map((x) => Math.abs(x - m))) * 1.4826;
      if (mad === 0) break;
      const c = 1.345 * mad;
      let sw = 0;
      let swx = 0;
      for (const x of logs) {
        const d = Math.abs(x - m);
        const w = d === 0 ? 1 : Math.min(1, c / d);
        sw += w;
        swx += w * x;
      }
      const next = swx / sw;
      if (Math.abs(next - m) < 1e-12) {
        m = next;
        break;
      }
      m = next;
    }
    return Math.exp(m);
  }
  return median(values);
}

/** One priced peer's own figures, as the detail view's audit table carries them: its TVL, its market cap and the clamped multiple between them. */
export interface PeerFigure {
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

/** The peer evidence the snapshot itself carries: clamped market-cap / TVL ratios of tokenised protocols. */
export interface PeerTable {
  global_multiple: number;
  global_p25: number;
  global_p75: number;
  peer_protocols: number;
  /** The names of every priced peer, largest market cap first: the peer set behind a global multiple. */
  all_names: string[];
  /** Every priced peer's own figures, in the same order as all_names. */
  all_figures: PeerFigure[];
  byCategory: Map<string, { multiple: number; count: number; p25: number; p75: number; names: string[]; figures: PeerFigure[] }>;
}

/**
 * Build the peer table from the snapshot's tokenised protocols. A protocol counts as a peer when it
 * records a market cap and a positive TVL. Each ratio is clamped to the model's band before any
 * statistic is taken; the category median and the category 25th / 75th percentiles are each the
 * geometric shrink of the category statistic toward the matching global one with the model's
 * prior weight, so a thin category's range leans on the market's width as its centre leans on the
 * market's centre. `only` restricts the fit to a subset of slugs and `exclude` drops slugs from
 * it: the held-out validation refits the table under both to predict peers the fit never saw.
 * `estimator` chooses the centre the multiples are taken at (step 10 in the header): the
 * percentiles are estimator-invariant, only the centre moves.
 */
export function peerTable(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  opts: { only?: Set<string>; exclude?: Set<string>; estimator?: EstimatorKey } = {},
): PeerTable {
  const estimator = opts.estimator ?? 'median';
  const ratiosByCategory = new Map<string, number[]>();
  const namesByCategory = new Map<string, { name: string; mcap: number; slug: string; tvl: number; ratio: number }[]>();
  const all: number[] = [];
  const allNames: { name: string; mcap: number; slug: string; tvl: number; ratio: number }[] = [];
  for (const p of snapshot.protocols) {
    if (!isPricedPeer(p)) continue;
    if (opts.only !== undefined && !opts.only.has(p.slug)) continue;
    if (opts.exclude !== undefined && opts.exclude.has(p.slug)) continue;
    const ratio = Math.min(model.ratio_cap, Math.max(model.ratio_floor, p.mcap_usd! / p.tvl_usd));
    all.push(ratio);
    allNames.push({ name: p.name, mcap: p.mcap_usd!, slug: p.slug, tvl: p.tvl_usd, ratio });
    const key = p.category ?? '';
    const list = ratiosByCategory.get(key);
    if (list === undefined) ratiosByCategory.set(key, [ratio]);
    else list.push(ratio);
    const named = namesByCategory.get(key);
    if (named === undefined) namesByCategory.set(key, [{ name: p.name, mcap: p.mcap_usd!, slug: p.slug, tvl: p.tvl_usd, ratio }]);
    else named.push({ name: p.name, mcap: p.mcap_usd!, slug: p.slug, tvl: p.tvl_usd, ratio });
  }
  const bySize = (a: { mcap: number; slug: string }, b: { mcap: number; slug: string }): number =>
    b.mcap - a.mcap || (a.slug < b.slug ? -1 : 1);
  const toFigure = (e: { name: string; mcap: number; tvl: number; ratio: number }): PeerFigure => ({
    name: e.name,
    tvl_usd: e.tvl,
    mcap_usd: e.mcap,
    multiple: round4(e.ratio),
  });
  const globalMed = all.length > 0 ? ratioLocation(all, estimator) : 0.2;
  const globalP25 = all.length > 0 ? percentile(all, 0.25) : 0.2;
  const globalP75 = all.length > 0 ? percentile(all, 0.75) : 0.2;
  const w = model.peer_prior_weight;
  const shrink = (cat: number, glob: number, n: number): number =>
    Math.exp((n * Math.log(cat) + w * Math.log(glob)) / (n + w));
  const byCategory = new Map<string, { multiple: number; count: number; p25: number; p75: number; names: string[]; figures: PeerFigure[] }>();
  for (const [key, list] of ratiosByCategory) {
    const sorted = (namesByCategory.get(key) ?? []).sort(bySize);
    byCategory.set(key, {
      multiple: round4(shrink(ratioLocation(list, estimator), globalMed, list.length)),
      count: list.length,
      p25: round4(shrink(percentile(list, 0.25), globalP25, list.length)),
      p75: round4(shrink(percentile(list, 0.75), globalP75, list.length)),
      names: sorted.map((e) => e.name),
      figures: sorted.map(toFigure),
    });
  }
  const allSorted = allNames.sort(bySize);
  return {
    global_multiple: round4(globalMed),
    global_p25: round4(globalP25),
    global_p75: round4(globalP75),
    peer_protocols: all.length,
    all_names: allSorted.map((e) => e.name),
    all_figures: allSorted.map(toFigure),
    byCategory,
  };
}

/** Each category's tide: the median 7-day change across every protocol in it that reports one. */
export interface MomentumTable {
  byCategory: Map<string, { pct: number; reporters: number }>;
}

/**
 * Build the momentum table from the whole snapshot: tokenised and pre-token protocols alike report
 * into their category's median, because the tide is a property of the category, not of the board.
 * Protocols with no category share the uncategorised group, as they do in the peer table.
 */
export function momentumTable(snapshot: Snapshot): MomentumTable {
  const changesByCategory = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.change_7d === null) continue;
    const key = p.category ?? '';
    const list = changesByCategory.get(key);
    if (list === undefined) changesByCategory.set(key, [p.change_7d]);
    else list.push(p.change_7d);
  }
  const byCategory = new Map<string, { pct: number; reporters: number }>();
  for (const [key, list] of changesByCategory) byCategory.set(key, { pct: round4(median(list)), reporters: list.length });
  return { byCategory };
}

/**
 * One category's momentum as a row carries it: the stored median and the multiplier it states.
 * Radar-4 shows the figure as context in the detail view and does not multiply it into the
 * value. Below the model's minimum reporter count the median is not evidence, so the row stores
 * a neutral 0 and a multiplier of 1 — the same figures the dashboard shows.
 */
export function momentumFor(
  table: MomentumTable,
  category: string | null,
  model: ModelConstants = MODEL,
): { pct: number; mult: number; reporters: number } {
  const entry = table.byCategory.get(category ?? '');
  if (entry === undefined || entry.reporters < model.momentum_min_reporters) {
    return { pct: 0, mult: 1, reporters: entry === undefined ? 0 : entry.reporters };
  }
  const clamped = Math.min(model.momentum_clamp, Math.max(-model.momentum_clamp, entry.pct));
  return { pct: entry.pct, mult: round4(1 + (clamped / 100) * model.momentum_weight), reporters: entry.reporters };
}

/** A row's growth depth factor, carried as context: 1.0 on deep TVL, less where the base is thin. Radar-4 states it in the detail view; it does not scale the growth multiplier. */
export function depthFactor(tvl: number, model: ModelConstants = MODEL): number {
  if (tvl >= model.depth_full_usd) return model.depth_full_factor;
  if (tvl >= model.depth_mid_usd) return model.depth_mid_factor;
  return model.depth_low_factor;
}

/** The category risk discount: exploit and liquidation risk a plain TVL figure hides. */
export function riskMultiplier(category: string | null): number {
  if (category === null) return 0.95;
  const c = category.toLowerCase();
  if (c.includes('bridge') || c.includes('leveraged') || c.includes('derivative') || c.includes('basis trading')) return 0.82;
  if (c.includes('liquid staking') || c.includes('restak') || c.includes('staking') || c === 'yield' || c === 'farm') return 0.9;
  return 1;
}

/** The confidence score and tier (0-8): evidence thickness only, never a value input. */
export function confidenceFor(
  p: SnapshotProtocol,
  age: number | null,
  peerCount: number,
  momentumReporters: number,
  model: ModelConstants = MODEL,
): { score: number; tier: Confidence } {
  let score = 0;
  if (p.tvl_usd >= 500_000_000) score += 2;
  else if (p.tvl_usd >= 50_000_000) score += 1;
  if (age !== null) score += 1;
  if (age !== null && age >= 730) score += 1;
  if (p.change_7d !== null) score += 1;
  if (peerCount >= 5) score += 1;
  if (p.chains.length >= 3) score += 1;
  if (momentumReporters >= model.momentum_min_reporters) score += 1;
  return { score, tier: score >= 5 ? 'high' : score >= 3 ? 'medium' : 'low' };
}

/**
 * Every multiplier, the implied value and its peer-dispersion range, for one protocol. The
 * `terms` set says which adjustments are live: a term the held-out validation dropped stores
 * the neutral multiplier 1, so the row's own figures still recompute its value exactly. The
 * peer count is the number of priced peers behind the multiple actually used — the category's
 * count when the category anchor is live and the category has peers, the whole peer set's
 * count when the global median carries the row.
 */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  peers: PeerTable,
  momentum: MomentumTable,
  terms: ModelTerms = ALL_TERMS,
): {
  implied: number; rangeLow: number; rangeHigh: number; growthPct: number; growthMult: number; depth: number;
  momentumPct: number; momentumMult: number; momentumReporters: number;
  maturityMult: number; breadthMult: number; riskMult: number; peerMult: number; peerCount: number; age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const peer = terms.peer ? peers.byCategory.get(protocol.category ?? '') : undefined;
  const peerMult = peer === undefined ? peers.global_multiple : peer.multiple;
  const peerP25 = peer === undefined ? peers.global_p25 : peer.p25;
  const peerP75 = peer === undefined ? peers.global_p75 : peer.p75;
  const peerCount = peer === undefined ? peers.peer_protocols : peer.count;
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(protocol.change_7d, 0)));
  const depth = depthFactor(protocol.tvl_usd, model);
  const growthMult = terms.growth ? round4(1 + (growthPct / 100) * model.growth_weight) : 1;
  const mom = momentumFor(momentum, protocol.category, model);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = terms.maturity
    ? round4(model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range)
    : 1;
  const breadthMult = terms.breadth
    ? round4(1 + model.breadth_per_chain * (Math.min(Math.max(protocol.chains.length, 1), model.breadth_max_chains) - 1))
    : 1;
  const riskMult = terms.risk ? riskMultiplier(protocol.category) : 1;
  const rest = growthMult * maturityMult * breadthMult * riskMult;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * peerMult * rest));
  const rangeLow = Math.min(implied, Math.max(1, Math.round(protocol.tvl_usd * peerP25 * rest)));
  const rangeHigh = Math.max(implied, Math.round(protocol.tvl_usd * peerP75 * rest));
  return {
    implied, rangeLow, rangeHigh, growthPct, growthMult, depth,
    momentumPct: mom.pct, momentumMult: mom.mult, momentumReporters: mom.reporters,
    maturityMult, breadthMult, riskMult, peerMult, peerCount, age,
  };
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

// ------------------------------------------------------------ held-out validation

/** One term's ablation verdict: the full model's two error multiples beside the ablated model's. */
export interface TermVerdict {
  key: keyof ModelTerms;
  label: string;
  kept: boolean;
  loo_full: number;
  loo_ablated: number;
  wf_full: number;
  wf_ablated: number;
}

/** The validation's printed result: both error multiples for the full model and for the board's surviving-term model, and every keep/drop verdict. */
export interface ValidationResult {
  fit_peers: number;
  loo_multiple: number;
  wf_multiple: number;
  board_loo_multiple: number;
  board_wf_multiple: number;
  wf_fit_peers: number;
  wf_test_peers: number;
  terms: ModelTerms;
  verdicts: TermVerdict[];
}

const TERM_LABELS: { key: keyof ModelTerms; label: string; short: string }[] = [
  { key: 'peer', label: 'Category peer multiple (vs the global median for every row)', short: 'category peer multiple' },
  { key: 'growth', label: 'Growth (7-day TVL change)', short: 'growth' },
  { key: 'maturity', label: 'Maturity (time running token-free)', short: 'maturity' },
  { key: 'breadth', label: 'Breadth (chain count)', short: 'breadth' },
  { key: 'risk', label: 'Category risk discount', short: 'category risk' },
];

/** The geometric-mean fold error of (predicted, actual) pairs: x2.00 means the typical prediction is twofold off, either way. */
function errorMultiple(pairs: { predicted: number; actual: number }[]): number {
  if (pairs.length === 0) return 1;
  let sum = 0;
  for (const { predicted, actual } of pairs) sum += Math.abs(Math.log(Math.max(predicted, 1) / actual));
  return Math.exp(sum / pairs.length);
}

/**
 * The two held-out runs as reusable scorers, parameterised by the term set and by the centre
 * estimator, so the term ablation (validateModel), the estimator gate (chooseEstimator) and
 * the range coverage all judge candidates on exactly the same splits:
 *
 *   - Leave-one-out: every priced peer is predicted by the model (peer table refitted without
 *     that peer, the peer's own growth / maturity / breadth / risk taken from its own record).
 *   - Walk-forward: the dated priced peers are ordered by the listed_at date the snapshot
 *     records; the peer table is fitted on the older-listed half and tested on the
 *     newer-listed half. listed_at is the only time order the snapshot honestly carries, so
 *     it is the order used, and the fit/test counts are carried on the result.
 */
export interface ValidationRuns {
  looFor: (terms: ModelTerms, estimator: EstimatorKey) => number;
  wfFor: (terms: ModelTerms, estimator: EstimatorKey) => number;
  fitPeers: number;
  wfFitPeers: number;
  wfTestPeers: number;
}

/** Build the two held-out run scorers for a snapshot. */
export function validationRuns(snapshot: Snapshot, model: ModelConstants = MODEL): ValidationRuns {
  const momentum = momentumTable(snapshot);
  const peers = snapshot.protocols.filter(isPricedPeer);
  const dated = peers
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
  const half = Math.ceil(dated.length / 2);
  const fitSet = new Set(dated.slice(0, half).map((p) => p.slug));
  const testPeers = dated.slice(half);
  const wfTableCache = new Map<string, PeerTable>();
  const looFor = (terms: ModelTerms, estimator: EstimatorKey): number => {
    const pairs: { predicted: number; actual: number }[] = [];
    for (const p of peers) {
      const table = peerTable(snapshot, model, { exclude: new Set([p.slug]), estimator });
      pairs.push({ predicted: impliedValue(p, snapshot.as_of, model, table, momentum, terms).implied, actual: p.mcap_usd! });
    }
    return errorMultiple(pairs);
  };
  const wfFor = (terms: ModelTerms, estimator: EstimatorKey): number => {
    const key = `${TERM_LABELS.map((t) => (terms[t.key] ? '1' : '0')).join('')}:${estimator}`;
    let table = wfTableCache.get(key);
    if (table === undefined) {
      table = peerTable(snapshot, model, { only: fitSet, estimator });
      wfTableCache.set(key, table);
    }
    const pairs = testPeers.map((p) => ({
      predicted: impliedValue(p, snapshot.as_of, model, table!, momentum, terms).implied,
      actual: p.mcap_usd!,
    }));
    return errorMultiple(pairs);
  };
  return { looFor, wfFor, fitPeers: peers.length, wfFitPeers: fitSet.size, wfTestPeers: testPeers.length };
}

/**
 * Held-out validation of the value model on the snapshot's own priced peers — the protocols
 * whose market caps are the model's only ground truth. The term ablation runs under the
 * incumbent median estimator: each adjustment term is ablated in turn (neutralised
 * everywhere) under both runs of validationRuns. A term is dropped only when BOTH runs
 * independently prefer the model without it — at 128 and 47 test peers, a single run's
 * preference is within noise of a coin flip, so a split verdict keeps the term and says so.
 * The result carries the surviving term set and the full model's and the board model's
 * error multiples.
 */
export function validateModel(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  runs: ValidationRuns = validationRuns(snapshot, model),
): ValidationResult {
  const variants = new Map<string, { loo: number; wf: number }>();
  const run = (name: string, terms: ModelTerms): void => {
    variants.set(name, { loo: runs.looFor(terms, 'median'), wf: runs.wfFor(terms, 'median') });
  };
  run('full', ALL_TERMS);
  for (const t of TERM_LABELS) run(t.key, { ...ALL_TERMS, [t.key]: false });
  const terms: ModelTerms = { ...ALL_TERMS };
  const verdicts: TermVerdict[] = TERM_LABELS.map((t) => {
    // Dropped only on a unanimous verdict: both runs' error multiples must prefer the
    // ablated model. A split verdict (one run each way) keeps the term.
    const kept = !(variants.get(t.key)!.loo < variants.get('full')!.loo && variants.get(t.key)!.wf < variants.get('full')!.wf);
    if (!kept) terms[t.key] = false;
    return {
      key: t.key,
      label: t.label,
      kept,
      loo_full: round2(variants.get('full')!.loo),
      loo_ablated: round2(variants.get(t.key)!.loo),
      wf_full: round2(variants.get('full')!.wf),
      wf_ablated: round2(variants.get(t.key)!.wf),
    };
  });
  run('board', terms);
  return {
    fit_peers: runs.fitPeers,
    loo_multiple: round2(variants.get('full')!.loo),
    wf_multiple: round2(variants.get('full')!.wf),
    board_loo_multiple: round2(variants.get('board')!.loo),
    board_wf_multiple: round2(variants.get('board')!.wf),
    wf_fit_peers: runs.wfFitPeers,
    wf_test_peers: runs.wfTestPeers,
    terms,
    verdicts,
  };
}

// ------------------------------------------------------------ robust centre, gated

/** One centre estimator's held-out record under the board's surviving terms, and its verdict. */
export interface EstimatorVerdict {
  key: EstimatorKey;
  label: string;
  loo_multiple: number;
  wf_multiple: number;
  adopted: boolean;
  note: string;
}

/** The estimator gate's printed result: which centre the board uses, every candidate's record, and the measured range coverage. */
export interface EstimatorResult {
  estimator: EstimatorKey;
  verdicts: EstimatorVerdict[];
  range_coverage_pct: number;
  range_coverage_hits: number;
  range_coverage_tested: number;
}

/**
 * The robust-centre gate. Each candidate estimator is scored with the board's surviving
 * terms on the same two held-out runs the term ablation used. A robust variant replaces
 * the median only when it beats the median on BOTH runs — the same unanimity rule as the
 * terms, for the same reason: at these peer counts one run's preference is noise. When
 * both challengers qualify, the one with the lower combined error (the product of its two
 * multiples) is adopted. Every candidate's verdict states its outcome in those terms, so
 * a rejected fit is printed with the numbers that rejected it.
 */
export function chooseEstimator(
  snapshot: Snapshot,
  model: ModelConstants,
  terms: ModelTerms,
  runs: ValidationRuns,
): { estimator: EstimatorKey; verdicts: EstimatorVerdict[] } {
  const scores = ESTIMATOR_LABELS.map(({ key, label }) => ({
    key,
    label,
    loo: runs.looFor(terms, key),
    wf: runs.wfFor(terms, key),
  }));
  const base = scores[0]!;
  const qualifies = (s: { loo: number; wf: number }): boolean => s.loo < base.loo && s.wf < base.wf;
  const challengers = scores.slice(1).filter(qualifies);
  let adopted = base;
  if (challengers.length > 0) {
    challengers.sort((a, b) => a.loo * a.wf - b.loo * b.wf || (a.key < b.key ? -1 : 1));
    adopted = challengers[0]!;
  }
  const verdicts: EstimatorVerdict[] = scores.map((s) => {
    const isAdopted = s.key === adopted.key;
    let note: string;
    if (s.key === 'median') {
      note = isAdopted
        ? 'kept: neither robust variant beat it on both held-out runs'
        : `replaced: the ${adopted.key} centre beat it on both held-out runs`;
    } else if (isAdopted) {
      note = 'adopted: beats the category median on both held-out runs';
    } else if (qualifies(s)) {
      note = 'beat the median on both runs but scored above the adopted variant, so it was not adopted';
    } else {
      const legs: string[] = [];
      legs.push(s.loo < base.loo ? 'leave-one-out prefers it' : 'leave-one-out prefers the median');
      legs.push(s.wf < base.wf ? 'walk-forward prefers it' : 'walk-forward prefers the median');
      note = `rejected: adoption requires beating the median on both runs (${legs.join('; ')})`;
    }
    return {
      key: s.key,
      label: s.label,
      loo_multiple: round2(s.loo),
      wf_multiple: round2(s.wf),
      adopted: isAdopted,
      note,
    };
  });
  return { estimator: adopted.key, verdicts };
}

/**
 * The measured coverage of the board's implied range, leave-one-out: every priced peer is
 * shown the range the board would have shown it — its category's shrunk 25th-75th
 * percentile multiples from a peer table fitted without it, under the board's adopted
 * estimator and surviving terms, run through its own multipliers — and the run counts how
 * many peers' actual market caps fall inside that range. The 25th-75th band is the width
 * of the peer evidence, not a confidence interval; this is the board stating, from the
 * same held-out record, how often that width actually bracketed the truth.
 */
export function rangeCoverage(
  snapshot: Snapshot,
  model: ModelConstants,
  terms: ModelTerms,
  estimator: EstimatorKey,
): { pct: number; hits: number; tested: number } {
  const momentum = momentumTable(snapshot);
  const peers = snapshot.protocols.filter(isPricedPeer);
  let hits = 0;
  for (const p of peers) {
    const table = peerTable(snapshot, model, { exclude: new Set([p.slug]), estimator });
    const v = impliedValue(p, snapshot.as_of, model, table, momentum, terms);
    if (p.mcap_usd! >= v.rangeLow && p.mcap_usd! <= v.rangeHigh) hits++;
  }
  return {
    pct: peers.length > 0 ? Math.round((hits / peers.length) * 1000) / 10 : 0,
    hits,
    tested: peers.length,
  };
}

// ------------------------------------------------------------ launch odds (estimates)

/** The age bands the odds estimator reads: day ranges over listed_at age, plus the unreported band. */
export const ODDS_BANDS: { key: string; label: string; min: number; max: number }[] = [
  { key: 'lt6m', label: 'under 6 months listed', min: 0, max: 180 },
  { key: '6to12m', label: '6-12 months listed', min: 180, max: 365 },
  { key: '1to2y', label: '1-2 years listed', min: 365, max: 730 },
  { key: '2to3y', label: '2-3 years listed', min: 730, max: 1095 },
  { key: 'gt3y', label: 'over 3 years listed', min: 1095, max: Number.POSITIVE_INFINITY },
  { key: 'unreported', label: 'listing age unreported', min: -1, max: -1 },
];

/** Prior weight, in protocols, shrinking each band's tokenised share toward the overall share. */
export const ODDS_PRIOR_WEIGHT = 24;

/** The odds band a listing age falls in. */
export function oddsBandKey(age: number | null): string {
  if (age === null) return 'unreported';
  for (const b of ODDS_BANDS) if (age >= b.min && age < b.max) return b.key;
  return 'gt3y';
}

/** One age band's fitted record: how many protocols it holds, how many record a token, and the shrunk share. */
export interface OddsBand {
  key: string;
  label: string;
  protocols: number;
  tokenised: number;
  rate: number;
}

/** The odds estimator fitted on a set of protocols: the overall tokenised share and every band's shrunk share. */
export interface OddsFit {
  global_rate: number;
  bands: OddsBand[];
}

/**
 * Fit the odds estimator on `protocols`: each age band's tokenised share, shrunk toward the
 * set's overall tokenised share with the prior weight above, so a thin band leans on the
 * market and a thick one stands on its own. Band rates are stored rounded to 4 decimals; the
 * shrinkage itself runs on the unrounded overall share.
 */
export function fitOdds(protocols: SnapshotProtocol[], asOf: string): OddsFit {
  const total = protocols.length;
  const tokenised = protocols.filter((p) => !isPreToken(p)).length;
  const global = total > 0 ? tokenised / total : 0;
  const bands = ODDS_BANDS.map((b) => {
    const group = protocols.filter((p) => oddsBandKey(ageDays(asOf, p.listed_at)) === b.key);
    const t = group.filter((p) => !isPreToken(p)).length;
    return {
      key: b.key,
      label: b.label,
      protocols: group.length,
      tokenised: t,
      rate: round4((t + ODDS_PRIOR_WEIGHT * global) / (group.length + ODDS_PRIOR_WEIGHT)),
    };
  });
  return { global_rate: round4(global), bands };
}

/** The fitted odds model the board prints: the full-snapshot fit plus its held-out Brier scores. */
export interface OddsModel extends OddsFit {
  brier_model: number;
  brier_base: number;
}

/**
 * Fit the odds model on the whole snapshot and score it held-out. The snapshot is split in
 * two by slug order (alternating protocols); each half's estimator is fitted on one half and
 * scored on the other, and the two directions are averaged. The scored question is the one
 * the snapshot can answer — does this protocol record a token — and the base-rate forecaster
 * it is compared against predicts the fitting half's overall tokenised share for everyone.
 * A lower Brier score is better; the model only earns its place on the board by beating the
 * base rate out of sample.
 */
export function buildOddsModel(snapshot: Snapshot): OddsModel {
  const fit = fitOdds(snapshot.protocols, snapshot.as_of);
  const sorted = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const halves: SnapshotProtocol[][] = [
    sorted.filter((_, i) => i % 2 === 0),
    sorted.filter((_, i) => i % 2 === 1),
  ];
  let modelSum = 0;
  let baseSum = 0;
  let n = 0;
  for (const dir of [0, 1]) {
    const fitHalf = fitOdds(halves[dir]!, snapshot.as_of);
    const fitGlobal = halves[dir]!.length > 0 ? halves[dir]!.filter((p) => !isPreToken(p)).length / halves[dir]!.length : 0;
    const rates = new Map(fitHalf.bands.map((b) => [b.key, b.rate]));
    for (const p of halves[1 - dir]!) {
      const y = isPreToken(p) ? 0 : 1;
      const pred = rates.get(oddsBandKey(ageDays(snapshot.as_of, p.listed_at))) ?? fitHalf.global_rate;
      modelSum += (pred - y) * (pred - y);
      baseSum += (fitGlobal - y) * (fitGlobal - y);
      n++;
    }
  }
  return { ...fit, brier_model: round4(modelSum / n), brier_base: round4(baseSum / n) };
}

/** A listing age's odds under the fitted model: the band's shrunk share and the band itself. */
export function oddsFor(model: OddsModel, age: number | null): { rate: number; band_key: string; band_label: string } {
  const key = oddsBandKey(age);
  const band = model.bands.find((b) => b.key === key);
  return { rate: band === undefined ? model.global_rate : band.rate, band_key: key, band_label: band === undefined ? key : band.label };
}

// ------------------------------------------------------------ farm verdicts

/** The farm verdict's stated constants: the pool a launch is assumed to share, one wallet's share of it, the wage benchmark a plan must beat, and how far a deposit may scale the reward. */
export const FARM_CONSTANTS = {
  pool_share: 0.08,
  wallet_pool_share: 0.0001,
  wage_benchmark_usd: 25,
  reward_scale_cap: 4,
};

export type FarmVerdict = 'FARM' | 'THIN' | 'SKIP';

/** A farm plan's verdict arithmetic, every figure stored so the page can show its working. */
export interface FarmMath {
  capital_usd: number;
  reward_usd: number;
  gas_low_usd: number;
  gas_high_usd: number;
  net_usd: number;
  usd_per_hour: number;
  verdict: FarmVerdict;
  flip_deposit_usd: number | null;
}

/**
 * The gas a plan pays, low and high: one transaction for each of the plan's three gas-bearing
 * first-chain steps (open the wallet's first transaction, the opening position, the deepening
 * repeat counted once), plus one on the second chain when the plan repeats there — the same
 * count the plan totals have always summed.
 */
export function farmGas(chains: string[]): { low: number; high: number } {
  const first = gasRange(chains.length > 0 ? chains[0]! : 'its main chain');
  let low = 3 * first[0];
  let high = 3 * first[1];
  if (chains.length > 1) {
    const second = gasRange(chains[1]!);
    low += second[0];
    high += second[1];
  }
  return { low: round2(low), high: round2(high) };
}

/** A plan's active minutes: the timed actions in its steps; the hold is locked time, not worked time, and is never in this figure. */
export function activeMinutesFor(chains: string[]): number {
  return 45 + (chains.length > 1 ? 15 : 0);
}

/**
 * A row's farm verdict. The expected reward is the row's implied value times its launch odds
 * times the pool share times one wallet's share of the pool, at the plan's own deposit. The
 * cost charged against it is the plan's itemised gas at the high end of its chain band —
 * capital is a deposit, not a cost, and comes back. Net over active hours gives $/hour:
 * FARM at or above the wage benchmark, THIN above zero, SKIP at or below it. The flip
 * deposit is the smallest whole-dollar deposit whose scaled reward clears the benchmark,
 * with the reward assumed to scale linearly with deposit up to the stated cap multiple of
 * the plan's deposit; beyond that, or when the odds are zero, no deposit flips the row and
 * the figure is null.
 */
export function farmVerdictFor(p: SnapshotProtocol, implied: number, odds: number): FarmMath {
  const capital = capitalFor(p.tvl_usd);
  const gas = farmGas(p.chains);
  const hours = activeMinutesFor(p.chains) / 60;
  const reward = round2(implied * odds * FARM_CONSTANTS.pool_share * FARM_CONSTANTS.wallet_pool_share);
  const net = round2(reward - gas.high);
  const perHour = round2(net / hours);
  const verdict: FarmVerdict = perHour >= FARM_CONSTANTS.wage_benchmark_usd ? 'FARM' : perHour > 0 ? 'THIN' : 'SKIP';
  let flip: number | null = null;
  if (reward > 0) {
    const needed = FARM_CONSTANTS.wage_benchmark_usd * hours + gas.high;
    const raw = (capital * needed) / reward;
    if (raw <= capital * FARM_CONSTANTS.reward_scale_cap) flip = Math.max(0, Math.ceil(raw));
  }
  return {
    capital_usd: capital,
    reward_usd: reward,
    gas_low_usd: gas.low,
    gas_high_usd: gas.high,
    net_usd: net,
    usd_per_hour: perHour,
    verdict,
    flip_deposit_usd: flip,
  };
}

// ------------------------------------------------------------ accounting

/** Why a pre-token protocol is not ranked, in the order the model's own rule applies its tests; null when it is ranked or already records a token. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return null;
  if (PRODUCT_CATEGORIES.has(p.category ?? '')) return 'product category';
  if (VERSIONED.test(p.name)) return 'versioned name';
  if (PRODUCT_WORD.test(p.name)) return 'wrapped or staked name';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange product name';
  return null;
}

/** The board's accounting: every protocol in the snapshot lands in exactly one class, and the classes sum to the snapshot's total. */
export interface Accounting {
  snapshot_total: number;
  ranked: number;
  live_reference: number;
  excluded_pretoken: number;
  excluded_product_category: number;
  excluded_versioned_name: number;
  excluded_product_word: number;
  excluded_exchange_prefix: number;
  watchlist_covered: number;
  watchlist_size: number;
}

/** Count the snapshot into its classes against a built board: ranked rows, the live-token reference lane, and each exclusion reason. */
export function accountingFor(snapshot: Snapshot, board: BoardRow[]): Accounting {
  const boardSlugs = new Set(board.map((r) => r.slug));
  let live = 0;
  let excluded = 0;
  let product = 0;
  let versioned = 0;
  let word = 0;
  let prefix = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) {
      live++;
      continue;
    }
    if (boardSlugs.has(p.slug)) continue;
    excluded++;
    const reason = exclusionReason(p);
    if (reason === 'product category') product++;
    else if (reason === 'versioned name') versioned++;
    else if (reason === 'wrapped or staked name') word++;
    else if (reason === 'exchange product name') prefix++;
  }
  return {
    snapshot_total: snapshot.protocols.length,
    ranked: board.length,
    live_reference: live,
    excluded_pretoken: excluded,
    excluded_product_category: product,
    excluded_versioned_name: versioned,
    excluded_product_word: word,
    excluded_exchange_prefix: prefix,
    watchlist_covered: board.filter((r) => r.watchlist).length,
    watchlist_size: snapshot.watchlist.length,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The house's product exclusions, applied board-wide: categories that are a wrapped, staked or bridged product of a token that already trades. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A name carrying a whole word wrapped, staked or staking is a product of another protocol's asset. */
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name is that exchange's product, not an independent launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol is one the board may rank: pre-token and not a product of a token that already trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !PRODUCT_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !PRODUCT_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

const fmtUsd = (n: number): string => {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n}`;
};

/** The row's valuation breakdown in one sentence: the model's claim, with its evidence named. */
function thesisFor(
  p: SnapshotProtocol,
  v: {
    peerMult: number; peerCount: number; growthMult: number; depth: number; momentumPct: number; momentumMult: number;
    momentumReporters: number; maturityMult: number; breadthMult: number; riskMult: number;
    rangeLow: number; rangeHigh: number; age: number | null;
  },
  peers: PeerTable,
  tier: Confidence,
  extra: { oddsRate: number; oddsBandLabel: string; expected: number; farm: FarmMath },
  terms: ModelTerms = ALL_TERMS,
  estimator: EstimatorKey = 'median',
): string {
  const cat = p.category ?? 'uncategorised';
  const centre = estimator === 'median' ? 'median' : estimator === 'winsorized' ? 'winsorised mean' : 'Huber location';
  const catEntry = peers.byCategory.get(p.category ?? '');
  const peerText = terms.peer && catEntry !== undefined
    ? `${cat} peer multiple ${v.peerMult}x from ${catEntry.count} tokenised ${cat} protocol${catEntry.count === 1 ? '' : 's'} in this snapshot, shrunk toward the global ${centre} ${peers.global_multiple}x`
    : !terms.peer
      ? `the global ${centre} multiple ${peers.global_multiple}x from all ${peers.peer_protocols} priced peers (held-out validation dropped the category anchor for this board)`
      : `no tokenised ${cat} peer in this snapshot, so the global ${centre} multiple ${peers.global_multiple}x from all ${peers.peer_protocols} priced peers applies`;
  const ageText = v.age === null ? 'listing age unreported (365 days assumed)' : `tracked ${v.age} days with no token recorded`;
  const momText = v.momentumReporters >= MODEL.momentum_min_reporters
    ? `category momentum would be ${v.momentumMult}x (the ${cat} median 7d move is ${v.momentumPct > 0 ? '+' : ''}${v.momentumPct}% across ${v.momentumReporters} reporting protocols)`
    : `category momentum neutral (fewer than ${MODEL.momentum_min_reporters} ${cat} protocols report a 7d change)`;
  const flipText = extra.farm.flip_deposit_usd === null
    ? 'no deposit up to 4x the plan deposit flips it to FARM'
    : `a deposit of ${fmtUsd(extra.farm.flip_deposit_usd)} would flip it to FARM`;
  return `TVL ${fmtUsd(p.tvl_usd)} x ${peerText} x growth ${v.growthMult} x maturity ${v.maturityMult} (${ageText}) x breadth ${v.breadthMult} (${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}) x risk ${v.riskMult}. Context only, not multiplied in: ${momText}; growth depth factor ${v.depth} at this TVL. The peer range brackets the claim at ${fmtUsd(v.rangeLow)}-${fmtUsd(v.rangeHigh)} (peer 25th-75th percentile). Confidence ${tier}: implied value is this entry's own claim from the snapshot's figures, not a prediction that a token will be issued. Launch odds (estimate): ${Math.round(extra.oddsRate * 1000) / 10}% of protocols ${extra.oddsBandLabel} in this snapshot record a token, so the expected value at those odds is ${fmtUsd(extra.expected)}. Farm verdict ${extra.farm.verdict}: an expected ${fmtUsd(extra.farm.reward_usd)} reward against ${fmtUsd(extra.farm.gas_high_usd)} of gas at the high end nets ${extra.farm.usd_per_hour}/hour of active work at the plan's ${fmtUsd(extra.farm.capital_usd)} deposit; ${flipText}.`;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  terms: ModelTerms = ALL_TERMS,
  odds: OddsModel = buildOddsModel(snapshot),
  estimator: EstimatorKey = 'median',
): BoardRow[] {
  const peers = peerTable(snapshot, model, { estimator });
  const momentum = momentumTable(snapshot);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = snapshot.protocols.find((q) => q.slug === slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The full census beyond the floor: every rankable pre-token protocol the snapshot carries. The
  // radar exists to find the early ones, and a stated census beats a silent cut-off.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const droppedLabels = TERM_LABELS.filter((t) => !terms[t.key]).map((t) => t.short);
  const droppedNote = droppedLabels.length === 0
    ? ''
    : ` Held-out validation dropped the ${droppedLabels.join(', ')} term${droppedLabels.length === 1 ? '' : 's'} for this board, so ${droppedLabels.length === 1 ? 'its multiplier is' : 'their multipliers are'} 1 in every row.`;
  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model, peers, momentum, terms);
    const conf = confidenceFor(p, v.age, v.peerCount, v.momentumReporters, model);
    const o = oddsFor(odds, v.age);
    const expected = Math.round(v.implied * o.rate);
    const farm = farmVerdictFor(p, v.implied, o.rate);
    return { p, v, conf, o, expected, farm };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    watchlist: watch.has(s.p.slug),
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    range_low_usd: s.v.rangeLow,
    range_high_usd: s.v.rangeHigh,
    confidence: s.conf.tier,
    confidence_score: s.conf.score,
    thesis: thesisFor(s.p, s.v, peers, s.conf.tier, {
      oddsRate: s.o.rate,
      oddsBandLabel: s.o.band_label,
      expected: s.expected,
      farm: s.farm,
    }, terms, estimator) + droppedNote,
    launch_odds: s.o.rate,
    odds_band: s.o.band_label,
    expected_value_usd: s.expected,
    farm_capital_usd: s.farm.capital_usd,
    farm_reward_usd: s.farm.reward_usd,
    farm_gas_low_usd: s.farm.gas_low_usd,
    farm_gas_high_usd: s.farm.gas_high_usd,
    farm_net_usd: s.farm.net_usd,
    farm_usd_per_hour: s.farm.usd_per_hour,
    farm_verdict: s.farm.verdict,
    farm_flip_deposit_usd: s.farm.flip_deposit_usd,
    model: {
      peer_multiple: s.v.peerMult,
      peer_count: s.v.peerCount,
      global_multiple: peers.global_multiple,
      growth_pct: s.v.growthPct,
      growth_multiplier: s.v.growthMult,
      depth_factor: s.v.depth,
      category_momentum_pct: s.v.momentumPct,
      momentum_multiplier: s.v.momentumMult,
      momentum_reporters: s.v.momentumReporters,
      maturity_multiplier: s.v.maturityMult,
      breadth_multiplier: s.v.breadthMult,
      risk_multiplier: s.v.riskMult,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/**
 * Layer-2 chains as the snapshot names them: rollups and sidechains whose per-transaction gas
 * sits in the same low band. Names not listed here and not matched above fall to the generic
 * figure below, so an unfamiliar chain is priced plainly rather than optimistically.
 */
const L2_CHAINS = new Set([
  'Arbitrum', 'Arbitrum Nova', 'Base', 'Optimism', 'zkSync Era', 'Linea', 'Scroll', 'Ink',
  'Starknet', 'Taiko', 'Blast', 'Mantle', 'Mode', 'Metis', 'Unichain', 'World Chain', 'X Layer',
  'Polygon zkEVM', 'Op_Bnb', 'Soneium', 'Zora', 'Fraxtal', 'Abstract', 'Sophon', 'Cronos zkEVM',
  'Immutable zkEVM', 'Boba', 'Boba_Bnb', 'Boba_Avax', 'Manta', 'Zircuit', 'Swellchain', 'Katana',
  'MegaETH', 'Lisk', 'ApeChain', 'Kroma', 'Mint', 'MetalL2', 'Degen', 'Fuel', 'Xai',
]);

/**
 * What one transaction's gas costs on `chain`, in the snapshot's own chain names: Ethereum mainnet
 * is the expensive outlier, Solana is near-free, Tron and BNB Chain sit low, layer-2 chains share
 * one low band, and any other chain is quoted a plain $1 rather than a guess dressed as a fact.
 */
/** The numeric band behind gasAmount, for totals: [low, high] dollars for one transaction on `chain`. */
export function gasRange(chain: string): [number, number] {
  if (chain === 'Ethereum') return [6, 12];
  if (chain === 'Solana') return [0.05, 0.05];
  if (chain === 'Tron') return [1, 3];
  if (chain === 'Binance' || chain === 'BNB Chain') return [0.3, 0.3];
  if (L2_CHAINS.has(chain)) return [0.1, 1.5];
  return [1, 1];
}

const fmtGas = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function gasAmount(chain: string): string {
  const [low, high] = gasRange(chain);
  return low === high ? `$${fmtGas(low)}` : `$${fmtGas(low)}-${fmtGas(high)}`;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(tvl: number): number {
  if (tvl >= 5_000_000_000) return 250;
  if (tvl >= 1_000_000_000) return 150;
  if (tvl >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category playbook's opening action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} as collateral and keep the position open.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and make one swap through it.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds in one app on that chain.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the staking receipt in the wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade, then close it flat.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into one curated ${name} vault on ${chain} and keep the vault shares untouched.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} through its own app and hold the asset.`;
  if (c.includes('basis')) return `Open the $${capital} basis position ${name} offers on ${chain} (spot leg plus hedge leg) and keep both legs on.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the wallet.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for its full term.`;
  if (c.includes('payment')) return `Fund $${capital} and make one real payment through ${name} on ${chain}, keeping the receipt.`;
  if (c.includes('chain')) return `Bridge $${capital} to ${name}'s chain, pay gas in its native asset and use two of its native apps.`;
  if (c.includes('yield')) return `Deposit $${capital} into ${name}'s main vault on ${chain} and keep the shares for the full hold.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The playbook's second, deepening action: the behaviour that separates a farmer from a passer-by. */
function deepenFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow no more than 30% against the supplied collateral on ${name}, repay it in full within a week, and repeat once so the wallet shows a full lend-and-borrow cycle.`;
  if (c.includes('dex')) return `Swap a small amount through ${name} once a week, alternating pairs, so the wallet builds a real trading history rather than one deposit.`;
  if (c.includes('bridge')) return `Bridge a second, smaller amount back the other way through ${name} after two weeks, so the wallet has round-trip bridge history on ${chain}.`;
  if (c.includes('staking') || c.includes('restak')) return `Claim and re-stake the rewards ${name} issues once, and vote in one governance poll if the receipt token carries a vote.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Trade one small position a week on ${name} for four weeks, always hedged, so volume and consistency both show without directional risk.`;
  if (c.includes('curator') || c.includes('allocator')) return `Add a second deposit of half the first amount to the same ${name} vault after two weeks, showing the position is kept, not parked for a day.`;
  if (c.includes('rwa')) return `Redeem a small slice (about 10%) of the ${name} asset once and re-mint it a week later, so the wallet shows a full mint-and-redeem cycle.`;
  if (c.includes('yield')) return `Harvest the yield ${name} accrues once and redeposit it into the same vault, compounding the position on ${chain}.`;
  return `Repeat the opening action once more with half the capital after two weeks, so the wallet shows the position is deliberate and recurring.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. Gas in every step is
 * priced for the chain that step actually runs on (see gasAmount), not one flat figure for all.
 * The plan is derived from the protocol's own record (category playbook, chains, TVL, age), never
 * from a hand-written list of names, and it promises nothing: it positions a wallet to be a
 * genuine early user if the protocol ever issues a token, which DefiLlama's record alone does
 * not predict.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdDaysFor(age);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm with, and keep its seed phrase offline.`,
      cost: `about ${gasAmount(chain)} of gas for the first transaction on ${chain}`,
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about ${gasAmount(chain)} of gas on ${chain}`,
      time: '15 minutes to set up',
    },
    {
      text: deepenFor(p, capital, chain),
      cost: `about ${gasAmount(chain)} of gas per repeat action on ${chain}`,
      time: '10 minutes a week',
    },
    {
      text: `Spread the work like a real user, not a burst: vary the amounts and the days you act on ${p.name}, keep a minimum balance in the wallet between actions, and use more than one kind of contract ${p.name} offers. Launches that score wallets reward months of varied, genuine use and filter out identical one-day bursts.`,
      cost: 'nothing extra',
      time: 'spread across the whole hold',
    },
  ];
  if (p.chains.length > 1) {
    const second = p.chains[1]!;
    steps.push({
      text: `Repeat the opening position on ${second} with half the capital, since ${p.name} runs on ${p.chains.length} chains and multi-chain users are the ones a launch usually counts.`,
      cost: `$${Math.round(capital / 2)} of capital and about ${gasAmount(second)} of gas on ${second}`,
      time: '15 minutes',
    });
  }
  steps.push(
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/**
 * A farm plan's totals, for the detail view's summary line: the capital every position in the
 * plan commits (the opening position, plus half again on a second chain when the plan adds
 * one), plus one gas charge for each step that names one — the weekly repeat counted once, as
 * the minimum the plan asks — and the plan's active minutes beside its hold. Derived from the
 * same helpers the steps themselves use, so the summary cannot drift from the steps it sums.
 */
export function farmTotals(
  tvl: number,
  chains: string[],
  age: number | null,
): { farm_cost_low_usd: number; farm_cost_high_usd: number; farm_active_minutes: number; farm_hold_days: number } {
  const capital = capitalFor(tvl);
  const multi = chains.length > 1;
  const totalCapital = capital + (multi ? Math.round(capital / 2) : 0);
  const gas = farmGas(chains);
  return {
    farm_cost_low_usd: round2(totalCapital + gas.low),
    farm_cost_high_usd: round2(totalCapital + gas.high),
    farm_active_minutes: activeMinutesFor(chains),
    farm_hold_days: holdDaysFor(age),
  };
}

/** A board row's form for data.js: everything the page renders, farm plan included. */
export function radarRow(row: BoardRow, peers: PeerTable, terms: ModelTerms): RadarRow {
  const catPeers = terms.peer ? peers.byCategory.get(row.category ?? '') : undefined;
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    implied_value_usd: row.implied_value_usd,
    range_low_usd: row.range_low_usd,
    range_high_usd: row.range_high_usd,
    confidence: row.confidence,
    confidence_score: row.confidence_score,
    thesis: row.thesis,
    launch_odds: row.launch_odds,
    odds_band: row.odds_band,
    expected_value_usd: row.expected_value_usd,
    peer_names: catPeers === undefined ? peers.all_names : catPeers.names,
    farm_capital_usd: row.farm_capital_usd,
    farm_reward_usd: row.farm_reward_usd,
    farm_gas_low_usd: row.farm_gas_low_usd,
    farm_gas_high_usd: row.farm_gas_high_usd,
    farm_net_usd: row.farm_net_usd,
    farm_usd_per_hour: row.farm_usd_per_hour,
    farm_verdict: row.farm_verdict,
    farm_flip_deposit_usd: row.farm_flip_deposit_usd,
    peer_multiple: row.model.peer_multiple,
    peer_count: row.model.peer_count,
    global_multiple: row.model.global_multiple,
    growth_multiplier: row.model.growth_multiplier,
    depth_factor: row.model.depth_factor,
    category_momentum_pct: row.model.category_momentum_pct,
    momentum_multiplier: row.model.momentum_multiplier,
    momentum_reporters: row.model.momentum_reporters,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    risk_multiplier: row.model.risk_multiplier,
    farm_steps: row.farm_steps,
    ...farmTotals(row.tvl_usd, row.chains, row.age_days),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const runs = validationRuns(snapshot, model);
  const validation = validateModel(snapshot, model, runs);
  const gate = chooseEstimator(snapshot, model, validation.terms, runs);
  const coverage = rangeCoverage(snapshot, model, validation.terms, gate.estimator);
  const estimator: EstimatorResult = {
    estimator: gate.estimator,
    verdicts: gate.verdicts,
    range_coverage_pct: coverage.pct,
    range_coverage_hits: coverage.hits,
    range_coverage_tested: coverage.tested,
  };
  // The board model's printed error multiples are the adopted centre's: when the gate
  // replaces the median, the surviving-term scores under the median are not the board's.
  const adoptedVerdict = gate.verdicts.find((v) => v.adopted);
  if (adoptedVerdict !== undefined && gate.estimator !== 'median') {
    validation.board_loo_multiple = adoptedVerdict.loo_multiple;
    validation.board_wf_multiple = adoptedVerdict.wf_multiple;
  }
  const odds = buildOddsModel(snapshot);
  const board = buildBoard(snapshot, model, validation.terms, odds, gate.estimator);
  const live = liveRows(snapshot);
  const peers = peerTable(snapshot, model, { estimator: gate.estimator });
  const early = board.filter((r) => !r.watchlist).length;
  const byCategoryFigures: Record<string, PeerFigure[]> = {};
  for (const [key, entry] of peers.byCategory) byCategoryFigures[key] = entry.figures;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_multiple: peers.global_multiple,
    peer_protocols: peers.peer_protocols,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    validation,
    estimator,
    peer_figures: { global: peers.all_figures, by_category: byCategoryFigures },
    odds,
    accounting: accountingFor(snapshot, board),
    farm_constants: FARM_CONSTANTS,
    rows: board.map((row) => radarRow(row, peers, validation.terms)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, size, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
