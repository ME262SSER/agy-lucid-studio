// Adapted from hongyanmo/agy-beautify (https://github.com/hongyanmo/agy-beautify)
// Copyright (c) 2026 Kaora (hongyanmo) — MIT License
// Modifications Copyright (c) 2026 me262 (ME262SSER) — MIT License

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { INVOKE_BINDING, buildClientBundle } from './client_bundle.mjs';
import { ensureLoopbackNoProxy, loopbackFetch } from './loopback_fetch.mjs';

const execFileAsync = promisify(execFile);
const INTERVAL_MS = 1500;

export function parseWindowsTasklistPids(stdout = '') {
  const pids = new Set();
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = /^"[^"]+","(\d+)"/.exec(line.trim());
    if (m) pids.add(m[1]);
  }
  return pids;
}

export function parseWindowsListeningPortsForPids(netstatStdout = '', pids = new Set()) {
  const pidSet = pids instanceof Set ? pids : new Set((Array.isArray(pids) ? pids : []).map(String));
  const ports = [];
  const seen = new Set();
  for (const line of String(netstatStdout || '').split(/\r?\n/)) {
    const m = /^\s*TCP\s+(?:127\.0\.0\.1|\[::1\]):(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i.exec(line);
    if (!m) continue;
    const port = m[1];
    const pid = m[2];
    const n = Number.parseInt(port, 10);
    if (!pidSet.has(pid) || !Number.isInteger(n) || n < 1024 || n > 65535 || seen.has(port)) continue;
    seen.add(port);
    ports.push(port);
  }
  return ports;
}

export async function discoverHostAntigravityCdpPorts({
  platform = process.platform,
  execFileImpl = execFileAsync,
  excludePids = new Set([String(process.pid)]),
} = {}) {
  try {
    if (platform === 'win32') {
      const [{ stdout: tlOut }, { stdout: nsOut }] = await Promise.all([
        execFileImpl('tasklist', ['/FI', 'IMAGENAME eq Antigravity.exe', '/FO', 'CSV', '/NH'], { timeout: 2500, windowsHide: true }),
        execFileImpl('netstat', ['-ano', '-p', 'tcp'], { timeout: 2500, windowsHide: true }),
      ]);
      const pids = parseWindowsTasklistPids(tlOut);
      for (const ex of excludePids) pids.delete(String(ex));
      return parseWindowsListeningPortsForPids(nsOut, pids);
    }
    if (platform === 'darwin') {
      const { stdout } = await execFileImpl('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-a', '-c', 'Antigravity'], { timeout: 2500 });
      const ports = [];
      for (const line of String(stdout || '').split(/\r?\n/)) {
        const m = /(?:127\.0\.0\.1|\[::1\]|localhost|\*):(\d+)\s+\(LISTEN\)/i.exec(line);
        if (m && !ports.includes(m[1])) ports.push(m[1]);
      }
      return ports;
    }
  } catch {}
  return [];
}

