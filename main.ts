// main.ts — hands the Starlight Survey game in.
//
// It copies game/ and screenshots/ from this repository into the output
// directory (MAKEFUN_OUTPUT_DIR when the grader sets it, /output otherwise)
// and writes /output/dossier.json with buildDossier from the kit library.
//
// Rules this program keeps, because the grader's /output is a mount point:
//   - it never deletes, moves or chmods the output directory itself; it
//     only clears the entries inside it;
//   - copied files are 0644 and copied directories 0755, so a second run
//     (and the grader, running as another user) can read them;
//   - both runs write byte-identical bytes: nothing here carries a clock,
//     a random value or an absolute path;
//   - inputs past the bounty's caps are refused up front with a clear
//     error instead of failing halfway through a copy.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------------ limits

/** The caps RULES.txt sets for this bounty, checked before any copy. */
const GAME_MAX_BYTES = 48 * 1024 * 1024;
const GAME_MAX_FILES = 993;
const SCREENSHOT_MAX = 4;
const SCREENSHOT_MAX_BYTES = 256 * 1024;
const DOSSIER_MAX_BYTES = 1.5 * 1024 * 1024;

/** Refuse an input tree that is past the caps, naming the cap it broke. */
function checkInputSizes(repoRoot: string): void {
  const gameDir = join(repoRoot, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    throw new Error('game/: no such directory — the entry must carry game/ with index.html at its root');
  }
  let files = 0;
  let bytes = 0;
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const st = statSync(path);
      if (st.isDirectory()) {
        walk(path);
      } else if (st.isFile()) {
        files += 1;
        bytes += st.size;
      } else {
        throw new Error(`${path}: not a plain file or directory`);
      }
    }
  };
  walk(gameDir);
  if (files > GAME_MAX_FILES) {
    throw new Error(`game/: ${files} files, over the ${GAME_MAX_FILES} allowed`);
  }
  if (bytes > GAME_MAX_BYTES) {
    throw new Error(`game/: ${bytes} bytes, over the ${GAME_MAX_BYTES} allowed`);
  }
  const indexHtml = join(gameDir, 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error('game/index.html: no such file — a game needs its page at game/index.html');
  }
  if (statSync(indexHtml).size > 1024 * 1024) {
    throw new Error('game/index.html: over the 1 MiB a page may be');
  }

  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    throw new Error('screenshots/: no such directory — the entry must carry 3 or 4 screenshots');
  }
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
  if (shots.length < 3 || shots.length > SCREENSHOT_MAX) {
    throw new Error(`screenshots/: ${shots.length} images, but the bounty needs 3 or 4`);
  }
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!statSync(path).isFile()) throw new Error(`screenshots/${name}: not a file`);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name)) {
      throw new Error(`screenshots/${name}: a name the gate will not accept`);
    }
    const size = statSync(path).size;
    if (size > SCREENSHOT_MAX_BYTES) {
      throw new Error(`screenshots/${name}: ${size} bytes, over the ${SCREENSHOT_MAX_BYTES} allowed`);
    }
    const magic = readFileSync(path).subarray(0, 3);
    const isPng = magic[0] === 0x89 && magic[1] === 0x50 && magic[2] === 0x4e;
    const isJpeg = magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff;
    if (!isPng && !isJpeg) {
      throw new Error(`screenshots/${name}: neither a PNG nor a JPEG`);
    }
  }
}

/** Clear only the entries inside a directory, never the directory itself. */
function clearInside(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Copy a tree so every file is 0644 and every directory 0755. */
function copyTreeReadable(src: string, dest: string): void {
  cpSync(src, dest, { recursive: true });
  const setModes = (dir: string): void => {
    chmodSync(dir, 0o755);
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        setModes(path);
      } else {
        chmodSync(path, 0o644);
      }
    }
  };
  setModes(dest);
}

// ------------------------------------------------------------------ entry

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : resolve('/output');

checkInputSizes(repoRoot);
clearInside(outputDir);
copyTreeReadable(join(repoRoot, 'game'), join(outputDir, 'game'));
copyTreeReadable(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: SCREENSHOT_MAX, max_bytes: SCREENSHOT_MAX_BYTES },
  game_max_files: GAME_MAX_FILES,
  game_max_bytes: GAME_MAX_BYTES,
});
if (dossier.length > DOSSIER_MAX_BYTES) {
  throw new Error(`dossier.json: ${dossier.length} bytes, over the ${DOSSIER_MAX_BYTES} allowed`);
}
writeFileSync(join(outputDir, 'dossier.json'), dossier);
