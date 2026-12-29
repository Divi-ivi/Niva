import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_TASKS } from '../src/utils/seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');
const ENV_FILE = path.resolve(__dirname, '../.env');
const PORT = Number(process.env.PORT || 4173);
const DEFAULT_ORIGIN = 'https://niva-j2e3.onrender.com';
const CANONICAL_OG_IMAGE = 'https://niva-j2e3.onrender.com/og-image.png?v=2';

const SEED_TASKS_BY_ID = Object.fromEntries(
  SEED_TASKS.map((t) => [t.id, t])
);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function readProjectIdFromEnv() {
  if (process.env.VITE_FIREBASE_PROJECT_ID) {
    return process.env.VITE_FIREBASE_PROJECT_ID.trim();
  }
  try {
    if (!fs.existsSync(ENV_FILE)) return '';
    const raw = fs.readFileSync(ENV_FILE, 'utf8');
    const match = /^VITE_FIREBASE_PROJECT_ID=(.+)$/m.exec(raw);
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch {
    return '';
  }
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceMetaTag(html, attrName, attrValue, content) {
  const safeContent = escapeHtmlAttr(content);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*\\scontent=)["'][^"']*["']([^>]*>)`,
    'i'
  );
  if (pattern.test(html)) {
    return html.replace(pattern, `$1"${safeContent}"$2`);
  }
  const reversePattern = new RegExp(
    `(<meta\\s+[^>]*content=)["'][^"']*["']([^>]*\\s${attrName}=["']${attrValue}["'][^>]*>)`,
    'i'
  );
  return html.replace(reversePattern, `$1"${safeContent}"$2`);
}

function getRequestOrigin(req) {
  const protoRaw = String(req?.headers?.['x-forwarded-proto'] || 'https');
  const proto = protoRaw.split(',')[0].trim() || 'https';
  const hostRaw = String(
    req?.headers?.['x-forwarded-host'] || req?.headers?.host || ''
  );
  const host = hostRaw.split(',')[0].trim();
  if (!host) return DEFAULT_ORIGIN;
  return `${proto}://${host}`;
}

function formatModeText(task) {
  const raw = String(task?.workMode || task?.mode || 'online').toLowerCase();
  if (raw === 'offline') return 'Offline';
  if (raw === 'either' || raw === 'both') return 'Online / Offline';
  return 'Online';
}

export async function fetchTaskForOg(taskId, { projectId = readProjectIdFromEnv(), fetchImpl = globalThis.fetch } = {}) {
  if (!taskId) return null;

  if (SEED_TASKS_BY_ID[taskId]) {
    const s = SEED_TASKS_BY_ID[taskId];
    return {
      id: s.id,
      title: s.title,
      pay: Number(s.pay || 0),
      mode: formatModeText(s),
      city: s.city || '',
    };
  }

  if (!projectId || typeof fetchImpl !== 'function') return null;

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/(default)/documents/tasks/${encodeURIComponent(taskId)}`;
    const response = await fetchImpl(endpoint, {
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response.ok) return null;
    const doc = await response.json();
    const fields = doc?.fields;
    if (!fields) return null;

    const title = fields.title?.stringValue || '';
    if (!title) return null;

    const pay = Number(
      fields.pay?.integerValue ?? fields.pay?.doubleValue ?? 0
    );
    const rawMode =
      fields.workMode?.stringValue || fields.mode?.stringValue || 'online';
    const city = fields.city?.stringValue || '';

    return {
      id: taskId,
      title,
      pay,
      mode: formatModeText({ workMode: rawMode }),
      city,
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function injectTaskOgMeta(baseHtml, task, origin = DEFAULT_ORIGIN) {
  if (!task || !task.title) return baseHtml;
  const cleanOrigin = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, '');
  const modeLabel = formatModeText(task);
  const citySuffix = task.city ? ` in ${task.city}` : '';
  const ogTitle = `${task.title} — ₹${Number(task.pay || 0)} · Niva`;
  const ogDescription = `${modeLabel} gig on Niva${citySuffix}. Tap to view details and apply.`;
  const ogUrl = `${cleanOrigin}/tasks/${encodeURIComponent(task.id)}`;

  let html = baseHtml;
  html = replaceMetaTag(html, 'property', 'og:title', ogTitle);
  html = replaceMetaTag(html, 'property', 'og:description', ogDescription);
  html = replaceMetaTag(html, 'property', 'og:url', ogUrl);
  html = replaceMetaTag(html, 'property', 'og:image', CANONICAL_OG_IMAGE);
  html = replaceMetaTag(html, 'name', 'twitter:title', ogTitle);
  html = replaceMetaTag(html, 'name', 'twitter:description', ogDescription);
  html = replaceMetaTag(html, 'name', 'twitter:image', CANONICAL_OG_IMAGE);
  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlText(ogTitle)}</title>`
  );
  return html;
}

export async function renderHtmlWithOg(
  baseHtml,
  { origin = DEFAULT_ORIGIN, urlPath = '/', fetchTask = fetchTaskForOg } = {}
) {
  const cleanPath = String(urlPath || '/').split('?')[0] || '/';
  const taskMatch = /^\/tasks\/([^/]+)$/.exec(cleanPath);
  if (!taskMatch || !taskMatch[1] || taskMatch[1] === 'new') {
    return baseHtml;
  }

  let taskId = taskMatch[1];
  try {
    taskId = decodeURIComponent(taskMatch[1]);
  } catch {
    taskId = taskMatch[1];
  }

  const task = await fetchTask(taskId);
  if (!task) {
    return baseHtml;
  }

  return injectTaskOgMeta(baseHtml, task, origin);
}

export function createServerHandler({ fetchTask = fetchTaskForOg } = {}) {
  return async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end('{"ok":true}');
      return;
    }

    let decodedUrl = urlPath;
    try {
      decodedUrl = decodeURIComponent(urlPath);
    } catch {
      decodedUrl = urlPath;
    }
    const normalized = path
      .normalize(decodedUrl)
      .replace(/^(\.\.[/\\])+/, '');
    const candidate = path.join(
      DIST_DIR,
      normalized === '/' ? 'index.html' : normalized
    );

    const filePath =
      candidate.startsWith(DIST_DIR) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
        ? candidate
        : INDEX_FILE;

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Production build not found. Run "npm run build" first.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const baseName = path.basename(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    };
    if (ext === '.html' || ext === '.webmanifest' || baseName === 'sw.js') {
      headers['Cache-Control'] = 'no-cache';
    }

    if (filePath === INDEX_FILE) {
      const baseHtml = fs.readFileSync(INDEX_FILE, 'utf8');
      let rendered = baseHtml;
      try {
        rendered = await renderHtmlWithOg(baseHtml, {
          origin: getRequestOrigin(req),
          urlPath,
          fetchTask,
        });
      } catch {
        rendered = baseHtml;
      }
      res.writeHead(200, headers);
      res.end(rendered);
      return;
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  };
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const server = http.createServer(createServerHandler());
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[niva] serving dist/ on http://0.0.0.0:${PORT}`);
  });
}
