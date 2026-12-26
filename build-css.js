const fs = require('fs');
const path = require('path');
const { versionAssetUrls } = require('./version-assets');
const { applyHeroAssets } = require('./hero-assets');

const CSS_DIR = path.join(__dirname, 'css');
const BUNDLE_FILE = path.join(CSS_DIR, 'bundle.css');

// Modular files in strict load/cascade order
const CSS_FILES = [
  'base.css',
  'loader.css',
  'nav-hero.css',
  'about.css',
  'achievements.css',
  'connect.css',
  'projects.css',
  'footer.css',
  'cursor.css',
  'terminal.css',
  'responsive.css'
];

function minifyCSS(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([\{\}\:\;\,])\s*/g, '$1')
    .replace(/\;(?=\})/g, '')
    .trim();
}

function buildBundle() {
  const startTime = Date.now();
  try {
    const parts = CSS_FILES.map(file => {
      const filePath = path.join(CSS_DIR, file);
      return fs.readFileSync(filePath, 'utf8');
    });

    const concatenated = parts.filter(Boolean).join('\n');
    const minified = minifyCSS(concatenated);
    fs.writeFileSync(BUNDLE_FILE, minified, 'utf8');
    const indexPath = path.join(__dirname, 'index.html');
    const html = fs.readFileSync(indexPath, 'utf8');
    const versionedHtml = versionAssetUrls(applyHeroAssets(html, __dirname), __dirname);
    if (versionedHtml !== html) fs.writeFileSync(indexPath, versionedHtml, 'utf8');
    const elapsed = Date.now() - startTime;
    const sizeKB = (Buffer.byteLength(minified, 'utf8') / 1024).toFixed(1);
    console.log(`[${new Date().toLocaleTimeString()}] \x1b[32m✔ bundle.css built (minified, ${sizeKB} KB) in ${elapsed}ms\x1b[0m`);
  } catch (err) {
    console.error(`\x1b[31m[ERROR] Failed to build bundle:\x1b[0m`, err);
    process.exitCode = 1;
  }
}

// Initial build
buildBundle();

// Watch mode
if (process.argv.includes('--watch') || process.argv.includes('-w')) {
  console.log('\x1b[36m[WATCH] Watching css/ and js/ for changes...\x1b[0m');
  let debounceTimeout = null;

  const rebuild = (eventType, filename) => {
    // Ignore generated output to prevent rebuild loops.
    if (!filename || filename === 'bundle.css' || !/\.(css|js)$/.test(filename)) return;

    clearTimeout(debounceTimeout);
    debounceTimeout = setTimeout(() => {
      console.log(`\x1b[33m[CHANGE] Detected asset edit: ${filename}\x1b[0m`);
      buildBundle();
    }, 100);
  };
  fs.watch(CSS_DIR, rebuild);
  fs.watch(path.join(__dirname, 'js'), rebuild);
}
