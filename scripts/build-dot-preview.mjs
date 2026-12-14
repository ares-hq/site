import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXPO_WEB_JS = '_expo/static/js/web';
const FINGERPRINTED_JS = /^[\w.-]+[-.][0-9a-f]{16,}\.js$/i;

export function makePreviewHeaders(bundleEntries) {
  const sections = [
    '/*',
    '  X-Robots-Tag: noindex, nofollow',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
  ];

  // A new bundle requested against the previous deployment may receive an
  // HTML fallback. Never cache that fallback as immutable: apply the long TTL
  // only to exact filenames known to exist in this deployment.
  const path = '/' + EXPO_WEB_JS;
  sections.push('', path + '/*', '  Cache-Control: no-store');
  // Cloudflare Pages allows 100 rules total; leave space for the two above.
  if (bundleEntries.length > 0 && bundleEntries.length <= 98 &&
      bundleEntries.every((entry) => entry.isFile() && FINGERPRINTED_JS.test(entry.name))) {
    for (const entry of bundleEntries) {
      sections.push('', path + '/' + entry.name, '  ! Cache-Control', '  Cache-Control: public, max-age=31536000, immutable');
    }
  }
  return sections.join('\n') + '\n';
}

function buildPreview() {
  const expo = join(ROOT, 'node_modules', 'expo', 'bin', 'cli');
  const output = join(ROOT, 'dist');
  const build = spawnSync(process.execPath, [expo, 'export', '--platform', 'web', '--output-dir', output], {
    cwd: ROOT,
    env: { ...process.env, ARES_PREVIEW_ASSETS: '1' },
    stdio: 'inherit',
  });
  if (build.error) throw build.error;
  if (build.status !== 0) process.exit(build.status ?? 1);

  let bundles = [];
  try {
    bundles = readdirSync(join(output, EXPO_WEB_JS), { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const headers = makePreviewHeaders(bundles);
  if (!headers.includes('immutable')) {
    console.warn('Using no-store for preview JavaScript: no safe exact bundle rules were emitted.');
  }
  // Preview-only output. Ordinary production exports do not copy this from public/.
  writeFileSync(join(output, '_headers'), headers, { flag: 'wx' });
  // Only the API endpoints execute Functions; other paths stay static.
  writeFileSync(join(output, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/feedback', '/api/service-status', '/api/practice-schedule', '/api/vision-youtube'], exclude: [] }), { flag: 'wx' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildPreview();
}
