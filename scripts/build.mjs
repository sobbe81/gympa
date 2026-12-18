import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Both entry points work over file://. Bundle modules and Three.js so local
// origin restrictions never prevent a texture or the 3D scene from loading.
const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const libLicense = read('node_modules/three/LICENSE');
const engine = await build({
  entryPoints: [fileURLToPath(new URL('src/engine.mjs', root))],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  minify: true,
  legalComments: 'none',
  loader: { '.webp': 'dataurl', '.bin': 'binary' },
  banner: { js: '/*! Three.js\n' + libLicense + '*/' },
});
const runtime = engine.outputFiles[0].text;
writeFileSync(new URL('gymnast.js', root), runtime);

const fonts = ['lilita-one', 'titan-one', 'nunito'];
const licenses = fonts.map((name) => read('assets/fonts/' + name + '-LICENSE.txt')).join('\n');
const assets = new Map();
function embed(file) {
  const type = file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.m4a') ? 'audio/mp4' : 'image/webp';
  if (!assets.has(file)) assets.set(file, readFileSync(new URL(file, root)).toString('base64'));
  return 'data:' + type + ';base64,' + assets.get(file);
}
const css = read('style.css').replace(/url\("(assets\/[^"]+)"\)/g, (_, file) => 'url("' + embed(file) + '")');
const code = runtime + '\n;(()=>{\n' + read('game.js') + '\n})();';
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '\n</style>')
  .replace(/src="(assets\/[^"]+)"/g, (_, file) => 'src="' + embed(file) + '"')
  .replace(/^\s*<script defer src="[^"]+"><\/script>\n/gm, '')
  .replace(
    '</body>',
    () =>
      '<script>\n' +
      code.replace(/<\/script/gi, '<\\/script') +
      '\n</script>\n<script type="text/plain" id="font-licenses">\n' +
      licenses +
      '</script>\n</body>'
  );
if (
  html.includes('url("assets/') ||
  html.includes('src="assets/') ||
  /<script[^>]+ src=/.test(html) ||
  html.includes('href="style.css"')
) {
  throw new Error('Bygget innehåller fortfarande externa filer.');
}
const out = new URL('Gympastjarnan.html', root);
writeFileSync(out, html);
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/index.html', root), html);
console.log(fileURLToPath(out), Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
