const fs = require('fs');
const path = require('path');

function getHomeDirectory() {
  return process.env.HOME || process.env.USERPROFILE || null;
}

function getConfigPath() {
  if (process.env.ZEST_DEV_CONFIG) {
    return path.resolve(process.env.ZEST_DEV_CONFIG);
  }
  const homeDir = getHomeDirectory();
  if (!homeDir) {
    return null;
  }
  return path.join(homeDir, '.zest-dev', 'config.toml');
}

function expandHome(inputPath) {
  if (typeof inputPath !== 'string') return inputPath;
  const homeDir = getHomeDirectory();
  if (!homeDir) return inputPath;
  if (inputPath === '~') return homeDir;
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return path.join(homeDir, inputPath.slice(2));
  }
  return inputPath;
}

function stripComment(line) {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseBasicString(raw, lineNum) {
  let result = '';
  let i = 1; // skip opening quote
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '\\') {
      if (i + 1 >= raw.length) {
        throw new Error(`Invalid escape sequence at line ${lineNum}`);
      }
      const next = raw[i + 1];
      if (next === 'n') result += '\n';
      else if (next === 'r') result += '\r';
      else if (next === 't') result += '\t';
      else if (next === '\\') result += '\\';
      else if (next === '"') result += '"';
      else throw new Error(`Unsupported escape "\\${next}" at line ${lineNum}`);
      i += 2;
      continue;
    }
    if (ch === '"') {
      return { value: result, end: i + 1 };
    }
    result += ch;
    i += 1;
  }
  throw new Error(`Unterminated string at line ${lineNum}`);
}

function parseLiteralString(raw, lineNum) {
  const closeIdx = raw.indexOf("'", 1);
  if (closeIdx === -1) {
    throw new Error(`Unterminated literal string at line ${lineNum}`);
  }
  return { value: raw.slice(1, closeIdx), end: closeIdx + 1 };
}

