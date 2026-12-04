import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const targetDir = process.argv.includes('--dist')
  ? path.join(rootDir, 'dist')
  : rootDir;

const requiredFiles = [
  { file: 'index.html', minBytes: 1000 },
  { file: 'config.js', minBytes: 400 },
  { file: 'app.js', minBytes: 2000 },
  { file: 'styles.css', minBytes: 500 },
  { file: 'blogger-integration.js', minBytes: 1500 },
  { file: 'ffmpeg.js', minBytes: 3000 },
  { file: '814.ffmpeg.js', minBytes: 2000 },
  { file: 'ffmpeg.worker.js', minBytes: 3000 },
  { file: 'ffmpeg-util.js', minBytes: 1500 },
  { file: 'ffmpeg-core.js', minBytes: 50000 },
  { file: 'ffmpeg-core.esm.js', minBytes: 50000 },
  { file: 'ffmpeg-core.wasm', minBytes: 20 * 1024 * 1024 },
  { file: 'vendor/jszip.min.js', minBytes: 50000 },
  { file: 'vendor/hls.min.js', minBytes: 100000 },
  { file: 'README.md', minBytes: 1000 },
];

let failed = false;

for (const item of requiredFiles) {
  const fullPath = path.join(targetDir, item.file);
  if (!fs.existsSync(fullPath)) {
    console.error(`[FAIL] Missing file: ${fullPath}`);
    failed = true;
    continue;
  }
  const size = fs.statSync(fullPath).size;
  if (size < item.minBytes) {
    console.error(
      `[FAIL] File too small (${size} bytes < ${item.minBytes}): ${item.file}`
    );
    failed = true;
    continue;
  }
  if (item.file.endsWith('.wasm')) {
    const fd = fs.openSync(fullPath, 'r');
    const magic = Buffer.alloc(4);
    fs.readSync(fd, magic, 0, 4, 0);
    fs.closeSync(fd);
    if (
      magic[0] !== 0x00 ||
      magic[1] !== 0x61 ||
      magic[2] !== 0x73 ||
      magic[3] !== 0x6d
    ) {
      console.error(`[FAIL] Invalid WebAssembly magic header in ${item.file}`);
      failed = true;
      continue;
    }
    console.log(
      `[OK]   ${item.file} (${(size / (1024 * 1024)).toFixed(2)} MB, valid WASM magic 0x0061736d)`
    );
  } else {
    console.log(`[OK]   ${item.file} (${(size / 1024).toFixed(1)} KB)`);
  }
}

if (failed) {
  process.exit(1);
}

console.log(`[PASS] All ${requiredFiles.length} FFmpeg.wasm & static site files verified in ${targetDir}`);
