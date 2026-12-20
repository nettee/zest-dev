const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { version } = require('../package.json');
const {
  scanWorkspace,
  readTaskDetail,
  readProjectDetail
} = require('./dashboard-scanner');
const { ArchiveError, archiveInWorkspace, unarchiveInWorkspace } = require('./dashboard-archive');

const STATIC_DIR = path.join(__dirname, 'dashboard');
const STATIC_FILES = {
  '/': { file: 'index.html', contentType: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', contentType: 'text/html; charset=utf-8' },
  '/styles.css': { file: 'styles.css', contentType: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', contentType: 'application/javascript; charset=utf-8' },
  '/task.js': { file: 'task.js', contentType: 'application/javascript; charset=utf-8' }
};
const TASK_VIEW_ASSET = { file: 'task.html', contentType: 'text/html; charset=utf-8' };
const TASK_ROUTE = /^\/projects\/(?:archived\/)?(?!archived\/)[^/]+\/tasks\/(?:archived\/)?(?!archived\/?$)[^/]+\/?$/;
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
      !['project', 'task'].includes(body.type) || !nonempty(body.project) ||
      (body.type === 'task' && !nonempty(body.task)) ||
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

function sendStatic(res, asset) {
  const filePath = path.join(STATIC_DIR, asset.file);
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
        if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) {
          sendJson(res, 403, { error: 'Cross-origin requests are not allowed' });
          return;
        }
        const body = await readArchiveRequest(req);
        const roots = typeof rootsOrResolver === 'function' ? rootsOrResolver() : rootsOrResolver;
        const move = pathname === '/api/archive' ? archiveInWorkspace : unarchiveInWorkspace;
        sendJson(res, 200, move(roots, body));
        return;
      }

      if (Object.prototype.hasOwnProperty.call(STATIC_FILES, pathname)) {
        sendStatic(res, STATIC_FILES[pathname]);
        return;
      }

      if (TASK_ROUTE.test(pathname)) {
        sendStatic(res, TASK_VIEW_ASSET);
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
