const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { version } = require('../package.json');
const {
  scanWorkspace,
  readTaskDetail,
  readRoutineDetail,
  readArtifactContent,
  readProjectDetail
} = require('./dashboard-scanner');
const { ArchiveError, archiveInWorkspace, unarchiveInWorkspace } = require('./dashboard-archive');

const STATIC_DIR = path.join(__dirname, 'dashboard');
const SPA_INDEX_ASSET = { file: 'index.html', contentType: 'text/html; charset=utf-8' };
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2'
};
const DETAIL_ROUTE = /^\/projects\/(?:archived\/)?(?!archived\/)[^/]+\/(?:tasks|routines)\/(?:archived\/)?(?!archived\/?$)[^/]+\/?$/;
const MAX_BODY_BYTES = 64 * 1024;

function booleanParam(params, name) {
  const value = params.get(name);
  if (value === null) return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new ArchiveError('INVALID_INPUT', `Invalid boolean parameter: ${name}`);
}

async function readArchiveRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      req.resume();
      const error = new ArchiveError('INVALID_INPUT', 'Request body exceeds 64 KB');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ArchiveError('INVALID_INPUT', 'Invalid JSON body');
  }
  const nonempty = value => typeof value === 'string' && value.trim().length > 0;
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !['project', 'task', 'routine'].includes(body.type) || !nonempty(body.project) ||
      (body.type === 'task' && !nonempty(body.task)) ||
      (body.type === 'routine' && !nonempty(body.routine)) ||
      (body.projectArchived !== undefined && typeof body.projectArchived !== 'boolean')) {
    throw new ArchiveError('INVALID_INPUT', 'Invalid archive request');
  }
  return body;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function resolveStaticAsset(pathname) {
  if (pathname !== '/favicon.svg' && !pathname.startsWith('/assets/')) {
    return null;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    return null;
  }
  const relative = decoded.slice(1);
  if (!relative || relative.split('/').some(seg => seg === '..' || seg === '.')) {
    return null;
  }
  const staticRoot = path.resolve(STATIC_DIR);
  const candidate = path.resolve(staticRoot, relative);
  if (!candidate.startsWith(staticRoot + path.sep)) {
    return null;
  }
  if (!fs.existsSync(candidate)) {
    return null;
  }
  try {
    const stat = fs.statSync(candidate);
    if (!stat.isFile()) return null;
    const realRoot = fs.realpathSync(staticRoot);
    const realCandidate = fs.realpathSync(candidate);
    if (!realCandidate.startsWith(realRoot + path.sep)) {
      return null;
    }
  } catch {
    return null;
  }
  const ext = path.extname(candidate).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) return null;
  return { file: relative, filePath: candidate, contentType };
}

function sendStatic(res, asset) {
  const filePath = asset.filePath || path.join(STATIC_DIR, asset.file);
  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: 'Asset not found' });
    return;
  }
  const content = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': asset.contentType,
    'Cache-Control': 'no-store'
  });
  res.end(content);
}

function dashboardHost(host) {
  if (host === '0.0.0.0') return '127.0.0.1';
  if (host === '::') return '::1';
  return host;
}

function dashboardUrl(host, port) {
  const address = dashboardHost(host);
  return `http://${address.includes(':') ? `[${address}]` : address}:${port}`;
}

