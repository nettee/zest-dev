const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { isDeepStrictEqual } = require('util');
const { setTimeout: delay } = require('timers/promises');
const { expandHome, getHomeDirectory, resolveDashboardOptions } = require('./config');
const { dashboardHost, dashboardUrl } = require('./dashboard-server');
const { version } = require('../package.json');

const binPath = path.resolve(__dirname, '..', 'bin', 'zest-dev.js');
const label = 'com.zest-dev.dashboard';
const unit = 'zest-dev-dashboard.service';
const manager = { darwin: 'launchd', linux: 'systemd' }[process.platform];

function openBrowser(url) {
  let cmd = ['xdg-open', url];
  if (process.platform === 'darwin') cmd = ['open', url];
  if (process.platform === 'win32') cmd = ['cmd', '/c', 'start', '', url];
  const result = spawnSync(cmd[0], cmd.slice(1), { stdio: 'ignore' });
  if (result.status !== 0) {
    console.warn(`Could not open the browser. Visit ${url} (${result.error?.message || result.status}).`);
  }
}

function paths() {
  const home = getHomeDirectory();
  if (!home) throw new Error('HOME is required for dashboard management');
  const dir = process.env.ZEST_DEV_HOME
    ? path.resolve(expandHome(process.env.ZEST_DEV_HOME)) : path.join(home, '.zest-dev');
  const config = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  let servicePath = null;
  if (manager === 'launchd') servicePath = path.join(home, 'Library/LaunchAgents', label + '.plist');
  if (manager === 'systemd') servicePath = path.join(config, 'systemd/user', unit);
  return {
    home, dir, servicePath,
    statePath: path.join(dir, 'dashboard.json'),
    logPath: path.join(dir, 'dashboard.log')
  };
}

