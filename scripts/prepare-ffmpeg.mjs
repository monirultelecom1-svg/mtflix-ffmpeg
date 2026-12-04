import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const nmDir = path.join(rootDir, 'node_modules');
const buildDist = process.argv.includes('--dist');
const distDir = path.join(rootDir, 'dist');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyChecked(srcRel, destPath) {
  const srcPath = path.join(nmDir, srcRel);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing required npm package asset: ${srcPath}`);
  }
  ensureDir(path.dirname(destPath));
  fs.copyFileSync(srcPath, destPath);
  return fs.statSync(destPath).size;
}

// Build a single-file self-contained ESM Web Worker from @ffmpeg/ffmpeg/dist/esm/
// so cross-origin loading from Blogger (via Blob URL + { type: 'module' }) has zero relative import failures.
function buildStandaloneEsmWorker(destPath) {
  const esmDir = path.join(nmDir, '@ffmpeg/ffmpeg/dist/esm');
  const constCode = fs
    .readFileSync(path.join(esmDir, 'const.js'), 'utf8')
    .replace(/export\s+/g, '');
  const errorsCode = fs
    .readFileSync(path.join(esmDir, 'errors.js'), 'utf8')
    .replace(/export\s+/g, '');
  const workerRaw = fs.readFileSync(path.join(esmDir, 'worker.js'), 'utf8');
  const strippedWorker = workerRaw
    .replace(/^\s*import\s+\{[^}]+\}\s+from\s+["']\.\/const\.js["'];?\s*$/gm, '')
    .replace(/^\s*import\s+\{[^}]+\}\s+from\s+["']\.\/errors\.js["'];?\s*$/gm, '');

  const bundled = [
    '// Self-contained ESM Worker generated from @ffmpeg/ffmpeg@0.12.15/dist/esm/worker.js',
    constCode.trim(),
    errorsCode.trim(),
    strippedWorker.trim(),
  ].join('\n\n');

  ensureDir(path.dirname(destPath));
  fs.writeFileSync(destPath, bundled, 'utf8');
  return fs.statSync(destPath).size;
}

const runtimeMappings = [
  ['@ffmpeg/ffmpeg/dist/umd/ffmpeg.js', 'ffmpeg.js'],
  ['@ffmpeg/ffmpeg/dist/umd/814.ffmpeg.js', '814.ffmpeg.js'],
  ['@ffmpeg/util/dist/umd/index.js', 'ffmpeg-util.js'],
  ['@ffmpeg/core/dist/umd/ffmpeg-core.js', 'ffmpeg-core.js'],
  ['@ffmpeg/core/dist/esm/ffmpeg-core.js', 'ffmpeg-core.esm.js'],
  ['@ffmpeg/core/dist/umd/ffmpeg-core.wasm', 'ffmpeg-core.wasm'],
  ['jszip/dist/jszip.min.js', 'vendor/jszip.min.js'],
  ['hls.js/dist/hls.min.js', 'vendor/hls.min.js'],
];

console.log('[mtflix-ffmpeg] Preparing official FFmpeg.wasm runtime files...');

for (const [srcRel, destRel] of runtimeMappings) {
  const size = copyChecked(srcRel, path.join(rootDir, destRel));
  console.log(`  copied ${destRel} (${(size / 1024).toFixed(1)} KB)`);
}

const workerSize = buildStandaloneEsmWorker(path.join(rootDir, 'ffmpeg.worker.js'));
console.log(`  built  ffmpeg.worker.js (${(workerSize / 1024).toFixed(1)} KB)`);

if (buildDist) {
  console.log('[mtflix-ffmpeg] Assembling static GitHub Pages dist/ directory...');
  if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  ensureDir(distDir);

  const staticEntries = [
    'index.html',
    'styles.css',
    'config.js',
    'app.js',
    'blogger-integration.js',
    'ffmpeg.js',
    '814.ffmpeg.js',
    'ffmpeg.worker.js',
    'ffmpeg-util.js',
    'ffmpeg-core.js',
    'ffmpeg-core.esm.js',
    'ffmpeg-core.wasm',
    '.nojekyll',
    'README.md',
  ];

  for (const entry of staticEntries) {
    const src = path.join(rootDir, entry);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing static site file for dist/: ${entry}`);
    }
    fs.copyFileSync(src, path.join(distDir, entry));
  }

  for (const dirName of ['vendor', 'examples']) {
    const srcSub = path.join(rootDir, dirName);
    if (fs.existsSync(srcSub)) {
      fs.cpSync(srcSub, path.join(distDir, dirName), { recursive: true, force: true });
    }
  }
  console.log('[mtflix-ffmpeg] dist/ build complete.');
}
