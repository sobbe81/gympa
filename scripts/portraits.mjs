// Render the menu and the move illustrations from the same 3D puppets used
// in the hall. Only run this script when the models themselves have changed.
import { build } from 'esbuild';
import { webkit, chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'tm1-'));
const compiled = await build({
  entryPoints: [join(root, 'scripts/studio.mjs')],
  loader: { '.bin': 'binary', '.woff2': 'binary' },
  write: false,
  bundle: true,
});
const b = await (process.env.ENGINE === 'chromium' ? chromium : webkit).launch();
try {
  const p = await b.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error') console.warn(m.text());
  });
  await p.addScriptTag({ content: compiled.outputFiles[0].text });
  for (const name of ['gymnaster', 'portratt', 'grenar-tm1', 'fristaende', 'tavling', 'ovningar', 'frisyrer']) {
    if (process.argv[2] && process.argv[2] !== name) continue;
    const uri = await p.evaluate((name) => window.paint(name), name);
    const png = join(dir, name + '.png');
    writeFileSync(png, Buffer.from(uri.split(',')[1], 'base64'));
    if (process.env.ART_PREVIEW) copyFileSync(png, join(process.env.ART_PREVIEW, name + '.png'));
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '94',
      '-m',
      '6',
      '-sharp_yuv',
      png,
      '-o',
      join(root, 'assets', name + '.webp'),
    ]);
  }
} finally {
  await b.close();
  rmSync(dir, { recursive: true, force: true });
}