function readState() {
  const { statePath } = paths();
  try {
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (!Number.isSafeInteger(state?.pid) || state.pid <= 1 || state.pid > 0x7fffffff) {
      throw new Error(`Invalid PID in ${statePath}`);
    }
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function clearState(pid) {
  if (readState()?.pid === pid) fs.rmSync(paths().statePath, { force: true });
}

function recordDashboardProcess(instance, options) {
  const managedBy = process.env.ZEST_DEV_DASHBOARD_MANAGED;
  if (!managedBy) return;
  if (!['daemon', 'launchd', 'systemd'].includes(managedBy)) {
    throw new Error(`Invalid ZEST_DEV_DASHBOARD_MANAGED: ${managedBy}`);
  }
  const previous = currentState(false);
  if (previous) throw new Error(`Dashboard already running (PID ${previous.pid})`);
  const { dir, statePath } = paths();
  fs.mkdirSync(dir, { recursive: true });
  const state = {
    pid: process.pid, managedBy, version, startedAt: instance.startedAt,
    host: instance.host, port: instance.port, requestedPort: options.port,
    url: instance.url, roots: options.roots, configPath: options.configPath
  };
  const tmp = `${statePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, statePath);
  instance.server.once('close', () => clearState(process.pid));
}

function rotateLog() {
  const { logPath, dir } = paths();
  fs.mkdirSync(dir, { recursive: true });
  if (fs.statSync(logPath, { throwIfNoEntry: false })?.size > 5 * 1024 * 1024) {
    fs.renameSync(logPath, logPath + '.1');
  }
}

function serviceEnv(env, managedBy) {
  const vars = { HOME: env.HOME, PATH: env.PATH, ZEST_DEV_DASHBOARD_MANAGED: managedBy };
  for (const key of ['ZEST_DEV_CONFIG', 'ZEST_DEV_HOME']) {
    if (env[key]) vars[key] = env[key];
  }
  return Object.entries(vars);
}

function xml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function renderLaunchAgentPlist({ nodePath, binPath, args, workingDir, logPath, env }) {
  const argv = [nodePath, binPath, ...args].map(arg => `    <string>${xml(arg)}</string>`);
  const vars = serviceEnv(env, 'launchd').map(([key, value]) =>
    `    <key>${key}</key><string>${xml(value)}</string>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array>
${argv.join('\n')}
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>2</integer>
  <key>WorkingDirectory</key><string>${xml(workingDir)}</string>
  <key>StandardOutPath</key><string>${xml(logPath)}</string>
  <key>StandardErrorPath</key><string>${xml(logPath)}</string>
  <key>EnvironmentVariables</key>
  <dict>
${vars.join('\n')}
  </dict>
</dict>
</plist>
`;
}

function renderSystemdUnit({ nodePath, binPath, args, workingDir, logPath, env }) {
  // ExecStart expands both specifiers (%) and variables ($). Environment
  // expands only specifiers. Path directives take the entire unquoted value.
  const literal = value => {
    if (/[\r\n\0]/.test(value)) throw new Error('Invalid control character in systemd unit');
    return value.replaceAll('%', '%%');
  };
  const quote = value => JSON.stringify(literal(value));
  const argv = [nodePath, binPath, ...args].map(arg => quote(arg).replaceAll('$', () => '$$'));
  const vars = serviceEnv(env, 'systemd').map(([key, value]) => `Environment=${quote(key + '=' + value)}`);
  return `[Unit]
Description=Zest Dev Dashboard

[Service]
WorkingDirectory=${literal(workingDir)}
ExecStart=${argv.join(' ')}
${vars.join('\n')}
Restart=on-failure
RestartSec=2
StandardOutput=append:${literal(logPath)}
StandardError=append:${literal(logPath)}

[Install]
WantedBy=default.target
`;
}

function probeDashboardHealth(host, port, timeoutMs = 750) {
  if (!port) return Promise.resolve(null);
  return new Promise(resolve => {
    const req = http.get({ host: dashboardHost(host), port, path: '/api/health', agent: false }, res => {
      if (res.statusCode !== 200) return req.destroy();
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 1024 * 1024) req.destroy();
      });
      res.on('error', () => resolve(null));
      res.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve(data?.service === 'zest-dev-dashboard' ? data : null);
        } catch {
          resolve(null);
        }
      });
    });
    const timer = setTimeout(() => req.destroy(), timeoutMs);
    req.on('error', () => resolve(null));
    req.on('close', () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

async function checkPort({ host, port }) {
  if (!port) return;
  const health = await probeDashboardHealth(host, port);
  const url = dashboardUrl(host, port);
  if (health) {
    throw new Error(`Unmanaged zest-dev dashboard (PID ${health.pid}) at ${url}. Stop it first or use --port <port>.`);
  }
  await new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', error => reject(error.code === 'EADDRINUSE'
      ? new Error(`EADDRINUSE: ${url} is already in use. Choose another --port.`) : error));
    socket.listen(port, host, () => socket.close(resolve));
  });
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

function requireManager() {
  if (!manager) {
    throw new Error(`Dashboard services are unsupported on ${process.platform}. Use zest-dev dashboard start.`);
  }
}

function runManager(args, query = false) {
  const command = manager === 'launchd' ? 'launchctl' : 'systemctl';
  if (manager === 'systemd') args = ['--user', ...args];
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  if (result.status === 0) return true;
  const detail = result.error?.message || result.stderr?.trim() || result.stdout?.trim() || `exit ${result.status}`;
  if (query) {
    if (manager === 'launchd' && (result.status === 113 || /could not find service|no such process/i.test(detail))) return false;
    if (manager === 'systemd' && [3, 4].includes(result.status) && !/bus/i.test(detail)) return false;
  }
  const hint = manager === 'systemd' ? 'Check the systemd user bus or use zest-dev dashboard start.' : 'Try zest-dev dashboard start.';
  throw new Error(`${command} ${args.join(' ')} failed: ${detail}. ${hint}`);
}

function launchTarget() {
  return `gui/${process.getuid()}/${label}`;
}

function serviceLoaded() {
  return manager === 'launchd' ? runManager(['print', launchTarget()], true)
    : runManager(['is-active', unit], true);
}

function serviceInstalled() {
  const { servicePath } = paths();
  return !!servicePath && !!fs.statSync(servicePath, { throwIfNoEntry: false });
}

function startService(install) {
  if (manager === 'launchd') {
    const loaded = serviceLoaded();
    if (!loaded) runManager(['bootstrap', `gui/${process.getuid()}`, paths().servicePath]);
    runManager(['kickstart', ...(install && loaded ? ['-k'] : []), launchTarget()]);
  } else if (install) {
    runManager(['daemon-reload']);
    runManager(['enable', '--now', unit]);
  } else {
    runManager(['start', unit]);
  }
}

function absoluteRoots(roots) {
  return (roots || []).map(root => path.resolve(expandHome(root)));
}

function dashboardArgs({ cliRoots, cliHost, cliPort }) {
  const args = ['dashboard'];
  if (cliHost !== undefined) args.push('--host', cliHost);
  if (cliPort !== undefined) args.push('--port', String(cliPort));
  args.push(...absoluteRoots(cliRoots));
  return args;
}

function readLogTail(lines) {
  const { logPath } = paths();
  let fd;
  try {
    fd = fs.openSync(logPath, 'r');
    const { size, ino } = fs.fstatSync(fd);
    let pos = size;
    let remaining = lines + 1;
    const chunks = [];
    while (pos && remaining > 0 && lines > 0) {
      const chunk = Buffer.alloc(Math.min(pos, 8192));
      pos -= chunk.length;
      const bytes = fs.readSync(fd, chunk, 0, chunk.length, pos);
      chunks.push(chunk.subarray(0, bytes));
      for (let i = 0; i < bytes; i++) if (chunk[i] === 10) remaining--;
    }
    const body = Buffer.concat(chunks.reverse()).toString();
    const entries = body.split('\n');
    if (entries.at(-1) === '') entries.pop();
    const text = entries.slice(-lines).join('\n') + (body.endsWith('\n') ? '\n' : '');
    return { text, size, ino };
  } catch (error) {
    if (error.code === 'ENOENT') return { text: '', size: 0, ino: null };
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

async function readDashboardLogs({ lines = 50, follow = false } = {}) {
  lines = Number(lines);
  if (!Number.isSafeInteger(lines) || lines < 0) throw new Error('Expected a non-negative integer for --lines');
  let { text, size, ino } = readLogTail(lines);
  if (!follow) return text;
  process.stdout.write(text);
  const { logPath } = paths();
  let stopped = false;
  const stop = () => { stopped = true; };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    while (!stopped) {
      await delay(200);
      const stat = fs.statSync(logPath, { throwIfNoEntry: false });
      if (!stat) continue;
      if (stat.ino !== ino || stat.size < size) size = 0;
      ino = stat.ino;
      if (stat.size > size) {
        const stream = fs.createReadStream(logPath, { start: size, end: stat.size - 1 });
        for await (const chunk of stream) process.stdout.write(chunk);
        size = stat.size;
      }
    }
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}

function currentState(loaded) {
  const state = readState();
  if (!state || isAlive(state.pid)) return state;
  if (!loaded) clearState(state.pid);
  return null;
}

async function getDashboardStatus() {
  const { servicePath, logPath } = paths();
  const installed = serviceInstalled();
  const loaded = installed && serviceLoaded();
  const state = currentState(loaded);
  const target = state || resolveDashboardOptions();
  const health = await probeDashboardHealth(target.host, target.port);
  const owned = state && (!health || state.pid === health.pid);
  const running = !!(owned || health);
  const { host, port } = target;
  return {
    running, healthy: !!health,
    managedBy: owned ? state.managedBy : health ? 'external' : loaded ? manager : null,
    serviceInstalled: installed, serviceLoaded: loaded, servicePath,
    pid: health?.pid ?? state?.pid ?? null,
    url: port ? dashboardUrl(host, port) : null,
    host, port, roots: health?.roots ?? target.roots,
    configPath: target.configPath, logPath,
    startedAt: health?.startedAt ?? state?.startedAt ?? null,
    uptimeSeconds: health?.uptimeSeconds ?? null,
    version: health?.version ?? state?.version ?? version
  };
}

async function waitForReady(managedBy, child) {
  let failure;
  child?.once('error', error => { failure = error.message; });
  const deadline = Date.now() + 8000;
  while (!failure && Date.now() < deadline) {
    if (child && (child.exitCode !== null || child.signalCode)) {
      failure = `child exited (${child.signalCode || child.exitCode})`;
      break;
    }
    const state = readState();
    if (state?.managedBy === managedBy && (!child || state.pid === child.pid)) {
      const health = await probeDashboardHealth(state.host, state.port, 400);
      if (health?.pid === state.pid && isAlive(state.pid)) return { ...state, ...health };
    }
    await delay(100);
  }
  if (child?.pid && child.exitCode === null && !child.signalCode) child.kill('SIGTERM');
  const tail = readLogTail(20).text.trimEnd();
  throw new Error(`Dashboard startup failed: ${failure || 'timed out waiting for health'}. See ${paths().logPath}\n${tail}`);
}

async function startDashboardDaemon(options = {}) {
  const result = await ensureRunning(options);
  if (options.open) openBrowser(result.url);
  return result;
}

async function ensureRunning(options) {
  const { cliRoots, cliHost, cliPort } = options;
  const args = dashboardArgs(options);
  const useService = args.length === 1 && serviceInstalled();
  const state = currentState(useService && serviceLoaded());
  if (state) {
    const health = await probeDashboardHealth(state.host, state.port);
    if (health?.pid !== state.pid) {
      throw new Error(`Dashboard PID ${state.pid} is unhealthy. Check zest-dev dashboard logs or restart.`);
    }
    const conflicts = (cliHost !== undefined && cliHost !== state.host)
      || (cliPort !== undefined && ![state.port, state.requestedPort].includes(Number(cliPort)))
      || (cliRoots?.length && !isDeepStrictEqual(absoluteRoots(cliRoots), health.roots));
    if (conflicts) {
      throw new Error(`Dashboard already running at ${state.url} with different options. Use zest-dev dashboard restart.`);
    }
    return { ...state, ...health };
  }
  const target = resolveDashboardOptions(options);
  if (useService) {
    rotateLog();
    startService(false);
    return waitForReady(manager);
  }
  await checkPort(target);
  rotateLog();
  const fd = fs.openSync(paths().logPath, 'a', 0o600);
  let child;
  try {
    child = spawn(process.execPath, [binPath, ...args], {
      detached: true, stdio: ['ignore', fd, fd],
      env: { ...process.env, ZEST_DEV_DASHBOARD_MANAGED: 'daemon' }
    });
    child.unref();
  } finally {
    fs.closeSync(fd);
  }
  return waitForReady('daemon', child);
}

async function waitForExit(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true;
    await delay(50);
  }
  return !isAlive(pid);
}

async function stopProcess(state) {
  const { pid, host, port } = state;
  if (!isAlive(pid)) return;
  // A stale file can point to a reused PID. Check the listener or, if it
  // isn't responding, the command line before signalling a live process.
  const health = await probeDashboardHealth(host, port);
  if (!isAlive(pid)) return;
  if (health && (health.pid !== pid || health.startedAt !== state.startedAt)) {
    throw new Error(`Dashboard identity changed at ${state.url}. Refusing to signal PID ${pid}.`);
  }
  if (!health) {
    const ps = spawnSync('ps', ['-p', String(pid), '-o', 'state=,command='], { encoding: 'utf8' });
    if (!isAlive(pid)) return;
    const trimmed = ps.stdout.trim();
    const [procState = '', ...cmdParts] = trimmed ? trimmed.split(/\s+/) : [];
    if (ps.status === 0 && procState.startsWith('Z')) {
      await waitForExit(pid, 1000);
      return;
    }
    if (ps.status !== 0 || !cmdParts.join(' ').includes('zest-dev.js dashboard')) {
      throw new Error(`Cannot verify dashboard PID ${pid}. Check ${paths().statePath} before stopping.`);
    }
  }
  for (const [signal, timeout] of [['SIGTERM', 3000], ['SIGKILL', 1000]]) {
    try {
      process.kill(pid, signal);
    } catch (error) {
      if (error.code === 'ESRCH') return;
      throw error;
    }
    if (await waitForExit(pid, timeout)) return;
  }
  throw new Error(`Dashboard PID ${pid} did not exit`);
}

async function stopDashboardDaemon() {
  return stopManaged(serviceInstalled() && serviceLoaded());
}

async function stopManaged(loaded) {
  const state = readState();
  if (loaded) {
    runManager(manager === 'launchd' ? ['bootout', launchTarget()] : ['stop', unit]);
  }
  if (state) {
    if (!loaded || !(await waitForExit(state.pid, 3000))) {
      await stopProcess(state);
    }
    clearState(state.pid);
  }
  if (loaded && manager === 'launchd') {
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && serviceLoaded()) {
      await delay(50);
    }
  }
}

async function restartDashboardDaemon(options = {}) {
  resolveDashboardOptions(options);
  await stopDashboardDaemon();
  return startDashboardDaemon(options);
}

async function installDashboardService(options = {}) {
  requireManager();
  const target = resolveDashboardOptions(options);
  const { home, dir, logPath, servicePath } = paths();
  const env = { ...process.env, HOME: home };
  if (env.ZEST_DEV_CONFIG) env.ZEST_DEV_CONFIG = target.configPath;
  if (env.ZEST_DEV_HOME) env.ZEST_DEV_HOME = dir;
  const render = manager === 'launchd' ? renderLaunchAgentPlist : renderSystemdUnit;
  const contents = render({
    nodePath: process.execPath, binPath, args: dashboardArgs(options),
    workingDir: process.cwd(), logPath, env
  });
  // Query first even on a fresh installation. An unavailable user bus must
  // leave a running detached dashboard and the service files untouched.
  await stopManaged(serviceLoaded());
  await checkPort(target);
  rotateLog();
  fs.mkdirSync(path.dirname(servicePath), { recursive: true });
  fs.writeFileSync(servicePath, contents, { mode: 0o600 });
  startService(true);
  return waitForReady(manager);
}

async function uninstallDashboardService() {
  requireManager();
  if (!serviceInstalled()) return;
  await stopDashboardDaemon();
  if (manager === 'systemd') runManager(['disable', unit]);
  fs.unlinkSync(paths().servicePath);
  if (manager === 'systemd') runManager(['daemon-reload']);
}

module.exports = {
  openBrowser, checkPort, recordDashboardProcess, renderLaunchAgentPlist, renderSystemdUnit, probeDashboardHealth,
  startDashboardDaemon, stopDashboardDaemon, restartDashboardDaemon, getDashboardStatus,
  readDashboardLogs, installDashboardService, uninstallDashboardService
};