function parseScalar(raw, lineNum) {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Expected value at line ${lineNum}`);
  }
  if (trimmed.startsWith('"')) {
    const parsed = parseBasicString(trimmed, lineNum);
    if (trimmed.slice(parsed.end).trim()) {
      throw new Error(`Unexpected trailing characters after string at line ${lineNum}`);
    }
    return parsed.value;
  }
  if (trimmed.startsWith("'")) {
    const parsed = parseLiteralString(trimmed, lineNum);
    if (trimmed.slice(parsed.end).trim()) {
      throw new Error(`Unexpected trailing characters after literal string at line ${lineNum}`);
    }
    return parsed.value;
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^[+-]?\d+$/.test(trimmed)) {
    return parseInt(trimmed, 10);
  }
  if (/^[+-]?\d+\.\d+$/.test(trimmed)) {
    return parseFloat(trimmed);
  }
  throw new Error(`Invalid TOML value "${trimmed}" at line ${lineNum}`);
}

function parseArrayContent(content, startLine) {
  const items = [];
  let i = 0;
  let lineNum = startLine;

  function skipWhitespaceAndComments() {
    while (i < content.length) {
      const ch = content[i];
      if (ch === '\n') {
        lineNum += 1;
        i += 1;
      } else if (/\s/.test(ch)) {
        i += 1;
      } else if (ch === '#') {
        while (i < content.length && content[i] !== '\n') i += 1;
      } else {
        break;
      }
    }
  }

  skipWhitespaceAndComments();
  while (i < content.length) {
    const ch = content[i];
    if (ch === '"') {
      const parsed = parseBasicString(content.slice(i), lineNum);
      items.push(parsed.value);
      i += parsed.end;
    } else if (ch === "'") {
      const parsed = parseLiteralString(content.slice(i), lineNum);
      items.push(parsed.value);
      i += parsed.end;
    } else {
      const start = i;
      while (i < content.length && content[i] !== ',' && content[i] !== '#' && content[i] !== '\n') {
        i += 1;
      }
      const token = content.slice(start, i).trim();
      if (!token) {
        throw new Error(`Unexpected token in array at line ${lineNum}`);
      }
      items.push(parseScalar(token, lineNum));
    }

    skipWhitespaceAndComments();
    if (i >= content.length) break;
    if (content[i] !== ',') {
      throw new Error(`Expected "," between array items at line ${lineNum}`);
    }
    i += 1;
    skipWhitespaceAndComments();
  }

  return items;
}

function findMatchingBracket(text) {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  let inComment = false;
  let depth = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inComment) {
      if (ch === '\n') inComment = false;
      continue;
    }
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '#') {
      inComment = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function ensureTable(root, segments) {
  let current = root;
  for (const seg of segments) {
    if (!Object.prototype.hasOwnProperty.call(current, seg)) {
      current[seg] = {};
    } else if (typeof current[seg] !== 'object' || current[seg] === null || Array.isArray(current[seg])) {
      throw new Error(`TOML table conflict for "${segments.join('.')}"`);
    }
    current = current[seg];
  }
  return current;
}

function parseKeyName(rawKey, lineNum) {
  const key = rawKey.trim();
  if (!key) {
    throw new Error(`Empty key at line ${lineNum}`);
  }
  if (key.startsWith('"')) {
    const parsed = parseBasicString(key, lineNum);
    if (key.slice(parsed.end).trim()) {
      throw new Error(`Invalid quoted key "${key}" at line ${lineNum}`);
    }
    return parsed.value;
  }
  if (key.startsWith("'")) {
    const parsed = parseLiteralString(key, lineNum);
    if (key.slice(parsed.end).trim()) {
      throw new Error(`Invalid quoted key "${key}" at line ${lineNum}`);
    }
    return parsed.value;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error(`Invalid key "${key}" at line ${lineNum}`);
  }
  return key;
}

function parseToml(text) {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const root = {};
  let currentTable = root;
  let lineIdx = 0;

  while (lineIdx < lines.length) {
    const lineNum = lineIdx + 1;
    const withoutComment = stripComment(lines[lineIdx]).trim();
    if (!withoutComment) {
      lineIdx += 1;
      continue;
    }

    if (withoutComment.startsWith('[')) {
      if (!withoutComment.endsWith(']')) {
        throw new Error(`Invalid table header "${withoutComment}" at line ${lineNum}`);
      }
      const inner = withoutComment.slice(1, -1).trim();
      if (!inner) {
        throw new Error(`Empty table header at line ${lineNum}`);
      }
      const segments = inner.split('.').map(part => parseKeyName(part, lineNum));
      currentTable = ensureTable(root, segments);
      lineIdx += 1;
      continue;
    }

    const eqIdx = withoutComment.indexOf('=');
    if (eqIdx === -1) {
      throw new Error(`Expected "key = value" at line ${lineNum}`);
    }

    const key = parseKeyName(withoutComment.slice(0, eqIdx), lineNum);
    const rhs = withoutComment.slice(eqIdx + 1).trim();
    if (!rhs) {
      throw new Error(`Missing value for "${key}" at line ${lineNum}`);
    }

    if (rhs.startsWith('[')) {
      let buffer = lines[lineIdx].slice(lines[lineIdx].indexOf('=')).slice(1).trimStart();
      let closeIdx = findMatchingBracket(buffer);
      let scanIdx = lineIdx;

      while (closeIdx === -1) {
        scanIdx += 1;
        if (scanIdx >= lines.length) {
          throw new Error(`Unterminated array for "${key}" starting at line ${lineNum}`);
        }
        buffer += `\n${lines[scanIdx]}`;
        closeIdx = findMatchingBracket(buffer);
      }

      const trailing = stripComment(buffer.slice(closeIdx + 1)).trim();
      if (trailing) {
        throw new Error(`Unexpected trailing characters after array at line ${scanIdx + 1}`);
      }

      const innerContent = buffer.slice(1, closeIdx);
      currentTable[key] = parseArrayContent(innerContent, lineNum);
      lineIdx = scanIdx + 1;
      continue;
    }

    currentTable[key] = parseScalar(rhs, lineNum);
    lineIdx += 1;
  }

  return root;
}

function loadConfig(configPath) {
  const targetPath = configPath ? path.resolve(expandHome(configPath)) : getConfigPath();
  if (!targetPath || !fs.existsSync(targetPath)) {
    return { path: targetPath, exists: false, config: {} };
  }

  const raw = fs.readFileSync(targetPath, 'utf8');
  let config;
  try {
    config = parseToml(raw);
  } catch (error) {
    throw new Error(`Failed to parse config ${targetPath}: ${error.message}`);
  }

  return { path: targetPath, exists: true, config };
}

function resolveDashboardOptions({ cliRoots, cliHost, cliPort, configPath } = {}) {
  const loaded = loadConfig(configPath);
  const dashboardCfg = loaded.config.dashboard;

  if (dashboardCfg !== undefined && (typeof dashboardCfg !== 'object' || dashboardCfg === null || Array.isArray(dashboardCfg))) {
    throw new Error(`Invalid [dashboard] section in ${loaded.path}: expected a table`);
  }

  const cfg = dashboardCfg || {};
  let configRoots;
  if (cfg.roots !== undefined) {
    if (!Array.isArray(cfg.roots) || !cfg.roots.every(r => typeof r === 'string' && r.trim().length > 0)) {
      throw new Error(`Invalid dashboard.roots in ${loaded.path}: expected an array of non-empty strings`);
    }
    configRoots = cfg.roots.map(r => path.resolve(expandHome(r.trim())));
  }

  let configHost;
  if (cfg.host !== undefined) {
    if (typeof cfg.host !== 'string' || !cfg.host.trim()) {
      throw new Error(`Invalid dashboard.host in ${loaded.path}: expected a non-empty string`);
    }
    configHost = cfg.host.trim();
  }

  let configPort;
  if (cfg.port !== undefined) {
    if (!Number.isInteger(cfg.port) || cfg.port < 0 || cfg.port > 65535) {
      throw new Error(`Invalid dashboard.port in ${loaded.path}: expected an integer between 0 and 65535`);
    }
    configPort = cfg.port;
  }

  const hasCliRoots = Array.isArray(cliRoots) && cliRoots.length > 0;
  const roots = hasCliRoots
    ? cliRoots.map(r => path.resolve(expandHome(r)))
    : (configRoots && configRoots.length > 0 ? configRoots : [process.cwd()]);

  const host = cliHost !== undefined ? String(cliHost) : (configHost !== undefined ? configHost : '127.0.0.1');

  let port;
  if (cliPort !== undefined) {
    port = Number(cliPort);
  } else if (configPort !== undefined) {
    port = configPort;
  } else {
    port = 4177;
  }

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${cliPort !== undefined ? cliPort : configPort}`);
  }

  return {
    roots,
    host,
    port,
    configPath: loaded.path,
    configLoaded: loaded.exists
  };
}

// Startup still validates the entire config. Only subsequent edits can fall
// back to a previous successful read, and each bad revision warns just once.
function createDashboardRootsResolver({ configPath, roots }) {
  let revision;
  return () => {
    if (!configPath) return roots;
    try {
      const stat = fs.statSync(configPath, { throwIfNoEntry: false });
      const next = stat ? `${stat.mtimeMs}:${stat.size}:${stat.ino}` : 'absent';
      if (revision !== next) {
        revision = next;
        roots = resolveDashboardOptions({ configPath }).roots;
      }
    } catch (error) {
      console.warn(`Warning: keeping previous dashboard roots. ${error.message}`);
    }
    return roots;
  };
}

module.exports = {
  getHomeDirectory,
  createDashboardRootsResolver,
  getConfigPath,
  expandHome,
  parseToml,
  loadConfig,
  resolveDashboardOptions
};
