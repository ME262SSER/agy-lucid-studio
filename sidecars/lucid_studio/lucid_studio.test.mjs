import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

import { buildClientBundle } from './client_bundle.mjs';
import { DEFAULTS, createConfigStore, getDefaultMediaDir, normalizeConfig } from './config.mjs';
import { startMediaServer } from './media_server.mjs';
import { createSidecarHtml, createSidecarScript } from './sidecar_ui.mjs';

test('config.mjs normalizes/clamps values, persists atomically, picks newest media, and honors AGY_LUCID_STUDIO_MEDIA_DIR', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-vt-cfg-'));
  const prevEnv = process.env.AGY_LUCID_STUDIO_MEDIA_DIR;
  try {
    const mediaDir = join(dir, 'media');
    const cfgFile = join(dir, 'cfg', 'config.json');
    mkdirSync(mediaDir, { recursive: true });
    const olderMp4 = join(mediaDir, 'older.mp4');
    const newerMp4 = join(mediaDir, 'newer.mp4');
    writeFileSync(olderMp4, 'older');
    writeFileSync(newerMp4, 'newer');
    utimesSync(olderMp4, new Date(1700000000_000), new Date(1700000000_000));
    utimesSync(newerMp4, new Date(1700000060_000), new Date(1700000060_000));

    process.env.AGY_LUCID_STUDIO_MEDIA_DIR = mediaDir;
    assert.equal(getDefaultMediaDir(), resolve(mediaDir));

    const store = createConfigStore({ configFile: cfgFile, mediaDir });
    const initial = store.read();
    assert.equal(initial.enabled, true);
    assert.equal(initial.liquidGlass, true);
    assert.equal(initial.dockEnabled, true);
    assert.equal(initial.monitorEnabled, true);
    assert.equal(initial.mediaPath, newerMp4);
    assert.equal(existsSync(cfgFile), true);

    const updated = store.update({
      dimOpacity: 99,
      blurPx: -5,
      playbackRate: 4.5,
      autoCompactThreshold: 120,
      dockCollapsed: true,
      dockPoolPref: 1,
      monitorEnabled: false,
    });
    assert.equal(updated.dimOpacity, 0.85);
    assert.equal(updated.blurPx, 0);
    assert.equal(updated.playbackRate, 2.0);
    assert.equal(updated.autoCompactThreshold, 95);
    assert.equal(updated.dockCollapsed, true);
    assert.equal(updated.dockPoolPref, 1);
    assert.equal(updated.monitorEnabled, false);

    const store2 = createConfigStore({ configFile: cfgFile, mediaDir });
    assert.equal(store2.read().dockCollapsed, true);
    assert.equal(store2.read().monitorEnabled, false);
    assert.equal(store2.read().dimOpacity, 0.85);
    assert.equal(normalizeConfig({ rotateOrder: 'invalid' }, DEFAULTS).rotateOrder, 'sequential');
  } finally {
    if (prevEnv === undefined) delete process.env.AGY_LUCID_STUDIO_MEDIA_DIR;
    else process.env.AGY_LUCID_STUDIO_MEDIA_DIR = prevEnv;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('media_server.mjs enforces token auth, HTTP 206 byte ranges, CORS, upload, list, delete & path-traversal rejection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-vt-srv-'));
  const mediaDir = join(dir, 'media');
  mkdirSync(mediaDir, { recursive: true });
  const sampleBytes = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  writeFileSync(join(mediaDir, 'sample.mp4'), sampleBytes);

  const srv = await startMediaServer({ mediaDir });
  try {
    // 1. Missing or invalid token -> 403
    const unauth = await fetch(`${srv.baseUrl}/library`);
    assert.equal(unauth.status, 403);

    // 2. OPTIONS CORS preflight
    const opt = await fetch(`${srv.baseUrl}/media/sample.mp4?token=${srv.token}`, { method: 'OPTIONS' });
    assert.equal(opt.status, 204);
    assert.equal(opt.headers.get('access-control-allow-origin'), '*');
    assert.equal(opt.headers.get('cross-origin-resource-policy'), 'cross-origin');

    // 3. HTTP 206 Partial Content range request
    const rangeRes = await fetch(`${srv.baseUrl}/media/sample.mp4?token=${srv.token}`, {
      headers: { Range: 'bytes=10-19' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(rangeRes.headers.get('content-range'), `bytes 10-19/${sampleBytes.length}`);
    assert.equal(await rangeRes.text(), 'ABCDEFGHIJ');

    // 4. Path traversal rejected
    const trav = await fetch(`${srv.baseUrl}/media/..%2F..%2Fetc%2Fpasswd?token=${srv.token}`);
    assert.equal(trav.status, 400);

    // 5. Upload, list & delete
    const upRes = await fetch(`${srv.baseUrl}/upload?name=test-pic.png&token=${srv.token}`, {
      method: 'POST',
      body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    });
    assert.equal(upRes.status, 200);
    const upJson = await upRes.json();
    assert.equal(upJson.ok, true);
    assert.equal(upJson.item.fileName, 'test-pic.png');
    assert.equal(upJson.library.length, 2);

    const delRes = await fetch(`${srv.baseUrl}/library/test-pic.png?token=${srv.token}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.ok, true);
    assert.equal(delJson.library.length, 1);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('client_bundle.mjs & sidecar_ui.mjs compile cleanly and implement fused dock, Liquid Glass & Monitor Dashboard', () => {
  const bundle = buildClientBundle(999);
  assert.doesNotThrow(() => new vm.Script(bundle.code));
  assert.ok(bundle.code.includes("ROOT_ID = 'agy-vt-root'"));
  assert.ok(bundle.code.includes("DOCK_HOST_ID = 'agy-vt-dock-host'"));
  assert.ok(bundle.code.includes("MONITOR_NAV_ID = 'agy-vt-monitor-nav'"));
  assert.ok(bundle.code.includes("MONITOR_OVERLAY_ID = 'agy-vt-monitor-overlay'"));
  assert.ok(bundle.code.includes('Token 与费用监控台'));
  assert.ok(bundle.code.includes('monCurrency'));
  assert.ok(bundle.code.includes('调用明细'));
  assert.ok(bundle.code.includes('工具与耗时'));
  assert.ok(bundle.code.includes('全部会话'));
  assert.ok(bundle.code.includes('feDisplacementMap'));
  assert.ok(bundle.code.includes('studio-trigger'));
  assert.ok(bundle.code.includes('pill-row'));
  assert.ok(bundle.code.includes('M6 19a8.5 8.5 0 1 1 12 0'));
  assert.equal(bundle.code.includes('✦'), false);
  assert.equal(bundle.code.includes('agy-beautify-capsule-host'), false);
  assert.equal(bundle.code.includes('checkUpdate'), false);

  const sidecarJs = createSidecarScript();
  assert.doesNotThrow(() => new vm.Script(sidecarJs));
  assert.ok(createSidecarHtml().includes('AGY Lucid Studio'));
  assert.ok(createSidecarHtml().includes('openMonitorBtn'));
  assert.equal(createSidecarHtml().includes('图1'), false);
  assert.equal(createSidecarHtml().includes('图2'), false);
});

test('plugin.json and sidecar.json contain clean metadata without hooks or mcp', () => {
  const pluginRoot = join(import.meta.dirname, '..', '..');
  const pkg = JSON.parse(readFileSync(join(pluginRoot, 'plugin.json'), 'utf8'));
  const sidecar = JSON.parse(readFileSync(join(pluginRoot, 'sidecars', 'lucid_studio', 'sidecar.json'), 'utf8'));
  assert.equal(pkg.name, 'agy-lucid-studio');
  assert.equal(sidecar.command, 'node');
  assert.equal(existsSync(join(pluginRoot, 'hooks.json')), false);
  assert.equal(existsSync(join(pluginRoot, 'mcp_config.json')), false);
});
