import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { disableElectronAsar } from './raw_fs.mjs';

disableElectronAsar();

import { startVideoThemeBridge } from './cdp_bridge.mjs';
import { createConfigStore, normalizeMediaPathInput } from './config.mjs';
import { detectFfmpeg, pathsEqual, probeMedia, resolveSafeLibraryFile, startMediaServer, transcodeVideoTo1080p30 } from './media_server.mjs';
import { createSidecarHtml, createSidecarScript } from './sidecar_ui.mjs';
import { createTelemetryEngine, getConversationDirs } from './telemetry.mjs';
import { promises as fsPromises } from 'node:fs';

function installEpipeGuard(proc = process) {
  const isEpipe = err => err?.code === 'EPIPE';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream?.on?.('error', err => { if (!isEpipe(err)) throw err; });
  }
  const fatal = err => {
    if (isEpipe(err)) return;
    try { console.error('[agy-lucid-studio] fatal:', err); } catch {}
    proc.exit(1);
  };
  proc.on('uncaughtException', fatal);
  proc.on('unhandledRejection', fatal);
}

function getProductRoots(dataDir) {
  const defaults = ['antigravity', 'antigravity-ide', 'antigravity-cli'].map(p => join(homedir(), '.gemini', p));
  const out = [];
  const push = d => { if (d && !out.includes(d)) out.push(d); };
  if (dataDir) {
    const root = resolve(dataDir);
    for (let dir = root; dir !== dirname(dir); dir = dirname(dir)) {
      if (basename(dir) === 'sidecar_data') { push(dirname(dir)); break; }
    }
    push(root);
  }
  for (const d of defaults) push(d);
  return out;
}

