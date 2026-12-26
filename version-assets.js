const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function versionAssetUrls(html, rootDir) {
  // Only local CSS/JS attributes are rewritten; external resources stay untouched.
  return html.replace(/\b(href|src)=(['"])((?:\/?css\/|\/?js\/)[^'"\s]+)\2/g,
    (attribute, name, quote, reference) => {
      const url = new URL(reference, 'https://build.invalid/');
      if (!/\.(css|js)$/.test(url.pathname)) return attribute;

      const root = path.resolve(rootDir);
      const assetPath = path.resolve(root, `.${url.pathname}`);
      if (!assetPath.startsWith(`${root}${path.sep}`)) {
        throw new Error(`Asset escapes project root: ${reference}`);
      }
      const hash = crypto.createHash('sha256')
        .update(fs.readFileSync(assetPath)).digest('hex').slice(0, 16);
      url.searchParams.set('v', hash);
      const pathname = reference.startsWith('/') ? url.pathname : url.pathname.slice(1);
      return `${name}=${quote}${pathname}${url.search}${url.hash}${quote}`;
    });
}

module.exports = { versionAssetUrls };
