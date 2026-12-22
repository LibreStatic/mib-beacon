import { readFile } from 'node:fs/promises';
import type http from 'node:http';
import path from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'same-origin',
} as const;

/** Serves the built web UI, falling back to its entry page for unknown paths. */
export async function serveStatic(
  webDir: string,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  let urlPath: string;
  try {
    urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]!);
  } catch {
    res.writeHead(400).end('invalid request');
    return;
  }
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(webDir, urlPath);
  if (!filePath.startsWith(`${webDir}${path.sep}`)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream',
    });
    res.end(data);
  } catch {
    // SPA fallback
    try {
      const html = await readFile(path.join(webDir, 'index.html'));
      res
        .writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/html; charset=utf-8' })
        .end(html);
    } catch {
      res
        .writeHead(404)
        .end('Web bundle not built. Run: pnpm --filter @mibbeacon/server build:web');
    }
  }
}