function pickNextLibraryItem(items, currentPath, random) {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (items.length === 1) return items[0];
  const idx = items.findIndex(item => pathsEqual(item.filePath, currentPath));
  if (random) {
    const pool = idx >= 0 ? items.filter((_, i) => i !== idx) : items;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return items[(idx + 1) % items.length];
}

async function main() {
  installEpipeGuard();
  const configStore = createConfigStore();
  const telemetryEngine = createTelemetryEngine({ conversationDirs: getConversationDirs() });
  let ffmpegAvailable = false;
  void detectFfmpeg().then(ok => { ffmpegAvailable = ok; }).catch(() => {});

  let bridgeRef = null;
  const mediaServer = await startMediaServer({
    mediaDir: configStore.mediaDir,
    onLibraryChanged: async ({ action, item, deletedPath, library }) => {
      if ((action === 'upload' || action === 'transcode') && item?.filePath) {
        configStore.update({ mediaPath: item.filePath, enabled: true });
      } else if (action === 'delete') {
        const cur = configStore.read();
        if (deletedPath && pathsEqual(cur.mediaPath, deletedPath)) {
          configStore.update({ mediaPath: library?.[0]?.filePath || '' });
        }
      }
      void bridgeRef?.tick();
    },
  });

  const buildStatePayload = async () => {
    const cfg = configStore.read();
    const [media, library] = await Promise.all([
      mediaServer.buildMediaUrlForPath(cfg.mediaPath),
      mediaServer.listLibrary(cfg.mediaPath),
    ]);
    return {
      ok: true,
      config: cfg,
      media,
      library,
      mediaBaseUrl: mediaServer.baseUrl,
      mediaToken: mediaServer.token,
      ffmpegAvailable,
    };
  };

  let lastStatus = { cdpState: 'unknown', pageCount: 0, attachedCount: 0, lastError: '' };
  let cachedDash = null;
  let cachedDashAt = 0;
  const readDashboardCached = (force = false) => {
    if (!force && cachedDash && Date.now() - cachedDashAt < 25_000) return cachedDash;
    cachedDash = telemetryEngine.getUsageDashboard();
    cachedDashAt = Date.now();
    return cachedDash;
  };

  const handleAction = async msg => {
    const replyId = msg?.replyId;
    const action = msg?.action;
    try {
      if (action === 'updateConfig') {
        configStore.update(msg?.patch || {});
        const state = await buildStatePayload();
        return { replyId, data: state };
      }
      if (action === 'nextWallpaper' || action === 'randomWallpaper') {
        const cur = configStore.read();
        const items = await mediaServer.listLibrary(cur.mediaPath);
        const picked = pickNextLibraryItem(items, cur.mediaPath, action === 'randomWallpaper');
        if (picked) configStore.update({ mediaPath: picked.filePath, enabled: true });
        const state = await buildStatePayload();
        void bridgeRef?.tick();
        return { replyId, data: state, message: picked ? `已切换壁纸：${picked.fileName}` : '壁纸库暂无可切换文件' };
      }
      if (action === 'deleteWallpaper') {
        const target = resolveSafeLibraryFile(mediaServer.mediaDir, String(msg?.fileName || ''));
        if (!target) return { replyId, data: { ok: false }, message: '非法文件名', isError: true };
        await fsPromises.rm(target, { force: true });
        const cur = configStore.read();
        const items = await mediaServer.listLibrary('');
        if (pathsEqual(cur.mediaPath, target)) {
          configStore.update({ mediaPath: items[0]?.filePath || '' });
        }
        const state = await buildStatePayload();
        void bridgeRef?.tick();
        return { replyId, data: state, message: '已删除壁纸副本' };
      }
      if (action === 'applyLocalPath') {
        const clean = normalizeMediaPathInput(String(msg?.mediaPath || ''));
        const info = await probeMedia(clean);
        if (!info.exists || !info.isSupported) {
          return { replyId, data: { ok: false }, message: '文件不存在或格式不受支持', isError: true };
        }
        configStore.update({ mediaPath: info.filePath, enabled: true });
        const state = await buildStatePayload();
        void bridgeRef?.tick();
        return { replyId, data: state, message: `已应用：${info.fileName}` };
      }
      if (action === 'transcodeMedia') {
        const cur = configStore.read();
        const res = await transcodeVideoTo1080p30(cur.mediaPath, mediaServer.mediaDir);
        if (!res.ok) return { replyId, data: res, message: res.error || '转码失败', isError: true };
        configStore.update({ mediaPath: res.filePath, enabled: true });
        const state = await buildStatePayload();
        void bridgeRef?.tick();
        return { replyId, data: state, message: `转码完成并已启用：${basename(res.filePath)}` };
      }
      if (action === 'resetDefaults') {
        configStore.resetVisualDefaults();
        const state = await buildStatePayload();
        void bridgeRef?.tick();
        return { replyId, data: state, message: '已恢复默认视觉参数' };
      }
      if (action === 'refreshDashboard') {
        const dashboard = readDashboardCached(true);
        void bridgeRef?.tick();
        return { replyId, data: { ok: true, dashboard } };
      }
      if (action === 'refreshState') {
        void bridgeRef?.tick();
        return { replyId, data: await buildStatePayload() };
      }
      return { replyId, data: { ok: false } };
    } catch (err) {
      return { replyId, data: { ok: false, error: err?.message }, message: err?.message || '操作失败', isError: true };
    }
  };

  bridgeRef = startVideoThemeBridge({
    productRoots: getProductRoots(process.env.ANTIGRAVITY_SIDECAR_DATA_DIR || ''),
    getStatePayload: buildStatePayload,
    getTelemetry: async convId => ({
      context: telemetryEngine.getConversationMetrics(String(convId || '').trim()),
      quotas: await telemetryEngine.fetchQuota(),
      dashboard: readDashboardCached(),
    }),
    onInvoke: handleAction,
    onStatus: st => { lastStatus = st; },
  });

  if (process.env.ANTIGRAVITY_SIDECAR_WEB_PORT && process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN?.trim()) {
    const { SidecarApp } = await import('sidecar_sdk');
    const app = new SidecarApp();
    const html = createSidecarHtml();
    const script = createSidecarScript();

    app.page('/', () => html);
    app.page('/app.js', () => script);
    app.api('/api/state', async () => ({ ...(await buildStatePayload()), ...lastStatus }), 'POST');
    app.api('/api/config', async data => ({ ...(await handleAction({ action: 'updateConfig', patch: data || {} })).data, ...lastStatus }), 'POST');
    app.api('/api/wallpaper/next', async () => ({ ...(await handleAction({ action: 'nextWallpaper' })).data, ...lastStatus }), 'POST');
    app.api('/api/wallpaper/random', async () => ({ ...(await handleAction({ action: 'randomWallpaper' })).data, ...lastStatus }), 'POST');
    app.api('/api/reset', async () => ({ ...(await handleAction({ action: 'resetDefaults' })).data, ...lastStatus }), 'POST');
    app.api('/api/open-settings', async () => ({ ok: await bridgeRef.openSettingsInPage() }), 'POST');
    app.api('/api/open-monitor', async () => ({ ok: await bridgeRef.openMonitorInPage() }), 'POST');
    await app.run();
  }

  let stopping = false;
  const shutdown = async reason => {
    if (stopping) return;
    stopping = true;
    console.log('[agy-lucid-studio] stopping:', reason);
    try {
      await bridgeRef?.stop();
      await mediaServer.close();
    } finally {
      process.exit(0);
    }
  };
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => void shutdown(sig));
}

const isEntry = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isEntry) {
  main().catch(err => {
    console.error('[agy-lucid-studio] startup failed:', err);
    process.exit(1);
  });
}
