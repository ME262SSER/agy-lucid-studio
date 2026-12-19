import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VIDEO_MIME = Object.freeze({
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
});

export const IMAGE_MIME = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
});

export const DEFAULTS = Object.freeze({
  enabled: true,
  mediaPath: '',
  dimOpacity: 0.18,
  cardOpacity: 0.20,
  bubbleOpacity: 0.24,
  sidebarOpacity: 0.20,
  composerOpacity: 0.22,
  blurPx: 8,
  borderRadiusPx: 20,
  pauseOnModal: false,
  playbackRate: 1.0,
  videoPaused: false,
  muted: true,
  volume: 0.30,
  brightness: 1.00,
  contrast: 1.00,
  saturate: 1.00,
  posX: 50,
  posY: 50,
  mediaScale: 1.00,
  rotateOnStartup: false,
  rotateIntervalMin: 0,
  rotateOrder: 'sequential',
  liquidGlass: true,
  refractionStrength: 14,
  specularIntensity: 0.72,
  // Bottom-left status dock & Monitor Dashboard
  dockEnabled: true,
  dockCollapsed: false,
  dockPoolPref: null,
  autoCompactEnabled: false,
  autoCompactThreshold: 80,
  monitorEnabled: true,
  monitorCurrency: 'usd',
});

export function getDefaultConfigFile() {
  return join(homedir(), '.gemini', 'config', 'agy-lucid-studio', 'config.json');
}

export function getDefaultMediaDir() {
  const envDir = String(process.env.AGY_LUCID_STUDIO_MEDIA_DIR || '').trim();
  if (envDir) return resolve(envDir);
  const sharedLucidDshDir = join(homedir(), '.dsh', 'dsh-lucid-studio', 'media');
  if (existsSync(sharedLucidDshDir)) return sharedLucidDshDir;
  const legacyDshDir = join(homedir(), '.dsh', 'dsh-video-theme', 'media');
  if (existsSync(legacyDshDir)) return legacyDshDir;
  return join(homedir(), '.gemini', 'config', 'agy-lucid-studio', 'media');
}

export function detectMediaKind(ext) {
  const lower = String(ext || '').toLowerCase();
  if (VIDEO_MIME[lower]) return { mediaType: 'video', mimeType: VIDEO_MIME[lower] };
  if (IMAGE_MIME[lower]) return { mediaType: 'image', mimeType: IMAGE_MIME[lower] };
  return null;
}

export function normalizeMediaPathInput(raw) {
  if (typeof raw !== 'string') return '';
  let text = raw.trim();
  if (!text) return '';
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    text = text.slice(1, -1).trim();
  }
  if (text.startsWith('file://')) {
    try {
      text = fileURLToPath(text);
    } catch {
      // keep raw string
    }
  }
  return text;
}

