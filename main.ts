// Meadow Rovers Cup hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes dossier.json
// with the kit's vendored buildDossier, byte for byte as the gate rebuilds it.
// Nothing is written back into the repository, and both grader runs produce
// identical bytes because the copy is a plain recursive file copy.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: at most 4 screenshots of 256 KiB, a game/
// tree of at most 993 entries and 48 MiB, paths up to 1000 bytes, and a dossier
// text budget of 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTree(): void {
  // Fail loudly and early if the repository layout is wrong: without
  // game/index.html there is no playable entry to hand in at all.
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    console.error('main.ts: game/index.html is missing — nothing to hand in.');
    process.exit(1);
  }
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
}

function writeDossier(): boolean {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
    return true;
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // The grader hides run output, so this local message is where a refusal
    // (an oversized screenshot, a missing index.html, a tree over its cap)
    // is meant to be read before submitting.
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
    return false;
  }
}

copyEntryTree();
if (writeDossier()) {
  const shotCount = existsSync(join(outputDir, 'screenshots'))
    ? readdirSync(join(outputDir, 'screenshots')).filter((name) => !name.startsWith('.')).length
    : 0;
  const dossierBytes = statSync(join(outputDir, 'dossier.json')).size;
  console.log(`Meadow Rovers Cup: game/, ${shotCount} screenshots and a ${dossierBytes}-byte dossier.json written.`);
}
