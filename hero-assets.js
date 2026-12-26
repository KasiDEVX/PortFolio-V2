const fs = require('node:fs');
const path = require('node:path');

function applyHeroAssets(html, rootDir) {
  const manifestPath = path.join(rootDir, 'media/hero-assets.json');
  if (!fs.existsSync(manifestPath)) return html;
  const assets = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (![assets.posterWidth, assets.posterHeight].every((value) => Number.isInteger(value) && value > 0)) {
    throw new Error('Invalid hero poster dimensions');
  }
  for (const key of ['desktop', 'mobile', 'poster', ...(assets.posterAvif ? ['posterAvif'] : [])]) {
    if (typeof assets[key] !== 'string' || !/^media\/[a-z0-9.-]+$/.test(assets[key])) {
      throw new Error(`Invalid hero ${key} asset path`);
    }
    fs.accessSync(path.join(rootDir, assets[key]));
  }
  const replaceBlock = (name, content) => {
    const start = `<!-- ${name}:start -->`;
    const end = `<!-- ${name}:end -->`;
    if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} build slot`);
    const from = html.indexOf(start) + start.length;
    const to = html.indexOf(end, from);
    html = html.slice(0, from) + '\n  ' + content + '\n  ' + html.slice(to);
  };
  const config = JSON.stringify({ desktop: assets.desktop, mobile: assets.mobile, poster: assets.poster, posterAvif: assets.posterAvif });
  replaceBlock('hero-assets-config', `<script type="application/json" id="hero-assets-config">${config}</script>`);
  replaceBlock('hero-poster-preload', `<link rel="preload" as="image" href="${assets.posterAvif || assets.poster}" fetchpriority="high" type="${assets.posterAvif ? 'image/avif' : 'image/webp'}" data-hero-preload>`);
  const image = `<img class="hero-poster" src="${assets.poster}" alt="" width="${assets.posterWidth}" height="${assets.posterHeight}" fetchpriority="high" decoding="async" aria-hidden="true">`;
  const poster = assets.posterAvif ? `<picture><source type="image/avif" srcset="${assets.posterAvif}">${image}</picture>` : image;
  replaceBlock('hero-media-markup', `${poster}\n    <video class="hero-video" poster="${assets.posterAvif || assets.poster}" autoplay muted loop playsinline webkit-playsinline preload="none" aria-hidden="true"></video>`);
  return html;
}

module.exports = { applyHeroAssets };
