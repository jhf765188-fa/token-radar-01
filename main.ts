// token-radar-01 entry (Node 22, standard library only): the token launch radar.
//
// The program runs in six stages, each a small function below:
//   1. load     read and parse the sealed snapshot (/input/snapshot.json, or --input <file|dir>)
//   2. build    score every pre-token protocol with the model in lib/model.ts into a ranked board
//   3. gate     refuse a board the scorer's gate would refuse, before anything is written
//   4. write    board.json, data.js, and copies of dashboard/ and screenshots/ in the output dir
//   5. verify   read board.json and data.js back off disk and check them against the board in
//               memory, and hold every copied screenshot to the dossier's caps, so a corrupt
//               write or an oversized image fails here in this program's own voice instead of
//               surfacing later as the scorer's refusal
//   6. dossier  write dossier.json last, with the vendored make.fun library: the scorer rebuilds
//               it from this output directory and compares bytes
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which stage 4 writes from the same board.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import type { BoardRow, RadarData, Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Print one refusal in the program's voice and end with `code`: every refusal goes through here. */
function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

// ---------------------------------------------------------------- stage 1: load

/** The snapshot file an --input argument names: the file itself, or snapshot.json inside the directory. */
function snapshotFile(inputArg: string): string {
  return inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
}

/** Stage 1 — load: the parsed snapshot, or a refusal naming the file that is not there. */
function loadSnapshot(inputArg: string): Snapshot {
  const file = snapshotFile(inputArg);
  if (!existsSync(file)) {
    fail(`no snapshot at ${file}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
  }
  return parseSnapshot(readFileSync(file, 'utf8'));
}

// ---------------------------------------------------------------- stage 2: build

/** Stage 2 — build: the ranked board and the dashboard's data, both from the snapshot. */
function build(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  return buildRadar(snapshot);
}

// ---------------------------------------------------------------- stage 3: gate

/** Stage 3 — gate: refuse a board the scorer's gate refuses, in the gate's own words. */
function gate(board: BoardRow[], snapshot: Snapshot): void {
  const issue = boardIssue(board, snapshot);
  if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`, 1);
}

// ---------------------------------------------------------------- stage 4: write

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

/** Stage 4 — write: board.json, data.js and the dashboard/ and screenshots/ copies; the screenshot names copied. */
function writeOutputs(out: string, board: BoardRow[], radar: RadarData): string[] {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(out, 'data.js'), dataScript(radar));
  copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
  return copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
}

// ---------------------------------------------------------------- stage 5: verify

/**
 * The screenshots the dossier will carry, held to account before the dossier is written: at
 * least the three views the board hands in, every name plain, at most the dossier's count and
 * every file within the dossier's byte cap. The scorer's library refuses the same things, later
 * and in its own words; failing here keeps the refusal in this program's voice.
 */
function verifyScreenshots(out: string, shots: string[]): void {
  if (shots.length < 3) {
    fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`, 1);
  }
  for (const name of shots) {
    if (!IMAGE_NAME.test(name)) {
      fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
    }
  }
  if (shots.length > SCREENSHOT_CAPS.max) {
    fail(`screenshots/ holds ${shots.length} images: the dossier takes at most ${SCREENSHOT_CAPS.max}`, 1);
  }
  for (const name of shots) {
    const size = statSync(join(out, 'screenshots', name)).size;
    if (size > SCREENSHOT_CAPS.max_bytes) {
      fail(`screenshots/${name} is ${size} bytes: the dossier takes at most ${SCREENSHOT_CAPS.max_bytes} a screenshot`, 1);
    }
  }
}

/** board.json back off disk: it must parse, and what it holds must be the board in memory. */
function verifyBoard(out: string, board: BoardRow[]): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
  } catch {
    fail('the board.json just written does not parse: the write is corrupt', 1);
  }
  if (JSON.stringify(parsed) !== JSON.stringify({ rows: board })) {
    fail('the board.json just written does not match the board in memory: the write is corrupt', 1);
  }
}

/** data.js back off disk: it must be the script stage 4 generated, its payload the radar in memory. */
function verifyData(out: string, radar: RadarData): void {
  const text = readFileSync(join(out, 'data.js'), 'utf8');
  const prefix = 'window.RADAR=';
  let parsed: unknown;
  try {
    if (!text.startsWith(prefix) || !text.endsWith(';\n')) throw new Error('not the generated script');
    parsed = JSON.parse(text.slice(prefix.length, -2));
  } catch {
    fail('the data.js just written does not parse: the write is corrupt', 1);
  }
  if (JSON.stringify(parsed) !== JSON.stringify(radar)) {
    fail('the data.js just written does not match the radar in memory: the write is corrupt', 1);
  }
}

/** Stage 5 — verify: the screenshots first (the order the refusals have always come in), then the read-backs. */
function verifyOutputs(out: string, board: BoardRow[], radar: RadarData, shots: string[]): void {
  verifyScreenshots(out, shots);
  verifyBoard(out, board);
  verifyData(out, radar);
}

// ---------------------------------------------------------------- stage 6: dossier

/** Stage 6 — dossier: written last, from the verified output directory. */
function writeDossier(out: string): void {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }));
}

// ---------------------------------------------------------------- the run

function main(): void {
  const inputArg = arg('input', '/input');
  const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapshot = loadSnapshot(inputArg);
  const { board, radar } = build(snapshot);
  gate(board, snapshot);
  const shots = writeOutputs(out, board, radar);
  verifyOutputs(out, board, radar, shots);
  writeDossier(out);
  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
      `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
  );
}

main();