export function resolveDevToolsPortCandidates({
  platform = process.platform,
  env = process.env,
  home = homedir(),
  existsImpl = existsSync,
  statImpl = statSync,
} = {}) {
  const rawFiles = [];
  const pushFile = p => { if (p && !rawFiles.includes(p)) rawFiles.push(p); };
  const directPorts = [];

  if (platform === 'darwin') {
    for (const p of [
      join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Antigravity - Insiders', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Antigravity IDE', 'DevToolsActivePort'),
    ]) pushFile(p);
  } else if (platform === 'win32') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
    for (const p of [
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(appData, 'Antigravity - Insiders', 'DevToolsActivePort'),
      join(appData, 'Antigravity IDE', 'DevToolsActivePort'),
    ]) pushFile(p);
  } else {
    const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
    for (const p of [
      join(xdg, 'Antigravity', 'DevToolsActivePort'),
      join(xdg, 'antigravity', 'DevToolsActivePort'),
      join(home, '.config', 'Antigravity', 'DevToolsActivePort'),
      join(home, '.gemini', 'antigravity', 'DevToolsActivePort'),
    ]) pushFile(p);
    try {
      for (const name of readdirSync('/proc')) {
        if (!/^\d+$/.test(name)) continue;
        const raw = readFileSync(join('/proc', name, 'cmdline'), 'utf8');
        if (!raw || !/antigravity/i.test(raw)) continue;
        for (const a of raw.split('\0')) {
          if (a.startsWith('--remote-debugging-port=')) {
            const p = a.slice('--remote-debugging-port='.length).trim();
            if (/^\d+$/.test(p) && !directPorts.includes(p)) directPorts.push(p);
          }
        }
      }
    } catch {}
  }

  const files = rawFiles
    .filter(p => { try { return existsImpl(p); } catch { return false; } })
    .map(p => {
      let mtimeMs = 0;
      try { mtimeMs = Number(statImpl(p)?.mtimeMs) || 0; } catch {}
      return { path: p, mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(x => x.path);

  return { files, directPorts };
}

export function createComposerOriginResolver(productRoots = [], env = process.env, now = Date.now) {
  let session = null;
  return async function composerOrigin() {
    const address = env.ANTIGRAVITY_LS_ADDRESS;
    const token = env.ANTIGRAVITY_CSRF_TOKEN;
    const match = /^(127\.0\.0\.1|localhost|\[::1\]):([1-9]\d{0,4})$/.exec(address || '');
    if (!match || +match[2] > 65535 || !token) {
      session = null;
      return null;
    }
    for (const root of productRoots) {
      let hub;
      try {
        hub = JSON.parse(readFileSync(join(root, 'daemon', 'hub_' + match[2] + '.json'), 'utf8'));
      } catch {
        continue;
      }
      if (hub?.httpPort !== +match[2]) continue;
      const origins = [new URL('http://127.0.0.1:' + hub.httpPort).origin];
      if (Number.isInteger(hub.httpsPort) && hub.httpsPort >= 1 && hub.httpsPort <= 65535) {
        origins.push(new URL('https://127.0.0.1:' + hub.httpsPort).origin);
      }
      const sig = origins.join('|');
      if (!session || session.address !== address || session.token !== token || session.sig !== sig || session.pid !== hub.pid) {
        session = { address, token, origins, sig, pid: hub.pid, verified: false, retryAt: 0, delay: 3000 };
      }
      if (session.verified) return session.origins;
      if (now() < session.retryAt) return null;
      try {
        const res = await loopbackFetch(`http://${match[1]}:${match[2]}/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-codeium-csrf-token': token },
          body: '{}',
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
        });
        await res.body?.cancel();
        if (res.ok) {
          session.verified = true;
          return session.origins;
        }
      } catch {}
      session.retryAt = now() + session.delay;
      session.delay = Math.min(30_000, session.delay * 2);
      return null;
    }
    return null;
  };
}

export function startVideoThemeBridge({
  productRoots = [],
  portCacheFile = join(homedir(), '.gemini', 'config', 'agy-lucid-studio', 'cdp-port-cache.json'),
  getStatePayload,
  getTelemetry,
  onInvoke,
  onStatus,
} = {}) {
  const owner = Date.now();
  ensureLoopbackNoProxy();
  const sockets = new Map();
  const composerOrigin = createComposerOriginResolver(productRoots);
  const bundle = buildClientBundle(owner);

  let cachedPages = [];
  let lastListAt = 0;
  let lastWorkingPort = '';
  let lastWrittenPort = '';
  let lastProcessScanAt = 0;
  let processScanPorts = [];
  let cdpState = 'unknown';
  let lastErr = '';
  let stopped = false;
  let busy = false;
  let tickQueued = false;

  const logOnce = msg => {
    if (lastErr !== msg) {
      lastErr = msg;
      console.error('[agy-lucid-studio]', msg);
    }
  };

  const readPersistedPort = () => {
    if (!portCacheFile) return '';
    try {
      const obj = JSON.parse(readFileSync(portCacheFile, 'utf8'));
      const p = String(obj?.port || '').trim();
      return /^\d{1,5}$/.test(p) ? p : '';
    } catch { return ''; }
  };

  const writePersistedPort = port => {
    const p = String(port || '').trim();
    if (!portCacheFile || !p || p === lastWrittenPort) return;
    try {
      mkdirSync(dirname(portCacheFile), { recursive: true });
      writeFileSync(portCacheFile, JSON.stringify({ port: p, updatedAt: Date.now() }), 'utf8');
      lastWrittenPort = p;
    } catch {}
  };

  const retire = (entry, id) => {
    if (entry.closed) return;
    entry.closed = true;
    for (const cb of entry.pending.values()) cb(undefined);
    entry.pending.clear();
    try { entry.ws.close(); } catch {}
    if (sockets.get(id) === entry) sockets.delete(id);
  };

  const command = (entry, method, params, timeoutMs = 6000) => new Promise(resolve => {
    if (entry.ws.readyState !== 1) return resolve(undefined);
    const id = entry.nextId++;
    const timer = setTimeout(() => { entry.pending.delete(id); resolve(undefined); }, timeoutMs);
    entry.pending.set(id, msg => { clearTimeout(timer); resolve(msg?.result); });
    try { entry.ws.send(JSON.stringify({ id, method, params })); }
    catch { clearTimeout(timer); entry.pending.delete(id); resolve(undefined); }
  });

  const evaluate = async (entry, context, expression, timeoutMs = 6000, { awaitPromise = false } = {}) => {
    if (!context || context !== entry.context) return undefined;
    const res = await command(entry, 'Runtime.evaluate', {
      uniqueContextId: context,
      expression,
      returnByValue: true,
      ...(awaitPromise ? { awaitPromise: true } : {}),
    }, timeoutMs);
    return res?.result?.value;
  };

  const connect = async target => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const entry = {
      ws, pending: new Map(), nextId: 1, context: null, frameId: null,
      lastStateJson: '', lastTeleJson: '', convId: '',
      origin: new URL(target.url).origin, closed: false,
    };
    await new Promise((resolve, reject) => {
      const fail = m => { clearTimeout(timer); retire(entry, target.id); reject(new Error(m)); };
      const timer = setTimeout(() => fail('ws timeout'), 3000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => fail('ws error');
    });
    if (stopped) { retire(entry, target.id); throw new Error('stopped'); }

    ws.onmessage = event => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.method === 'Runtime.executionContextCreated') {
          const ctx = msg.params.context;
          if (ctx.auxData?.isDefault && ctx.auxData.frameId === entry.frameId) {
            entry.context = ctx.origin === entry.origin ? ctx.uniqueId : null;
            entry.lastStateJson = '';
            entry.lastTeleJson = '';
          }
        } else if (
          msg.method === 'Runtime.executionContextsCleared'
          || (msg.method === 'Runtime.executionContextDestroyed' && msg.params.executionContextUniqueId === entry.context)
        ) {
          entry.context = null;
        } else if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === INVOKE_BINDING) {
          Promise.resolve()
            .then(() => onInvoke?.(JSON.parse(msg.params.payload)))
            .then(fb => {
              if (fb?.replyId && entry.context) {
                void evaluate(
                  entry,
                  entry.context,
                  `globalThis.__AGY_LUCID_STUDIO__?.resolveInvoke(${JSON.stringify(fb.replyId)},${JSON.stringify(fb.data ?? null)})`,
                  10000,
                );
              }
              if (fb?.message && entry.context) {
                void evaluate(
                  entry,
                  entry.context,
                  `globalThis.__AGY_LUCID_STUDIO__?.notify(${JSON.stringify(fb.message)},${Boolean(fb.isError)})`,
                );
              }
            })
            .catch(() => {});
        }
        const cb = entry.pending.get(msg.id);
        if (cb) { entry.pending.delete(msg.id); cb(msg); }
      } catch {}
    };
    ws.onerror = ws.onclose = () => retire(entry, target.id);
    sockets.set(target.id, entry);

    const tree = await command(entry, 'Page.getFrameTree', {});
    entry.frameId = tree?.frameTree?.frame?.id;
    if (!entry.frameId || !(await command(entry, 'Runtime.enable', {}))) {
      retire(entry, target.id);
      throw new Error('could not attach Runtime');
    }
    await command(entry, 'Runtime.addBinding', { name: INVOKE_BINDING });
    return entry;
  };

  const isSameLoopbackOrigin = (targetUrl, expectedOrigins) => {
    const list = Array.isArray(expectedOrigins) ? expectedOrigins : (expectedOrigins ? [expectedOrigins] : []);
    if (!list.length) return false;
    try {
      const tu = new URL(targetUrl);
      const loopHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
      if (!loopHosts.has(tu.hostname.toLowerCase())) return false;
      for (const exp of list) {
        try {
          const eu = new URL(exp);
          if (tu.protocol === eu.protocol && tu.port === eu.port && loopHosts.has(eu.hostname.toLowerCase())) return true;
        } catch {}
      }
    } catch {}
    return false;
  };

  const listPages = async () => {
    const now = Date.now();
    if (lastListAt && now - lastListAt < 4000) return cachedPages;
    const { files, directPorts } = resolveDevToolsPortCandidates();
    const portCandidates = [];
    const seenPorts = new Set();
    const addPort = p => {
      const s = String(p || '').trim();
      if (/^\d{1,5}$/.test(s) && Number(s) >= 1 && Number(s) <= 65535 && !seenPorts.has(s)) {
        seenPorts.add(s);
        portCandidates.push(s);
      }
    };
    for (const file of files) {
      try { addPort(readFileSync(file, 'utf8').split(/\r?\n/)[0].trim()); } catch {}
    }
    for (const dp of directPorts) addPort(dp);
    for (const entry of sockets.values()) {
      try { if (!entry.closed && entry.ws?.url) addPort(new URL(entry.ws.url).port); } catch {}
    }
    for (const t of cachedPages) {
      try { if (t?.webSocketDebuggerUrl) addPort(new URL(t.webSocketDebuggerUrl).port); } catch {}
    }
    if (lastWorkingPort) addPort(lastWorkingPort);
    const persisted = readPersistedPort();
    if (persisted) addPort(persisted);

    let hadEndpoint = false;
    const probePort = async port => {
      const res = await loopbackFetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const targets = await res.json();
      if (!Array.isArray(targets)) throw new Error('invalid /json/list');
      hadEndpoint = true;
      const origin = await composerOrigin();
      const loopHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
      const matched = targets.filter(t => {
        if (!origin || t?.type !== 'page' || typeof t.id !== 'string' || !t.id || !URL.canParse(t.url) || !isSameLoopbackOrigin(t.url, origin) || !URL.canParse(t.webSocketDebuggerUrl)) return false;
        const ws = new URL(t.webSocketDebuggerUrl);
        return ws.protocol === 'ws:' && Number(ws.port) === Number(port) && loopHosts.has(ws.hostname.toLowerCase()) && ws.pathname === '/devtools/page/' + t.id;
      });
      if (origin && matched.length === 0 && targets.some(t => t?.type === 'page')) return null;
      cachedPages = matched;
      lastListAt = now;
      cdpState = origin ? 'ok' : 'unverified';
      if (matched.length > 0) {
        lastWorkingPort = String(port);
        writePersistedPort(port);
      }
      const ids = new Set(cachedPages.map(t => t.id));
      for (const [id, entry] of sockets) if (!ids.has(id) || !isSameLoopbackOrigin(entry.origin, origin)) retire(entry, id);
      return cachedPages;
    };

    let lastFetchErr = null;
    for (const port of portCandidates) {
      try {
        const res = await probePort(port);
        if (res !== null) return res;
      } catch (err) {
        lastFetchErr = err;
        if (String(port) === lastWorkingPort) lastWorkingPort = '';
      }
    }

    if (now - lastProcessScanAt >= 15_000) {
      lastProcessScanAt = now;
      processScanPorts = await discoverHostAntigravityCdpPorts();
    }
    let probedExtra = false;
    for (const port of processScanPorts) {
      if (seenPorts.has(String(port))) continue;
      addPort(port);
      probedExtra = true;
      try {
        const res = await probePort(port);
        if (res !== null) return res;
      } catch (err) { lastFetchErr = err; }
    }

    if (!files.length && !directPorts.length && !hadEndpoint && !probedExtra) {
      cdpState = 'missing';
      logOnce('DevToolsActivePort not found (launch with --remote-debugging-port=0)');
      return [];
    }
    cdpState = 'unreachable';
    logOnce('CDP list failed: ' + (lastFetchErr?.message || 'unreachable'));
    return [];
  };

  const tick = async () => {
    if (stopped) return;
    if (busy) { tickQueued = true; return; }
    busy = true;
    try {
      const pages = await listPages();
      const baseState = await getStatePayload();
      let okPages = 0;

      for (const target of pages) {
        if (stopped) break;
        try {
          const entry = sockets.get(target.id) || (await connect(target));
          const ctx = entry.context;
          if (!ctx) continue;
          const status = await evaluate(entry, ctx, `globalThis.__AGY_LUCID_STUDIO__ ? { owner: globalThis.__AGY_LUCID_STUDIO__.owner, hash: globalThis.__AGY_LUCID_STUDIO__.hash, convId: globalThis.__AGY_LUCID_STUDIO__.readConversationId() } : null`);
          if (status === undefined || stopped) continue;
          if (status?.owner > owner) { await stop(); return; }

          let convId = status?.convId || '';
          const needInject = !status || status.owner !== owner || status.hash !== bundle.hash;
          if (needInject) {
            const installed = await evaluate(entry, ctx, bundle.code);
            if (installed === 'superseded') { await stop(); return; }
            if (!installed) continue;
            entry.lastStateJson = '';
            entry.lastTeleJson = '';
            convId = (await evaluate(entry, ctx, `globalThis.__AGY_LUCID_STUDIO__?.readConversationId() || ''`)) || '';
          }

          const tele = getTelemetry ? await getTelemetry(convId) : null;
          const fullStateJson = JSON.stringify({ ...baseState, telemetry: tele });
          if (entry.lastStateJson !== fullStateJson) {
            await evaluate(entry, ctx, `globalThis.__AGY_LUCID_STUDIO__?.applyState(${fullStateJson})`);
            entry.lastStateJson = fullStateJson;
            entry.lastTeleJson = JSON.stringify(tele);
          } else if (tele) {
            const teleJson = JSON.stringify(tele);
            if (entry.lastTeleJson !== teleJson) {
              await evaluate(entry, ctx, `globalThis.__AGY_LUCID_STUDIO__?.updateTelemetry(${teleJson})`);
              entry.lastTeleJson = teleJson;
            }
          }
          entry.convId = convId || '';
          okPages++;
          lastErr = '';
        } catch (err) {
          const entry = sockets.get(target.id);
          if (entry) retire(entry, target.id);
          logOnce('page ' + target.id + ': ' + err.message);
        }
      }
      onStatus?.({ cdpState, pageCount: pages.length, attachedCount: okPages, lastError: lastErr });
    } finally {
      busy = false;
      if (tickQueued && !stopped) {
        tickQueued = false;
        void tick();
      }
    }
  };

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    await Promise.all([...sockets].map(async ([id, entry]) => {
      try { await evaluate(entry, entry.context, `globalThis.__AGY_LUCID_STUDIO__?.owner===${owner}&&globalThis.__AGY_LUCID_STUDIO__.dispose()`); }
      finally { retire(entry, id); }
    }));
  };

  const openSettingsInPage = async () => {
    for (const entry of sockets.values()) {
      if (!entry.context || entry.closed) continue;
      await evaluate(entry, entry.context, `globalThis.__AGY_LUCID_STUDIO__?.openSettingsTab()`);
      return true;
    }
    return false;
  };

  const openMonitorInPage = async () => {
    for (const entry of sockets.values()) {
      if (!entry.context || entry.closed) continue;
      await evaluate(entry, entry.context, `globalThis.__AGY_LUCID_STUDIO__?.openMonitor()`);
      return true;
    }
    return false;
  };

  const timer = setInterval(() => { void tick(); }, INTERVAL_MS);
  timer.unref?.();
  void tick();

  return {
    tick,
    stop,
    openSettingsInPage,
    openMonitorInPage,
    status: () => cdpState,
    lastError: () => lastErr,
    attachedPages: () => [...sockets.values()].filter(e => e.context && !e.closed).length,
  };
}