function createDashboardServer(rootsOrResolver, meta = {}) {
  const startedAt = meta.startedAt || new Date().toISOString();
  const server = http.createServer(async (req, res) => {
    try {
      const method = req.method || 'GET';
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = parsedUrl.pathname;
      const mutation = pathname === '/api/archive' || pathname === '/api/unarchive';
      if (mutation ? method !== 'POST' : method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }

      if (mutation) {
        // A reverse proxy may terminate TLS before forwarding to this HTTP server.
        const { origin, host } = req.headers;
        if (origin !== undefined && (!host || (origin !== `http://${host}` && origin !== `https://${host}`))) {
          sendJson(res, 403, { error: 'Cross-origin requests are not allowed' });
          return;
        }
        const body = await readArchiveRequest(req);
        const roots = typeof rootsOrResolver === 'function' ? rootsOrResolver() : rootsOrResolver;
        const move = pathname === '/api/archive' ? archiveInWorkspace : unarchiveInWorkspace;
        sendJson(res, 200, move(roots, body));
        return;
      }

      if (pathname === '/' || pathname === '/index.html' || DETAIL_ROUTE.test(pathname)) {
        sendStatic(res, SPA_INDEX_ASSET);
        return;
      }

      const staticAsset = resolveStaticAsset(pathname);
      if (staticAsset) {
        sendStatic(res, staticAsset);
        return;
      }

      const roots = typeof rootsOrResolver === 'function' ? rootsOrResolver() : rootsOrResolver;
      if (pathname === '/api/health') {
        const address = server.address();
        sendJson(res, 200, {
          status: 'ok',
          service: 'zest-dev-dashboard',
          version,
          pid: process.pid,
          host: meta.host || address.address,
          port: address.port,
          roots,
          startedAt,
          uptimeSeconds: Math.floor((Date.now() - Date.parse(startedAt)) / 1000)
        });
        return;
      }

      if (pathname === '/api/overview') {
        sendJson(res, 200, scanWorkspace(roots));
        return;
      }

      if (pathname === '/api/task') {
        const project = parsedUrl.searchParams.get('project');
        const task = parsedUrl.searchParams.get('task');
        if (!project || !task) {
          sendJson(res, 400, { error: 'Missing required query parameters: project, task' });
          return;
        }
        const archived = booleanParam(parsedUrl.searchParams, 'archived');
        const projectArchived = booleanParam(parsedUrl.searchParams, 'projectArchived');
        const detail = readTaskDetail(roots, project, task, archived, projectArchived);
        if (!detail) {
          sendJson(res, 404, { error: 'Task not found' });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }

      if (pathname === '/api/routine') {
        const project = parsedUrl.searchParams.get('project');
        const routine = parsedUrl.searchParams.get('routine');
        if (!project || !routine) {
          sendJson(res, 400, { error: 'Missing required query parameters: project, routine' });
          return;
        }
        const archived = booleanParam(parsedUrl.searchParams, 'archived');
        const projectArchived = booleanParam(parsedUrl.searchParams, 'projectArchived');
        const detail = readRoutineDetail(roots, project, routine, archived, projectArchived);
        if (!detail) {
          sendJson(res, 404, { error: 'Routine not found' });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }

      if (pathname === '/api/artifact') {
        const kind = parsedUrl.searchParams.get('kind');
        const project = parsedUrl.searchParams.get('project');
        const slug = parsedUrl.searchParams.get('slug');
        const artifactPath = parsedUrl.searchParams.get('path');
        if (!kind || !project || !slug || !artifactPath) {
          sendJson(res, 400, { error: 'Missing required query parameters: kind, project, slug, path' });
          return;
        }
        if (kind !== 'task' && kind !== 'routine') {
          sendJson(res, 400, { error: 'Invalid kind parameter: expected task or routine' });
          return;
        }
        const archived = booleanParam(parsedUrl.searchParams, 'archived');
        const projectArchived = booleanParam(parsedUrl.searchParams, 'projectArchived');
        const result = readArtifactContent(roots, {
          kind,
          projectSlug: project,
          slug,
          archived,
          projectArchived,
          relativePath: artifactPath
        });
        if (!result) {
          sendJson(res, 404, { error: 'Artifact not found' });
          return;
        }
        if (result.error === 'INVALID_PATH') {
          sendJson(res, 400, { error: 'Invalid artifact path' });
          return;
        }
        if (result.error === 'FILE_TOO_LARGE') {
          sendJson(res, 413, { error: 'Artifact exceeds 256 KB limit' });
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/project') {
        const project = parsedUrl.searchParams.get('project');
        if (!project) {
          sendJson(res, 400, { error: 'Missing required query parameter: project' });
          return;
        }
        const archived = booleanParam(parsedUrl.searchParams, 'archived');
        const detail = readProjectDetail(roots, project, archived);
        if (!detail) {
          sendJson(res, 404, { error: 'Project not found' });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (error) {
      if (error instanceof ArchiveError) {
        sendJson(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      sendJson(res, 500, { error: error.message || 'Internal server error' });
    }
  });
  return server;
}

function startDashboardServer(rootsOrResolver, options = {}) {
  const host = options.host || '127.0.0.1';
  const port = options.port !== undefined && options.port !== null ? Number(options.port) : 4177;

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${options.port}`);
  }

  const startedAt = new Date().toISOString();
  const server = createDashboardServer(rootsOrResolver, { host, startedAt });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      const url = dashboardUrl(host, boundPort);
      resolve({
        server,
        startedAt,
        host,
        port: boundPort,
        url,
        close: () => new Promise(done => {
          server.close(() => done());
          if (typeof server.closeIdleConnections === 'function') {
            server.closeIdleConnections();
          }
        })
      });
    });
  });
}

module.exports = {
  dashboardHost,
  dashboardUrl,
  createDashboardServer,
  startDashboardServer
};