function clampFloat(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return Math.round(clamped * 100) / 100;
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeConfig(raw, fallback = DEFAULTS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULTS;

  const pickBool = (key, def) => (typeof src[key] === 'boolean' ? src[key] : Boolean(def));
  const poolPrefRaw = src.dockPoolPref !== undefined ? src.dockPoolPref : base.dockPoolPref;
  const dockPoolPref = poolPrefRaw === 0 || poolPrefRaw === 1 ? poolPrefRaw : null;

  return {
    enabled: pickBool('enabled', base.enabled),
    mediaPath: typeof src.mediaPath === 'string'
      ? normalizeMediaPathInput(src.mediaPath)
      : normalizeMediaPathInput(base.mediaPath ?? ''),
    dimOpacity: clampFloat(src.dimOpacity, 0.00, 0.85, base.dimOpacity ?? DEFAULTS.dimOpacity),
    cardOpacity: clampFloat(src.cardOpacity, 0.04, 0.90, base.cardOpacity ?? DEFAULTS.cardOpacity),
    bubbleOpacity: clampFloat(src.bubbleOpacity, 0.04, 0.92, base.bubbleOpacity ?? DEFAULTS.bubbleOpacity),
    sidebarOpacity: clampFloat(src.sidebarOpacity, 0.04, 0.92, base.sidebarOpacity ?? DEFAULTS.sidebarOpacity),
    composerOpacity: clampFloat(src.composerOpacity, 0.04, 0.92, base.composerOpacity ?? DEFAULTS.composerOpacity),
    blurPx: clampInt(src.blurPx, 0, 32, base.blurPx ?? DEFAULTS.blurPx),
    borderRadiusPx: clampInt(src.borderRadiusPx, 8, 28, base.borderRadiusPx ?? DEFAULTS.borderRadiusPx),
    pauseOnModal: pickBool('pauseOnModal', base.pauseOnModal),
    playbackRate: clampFloat(src.playbackRate, 0.25, 2.00, base.playbackRate ?? DEFAULTS.playbackRate),
    videoPaused: pickBool('videoPaused', base.videoPaused),
    muted: pickBool('muted', base.muted ?? DEFAULTS.muted),
    volume: clampFloat(src.volume, 0.00, 1.00, base.volume ?? DEFAULTS.volume),
    brightness: clampFloat(src.brightness, 0.30, 1.80, base.brightness ?? DEFAULTS.brightness),
    contrast: clampFloat(src.contrast, 0.50, 1.80, base.contrast ?? DEFAULTS.contrast),
    saturate: clampFloat(src.saturate, 0.00, 2.00, base.saturate ?? DEFAULTS.saturate),
    posX: clampInt(src.posX, 0, 100, base.posX ?? DEFAULTS.posX),
    posY: clampInt(src.posY, 0, 100, base.posY ?? DEFAULTS.posY),
    mediaScale: clampFloat(src.mediaScale, 1.00, 2.00, base.mediaScale ?? DEFAULTS.mediaScale),
    rotateOnStartup: pickBool('rotateOnStartup', base.rotateOnStartup),
    rotateIntervalMin: clampInt(src.rotateIntervalMin, 0, 240, base.rotateIntervalMin ?? DEFAULTS.rotateIntervalMin),
    rotateOrder: src.rotateOrder === 'random' || src.rotateOrder === 'sequential'
      ? src.rotateOrder
      : (base.rotateOrder === 'random' ? 'random' : 'sequential'),
    liquidGlass: pickBool('liquidGlass', base.liquidGlass ?? DEFAULTS.liquidGlass),
    refractionStrength: clampInt(src.refractionStrength, 0, 40, base.refractionStrength ?? DEFAULTS.refractionStrength),
    specularIntensity: clampFloat(src.specularIntensity, 0.00, 1.00, base.specularIntensity ?? DEFAULTS.specularIntensity),
    dockEnabled: pickBool('dockEnabled', base.dockEnabled ?? DEFAULTS.dockEnabled),
    dockCollapsed: pickBool('dockCollapsed', base.dockCollapsed ?? DEFAULTS.dockCollapsed),
    dockPoolPref,
    autoCompactEnabled: pickBool('autoCompactEnabled', base.autoCompactEnabled ?? DEFAULTS.autoCompactEnabled),
    autoCompactThreshold: clampInt(src.autoCompactThreshold, 40, 95, base.autoCompactThreshold ?? DEFAULTS.autoCompactThreshold),
    monitorEnabled: pickBool('monitorEnabled', base.monitorEnabled ?? DEFAULTS.monitorEnabled),
    monitorCurrency: src.monitorCurrency === 'cny' || src.monitorCurrency === 'usd'
      ? src.monitorCurrency
      : (base.monitorCurrency === 'cny' ? 'cny' : 'usd'),
  };
}

export function findDefaultMediaInLibrary(mediaDir) {
  try {
    if (!mediaDir || !existsSync(mediaDir)) return '';
    const entries = readdirSync(mediaDir, { withFileTypes: true })
      .filter(e => e.isFile() && detectMediaKind(extname(e.name)))
      .map(e => {
        const full = join(mediaDir, e.name);
        let mtimeMs = 0;
        try { mtimeMs = statSync(full).mtimeMs || 0; } catch {}
        return { name: e.name, full, mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
    if (!entries.length) return '';
    return entries[0].full;
  } catch {
    return '';
  }
}

export function createConfigStore({
  configFile = getDefaultConfigFile(),
  mediaDir = getDefaultMediaDir(),
} = {}) {
  const absConfig = resolve(configFile);
  const absMediaDir = resolve(mediaDir);
  mkdirSync(dirname(absConfig), { recursive: true });
  mkdirSync(absMediaDir, { recursive: true });

  const writeAtomic = obj => {
    const dir = dirname(absConfig);
    mkdirSync(dir, { recursive: true });
    const tmp = `${absConfig}.tmp-${process.pid}-${Date.now()}`;
    writeFileSync(tmp, `${JSON.stringify(obj, null, 2)}\n`, 'utf8');
    renameSync(tmp, absConfig);
  };

  let state = null;

  const load = () => {
    let raw = {};
    const existed = existsSync(absConfig);
    if (existed) {
      try {
        const parsed = JSON.parse(readFileSync(absConfig, 'utf8'));
        if (parsed && typeof parsed === 'object') raw = parsed;
      } catch {
        raw = {};
      }
    }
    let normalized = normalizeConfig(raw, DEFAULTS);
    if (!normalized.mediaPath) {
      const autoMedia = findDefaultMediaInLibrary(absMediaDir);
      if (autoMedia) {
        normalized = normalizeConfig({ ...normalized, mediaPath: autoMedia }, normalized);
        if (!existed) writeAtomic(normalized);
      }
    } else if (!existed) {
      writeAtomic(normalized);
    }
    state = normalized;
    return { ...state };
  };

  const read = () => {
    if (!state) return load();
    return { ...state };
  };

  const update = patch => {
    const current = read();
    const next = normalizeConfig({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) }, current);
    state = next;
    writeAtomic(next);
    return { ...next };
  };

  const resetVisualDefaults = () => {
    const current = read();
    const keepMedia = current.mediaPath || findDefaultMediaInLibrary(absMediaDir);
    return update({
      ...DEFAULTS,
      mediaPath: keepMedia,
      dockEnabled: current.dockEnabled,
      dockCollapsed: current.dockCollapsed,
      dockPoolPref: current.dockPoolPref,
      autoCompactEnabled: current.autoCompactEnabled,
      autoCompactThreshold: current.autoCompactThreshold,
      monitorEnabled: current.monitorEnabled,
      monitorCurrency: current.monitorCurrency,
    });
  };

  load();

  return {
    configFile: absConfig,
    mediaDir: absMediaDir,
    read,
    load,
    update,
    resetVisualDefaults,
  };
}
