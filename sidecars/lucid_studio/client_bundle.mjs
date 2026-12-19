import { createHash } from 'node:crypto';
import { MONITOR_CLIENT_BODY } from './monitor_client.mjs';

export const INVOKE_BINDING = '__agyLucidStudioInvoke';

const CLIENT_BODY = String.raw`
  const STYLE_ID = 'agy-vt-style';
  const ROOT_ID = 'agy-vt-root';
  const MEDIA_ID = 'agy-vt-media';
  const SCRIM_ID = 'agy-vt-scrim';
  const LG_SVG_ID = 'agy-vt-lg-svg';
  const LG_SIDEBAR_FILTER_ID = 'agy-vt-lg-sidebar';
  const LG_COMPOSER_FILTER_ID = 'agy-vt-lg-composer';
  const DOCK_HOST_ID = 'agy-vt-dock-host';
  const POPOVER_HOST_ID = 'agy-vt-popover-host';
  const TOAST_HOST_ID = 'agy-vt-toast-host';
  const SETTINGS_BTN_ATTR = 'data-agy-vt-nav';
  const SETTINGS_PANE_ID = 'agy-vt-settings-pane-host';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let disposed = false;
  let config = {};
  let library = [];
  let mediaInfo = { exists: false, isSupported: false, mediaType: 'none', mediaUrl: '', fileName: '', filePath: '' };
  let mediaBaseUrl = '';
  let mediaToken = '';
  let ffmpegAvailable = false;
  let telemetry = { context: null, quotas: [], dashboard: null };

  let localRev = 0;
  let dockDragging = false;
  let dockHost = null;
  let lastDockSig = '';
  let popoverHost = null;
  let toastHost = null;
  let toastTimer = null;
  let oneShotCompactPending = false;
  let oneShotCompactConvId = '';
  let compactSubmitting = false;
  let autoCompactTimer = null;
  let autoCompactTimerKind = '';
  let lastObservedConvId = null;
  let wasAgentBusy = false;
  const lastCompactByConv = new Map();

  let currentMediaKey = '';
  let titleBarModified = false;
  let lastTboSig = '';
  let rotateTimer = null;
  let rotateTimerSig = '';
  let startupRotated = false;
  let settingsTabActive = false;
  let settingsObserver = null;
  let dockObserver = null;
  let modalObserver = null;
  let syncTimer = null;
  let previewingCount = 0;
  let holeAttrObserver = null;
  let holeResizeObserver = null;
  let holeObservedShell = null;
  let holeObservedSideEl = null;
  let holeRafId = null;
  let lastHoleClipSig = '';
  const clearedHoleBgEls = new Set();
  const clearedHolePseudoEls = new Set();

  const lgState = {
    sidebarKey: '',
    composerKey: '',
    sidebarEl: null,
    composerEl: null,
    observer: null,
    rafId: null,
    probeTimer: null,
    probeCount: 0,
    activeHoverEl: null,
    pointerRafId: null,
    pendingPointer: null,
    onPointerMove: null,
    onPointerLeave: null,
  };

  const pendingInvokes = new Map();
  let nextInvokeId = 1;

  const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const gaugeLogoSvg = (size = 16) =>
    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex-shrink:0;">' +
    '<path d="M6 19a8.5 8.5 0 1 1 12 0"/>' +
    '<path d="M12 13l4.6-4.4"/>' +
    '<circle cx="12" cy="13" r="1.5" fill="currentColor" stroke="none"/>' +
    '</svg>';

  const fmtTok = n => {
    const v = Number(n) || 0;
    if (v >= 1_000_000_000) return (v / 1_000_000_000).toFixed(2) + 'B';
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M';
    if (v >= 1_000) return (v / 1_000).toFixed(v >= 100_000 ? 0 : 1) + 'K';
    return String(v);
  };

  const fmtUsd = v => {
    const n = Number(v) || 0;
    if (n >= 1000) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (n >= 0.01 || n === 0) return '$' + n.toFixed(2);
    return '$' + n.toFixed(4);
  };

  const fmtBytes = b => {
    const n = Number(b) || 0;
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' B';
  };

  const fmtResetTime = (iso, compact = false) => {
    if (!iso) return '';
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return '';
    const diffMs = ts - Date.now();
    if (diffMs <= 60_000) return compact ? '即将' : '即将重置';
    const totalMin = Math.ceil(diffMs / 60_000);
    const days = Math.floor(totalMin / 1440);
    const hrs = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    const d = new Date(ts);
    const hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const mmdd = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (compact) {
      if (days > 0) return days + '天' + hrs + 'h';
      if (hrs > 0) return mins > 0 ? hrs + 'h' + String(mins).padStart(2, '0') + 'm' : hrs + 'h';
      return mins + 'm';
    }
    if (days > 0) return days + '天' + hrs + 'h · ' + mmdd;
    if (hrs > 0) return hrs + 'h' + String(mins).padStart(2, '0') + 'm · ' + hhmm;
    return mins + 'm · ' + hhmm;
  };

  const collectQuotaWindows = quotas => {
    const rows = [];
    for (const q of Array.isArray(quotas) ? quotas : []) {
      const ws = Array.isArray(q.windows) && q.windows.length
        ? q.windows
        : (typeof q.remainingFraction === 'number' ? [{ label: '', remainingFraction: q.remainingFraction, resetTime: q.resetTime || '' }] : []);
      const validWs = ws.filter(w => typeof w.remainingFraction === 'number');
      if (!validWs.length) continue;
      rows.push({
        name: q.name || 'Model Pool',
        windows: validWs.map(w => ({
          label: w.label || (w.window === '5h' ? '5 小时' : w.window === 'weekly' ? '周额度' : '配额'),
          window: w.window || '',
          pct: Math.max(0, Math.min(100, Math.round(w.remainingFraction * 100))),
          resetTime: w.resetTime || '',
        })),
      });
    }
    return rows;
  };

  const pickPrimaryReset = quotas => {
    const groups = collectQuotaWindows(quotas);
    const allWins = groups.flatMap(g => g.windows.map(w => ({ ...w, group: g.name, ts: Date.parse(w.resetTime || '') })));
    const active = allWins.filter(w => Number.isFinite(w.ts) && w.ts > Date.now()).sort((a, b) => a.ts - b.ts);
    return active[0] || null;
  };

  const shortPoolName = name => {
    const s = String(name || '');
    if (/gemini/i.test(s)) return 'Gemini';
    if (/claude|gpt/i.test(s)) return 'Claude';
    return s.replace(/\s*Models?\s*$/i, '').slice(0, 10) || '配额';
  };

  const invokeSidecar = payload => new Promise(resolve => {
    const fn = globalThis[INVOKE_BINDING_NAME];
    if (typeof fn !== 'function') return resolve(null);
    const replyId = 'r' + (nextInvokeId++);
    const timer = setTimeout(() => {
      pendingInvokes.delete(replyId);
      resolve(null);
    }, 15000);
    pendingInvokes.set(replyId, data => {
      clearTimeout(timer);
      resolve(data);
    });
    try {
      fn(JSON.stringify({ ...payload, replyId }));
    } catch {
      clearTimeout(timer);
      pendingInvokes.delete(replyId);
      resolve(null);
    }
  });

  const resolveInvoke = (replyId, data) => {
    const cb = pendingInvokes.get(replyId);
    if (cb) {
      pendingInvokes.delete(replyId);
      cb(data);
    }
  };

  const isColorDark = css => {
    const v = String(css || '').trim();
    if (!v) return null;
    let r; let g; let b;
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
    if (hex) {
      const h = hex[1];
      if (h.length === 3) {
        r = parseInt(h[0] + h[0], 16); g = parseInt(h[1] + h[1], 16); b = parseInt(h[2] + h[2], 16);
      } else {
        r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
      }
    } else {
      const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/i.exec(v);
      if (!rgb) return null;
      r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
    }
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 128;
  };

  const isHostDark = () => {
    const root = document.documentElement;
    const body = document.body;
    const scheme = root?.style?.colorScheme;
    if (scheme === 'dark') return true;
    if (scheme === 'light') return false;
    const bgDark = isColorDark(root?.style?.getPropertyValue('--background'));
    if (bgDark !== null) return bgDark;
    if (root?.classList?.contains('dark') || body?.classList?.contains('dark') || body?.classList?.contains('theme-dark')) return true;
    if (body?.classList?.contains('theme-light')) return false;
    return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  };

  const showToast = (msg, isError = false) => {
    if (disposed || !msg) return;
    if (!toastHost || !toastHost.isConnected) {
      toastHost = document.createElement('div');
      toastHost.id = TOAST_HOST_ID;
      toastHost.style.cssText = 'position:fixed;right:18px;bottom:56px;z-index:2147483647;pointer-events:none;';
      toastHost.attachShadow({ mode: 'open' });
      document.documentElement.appendChild(toastHost);
    }
    const dark = isHostDark();
    const root = toastHost.shadowRoot;
    root.innerHTML = '';
    const box = document.createElement('div');
    box.textContent = String(msg);
    box.style.cssText = [
      'font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif',
      'font-size:12px',
      'line-height:1.45',
      'max-width:360px',
      'padding:8px 14px',
      'border-radius:14px',
      'backdrop-filter:blur(16px) saturate(160%)',
      'border:1px solid ' + (isError ? 'rgba(248,113,113,0.55)' : dark ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.85)'),
      'background:' + (dark ? 'rgba(20,26,36,0.88)' : 'rgba(255,255,255,0.90)'),
      'color:' + (isError ? (dark ? '#fecaca' : '#b91c1c') : (dark ? '#f1f5f9' : '#0f172a')),
      'box-shadow:' + (dark ? '0 12px 32px rgba(0,0,0,0.45)' : '0 10px 28px rgba(15,23,42,0.16)'),
    ].join(';');
    root.appendChild(box);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastHost?.remove();
      toastHost = null;
    }, 3200);
  };

  const readConversationId = () => {
    try {
      const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(location.pathname + location.search + location.hash);
      if (m) return m[1];
      const active = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"], [data-testid="conversation-row-sidebar"][aria-current="page"], [data-testid="conversation-row-sidebar"].bg-sidebar-secondary, [data-testid="conversation-row-sidebar"].bg-onyx-selected');
      const idAttr = active?.getAttribute?.('data-conversation-id') || active?.dataset?.conversationId || '';
      if (idAttr) return idAttr;
    } catch {}
    return '';
  };

  // ---------------- Theme CSS (dsh-lucid-studio mapped cleanly to Antigravity 2.41.1) ----------------
  const THEME_CSS = [
    'html[data-agy-vt="on"], html[data-agy-vt="on"] body, html[data-agy-vt="on"] #root, html[data-agy-vt="on"] #app, html[data-agy-vt="on"] .agy-shell, html[data-agy-vt="on"] .agy-inset-shell { background: transparent !important; background-color: transparent !important; }',
    'html[data-agy-vt="on"][data-agy-vt-theme="dark"] {',
    '  --agy-vt-scrim-bg: rgba(8, 12, 18, var(--agy-vt-dim, 0.18));',
    '  --agy-vt-card-bg: rgba(20, 26, 34, var(--agy-vt-card-alpha, 0.20));',
    '  --agy-vt-card-border: 1px solid rgba(255, 255, 255, 0.09);',
    '  --agy-vt-card-shadow: 0 6px 24px rgba(0, 0, 0, 0.16);',
    '  --agy-vt-bubble-bg: rgba(28, 38, 52, var(--agy-vt-bubble-alpha, 0.24));',
    '  --agy-vt-bubble-border: 1px solid rgba(255, 255, 255, 0.12);',
    '  --agy-vt-sidebar-bg: rgba(20, 26, 34, var(--agy-vt-sidebar-alpha, 0.20));',
    '  --agy-vt-sidebar-border: rgba(255, 255, 255, 0.10);',
    '  --agy-vt-sidebar-shadow: 0 8px 28px rgba(0, 0, 0, 0.16);',
    '  --agy-vt-composer-bg: rgba(22, 28, 36, var(--agy-vt-composer-alpha, 0.22));',
    '  --agy-vt-composer-border: 1px solid rgba(255, 255, 255, 0.14);',
    '  --agy-vt-lg-sidebar-fill: rgba(16, 22, 30, calc(var(--agy-vt-sidebar-alpha, 0.20) * 0.56));',
    '  --agy-vt-lg-composer-fill: rgba(16, 22, 30, calc(var(--agy-vt-composer-alpha, 0.22) * 0.56));',
    '  --agy-vt-lg-bevel-dark: rgba(0, 0, 0, 0.24);',
    '  --agy-vt-lg-rim-side: rgba(255, 255, 255, 0.05);',
    '  --agy-vt-lg-btn-bg: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.06) 55%, rgba(255, 255, 255, 0.09) 100%);',
    '  --agy-vt-lg-btn-hover: linear-gradient(155deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.11) 60%, rgba(255, 255, 255, 0.15) 100%);',
    '  --agy-vt-lg-btn-border: rgba(255, 255, 255, 0.24);',
    '  --agy-vt-lg-btn-hi: rgba(255, 255, 255, 0.42);',
    '  --agy-vt-code-bg: #141821;',
    '  --agy-vt-fg: #e2e8f0;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-theme="light"] {',
    '  --agy-vt-scrim-bg: rgba(244, 247, 252, var(--agy-vt-light-dim, 0.14));',
    '  --agy-vt-card-bg: rgba(255, 255, 255, var(--agy-vt-light-card, 0.28));',
    '  --agy-vt-card-border: 1px solid rgba(15, 23, 42, 0.08);',
    '  --agy-vt-card-shadow: 0 4px 18px rgba(15, 23, 42, 0.06);',
    '  --agy-vt-bubble-bg: rgba(255, 255, 255, var(--agy-vt-light-bubble, 0.34));',
    '  --agy-vt-bubble-border: 1px solid rgba(15, 23, 42, 0.09);',
    '  --agy-vt-sidebar-bg: rgba(252, 253, 255, var(--agy-vt-light-sidebar, 0.28));',
    '  --agy-vt-sidebar-border: rgba(15, 23, 42, 0.08);',
    '  --agy-vt-sidebar-shadow: 0 6px 24px rgba(15, 23, 42, 0.07);',
    '  --agy-vt-composer-bg: rgba(255, 255, 255, var(--agy-vt-light-composer, 0.32));',
    '  --agy-vt-composer-border: 1px solid rgba(15, 23, 42, 0.10);',
    '  --agy-vt-lg-sidebar-fill: rgba(255, 255, 255, calc(var(--agy-vt-light-sidebar, 0.28) * 0.72));',
    '  --agy-vt-lg-composer-fill: rgba(255, 255, 255, calc(var(--agy-vt-light-composer, 0.32) * 0.72));',
    '  --agy-vt-lg-bevel-dark: rgba(15, 23, 42, 0.08);',
    '  --agy-vt-lg-rim-side: rgba(15, 23, 42, 0.08);',
    '  --agy-vt-lg-btn-bg: linear-gradient(155deg, rgba(255, 255, 255, 0.76) 0%, rgba(255, 255, 255, 0.46) 60%, rgba(255, 255, 255, 0.58) 100%);',
    '  --agy-vt-lg-btn-hover: linear-gradient(155deg, rgba(255, 255, 255, 0.90) 0%, rgba(255, 255, 255, 0.62) 60%, rgba(255, 255, 255, 0.74) 100%);',
    '  --agy-vt-lg-btn-border: rgba(255, 255, 255, 0.72);',
    '  --agy-vt-lg-btn-hi: rgba(255, 255, 255, 0.92);',
    '  --agy-vt-code-bg: #f6f8fa;',
    '  --agy-vt-fg: #0f172a;',
    '}',
    '#' + ROOT_ID + ' { position: fixed; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; display: none; }',
    'html[data-agy-vt="on"] #' + ROOT_ID + ' { display: block; }',
    '#' + ROOT_ID + ' #' + MEDIA_ID + ' { width: 100%; height: 100%; object-fit: cover; object-position: var(--agy-vt-pos-x, 50%) var(--agy-vt-pos-y, 50%); filter: var(--agy-vt-media-filter, none); display: block; transform: translateZ(0) scale(var(--agy-vt-scale, 1)); transform-origin: var(--agy-vt-pos-x, 50%) var(--agy-vt-pos-y, 50%); }',
    '#' + ROOT_ID + ' #' + SCRIM_ID + ' { position: absolute; inset: 0; pointer-events: none; background: var(--agy-vt-scrim-bg); transition: background-color 160ms ease; }',
    'html[data-agy-vt="on"] [data-testid="sidebar-split"], html[data-agy-vt="on"] [data-testid="sidebar-split"] > div, html[data-agy-vt="on"] [data-testid="conversation-view"], html[data-agy-vt="on"] [data-testid="conversation-view"] > div, html[data-agy-vt="on"] [data-testid="title-menu-bar"], html[data-agy-vt="on"] [data-testid="aux-pane-split"] > div:first-child .browser-hole-opaque, html[data-agy-vt="on"] [data-main-content-body]:has([data-testid="conversation-view"], .agy-home), html[data-agy-vt="on"] .agy-home, html[data-agy-vt="on"] .agy-sheet, html[data-agy-vt="on"] .agy-inset-shell { background: transparent !important; background-color: transparent !important; box-shadow: none !important; }',
    'html[data-agy-vt="on"]:not(#agy-vt-never) body [data-testid="aux-pane-split"] > div:first-child, html[data-agy-vt="on"]:not(#agy-vt-never) body [data-testid="aux-pane-split"] > div:first-child .browser-hole-opaque, html[data-agy-vt="on"]:not(#agy-vt-never) body .browser-hole-opaque:has([data-testid="conversation-view"], .agy-home, [data-main-content-body]), html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) .browser-hole-opaque, html[data-agy-vt="on"]:not(#agy-vt-never) body [data-tiling-pane]:has([data-testid="conversation-view"], .agy-home), html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-header], html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home), html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) > div, html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) [data-testid="conversation-view"], html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) [data-testid="conversation-view"] > div, html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) [data-testid="conversation-view"] > div > div:not(.surface-composer-card):not([data-testid="user-message-bubble"]):not([data-testid="agent-response"]):not([data-testid="worked-for-collapsible"]):not([data-testid="tool-group-collapsible"]):not([role="dialog"]):not([role="menu"]):not([role="listbox"]), html[data-agy-vt="on"]:not(#agy-vt-never) body [data-main-content-body]:has([data-testid="conversation-view"], .agy-home) :is(.bg-background, [class*="bg-[var(--background)]"], [class*="bg-[var(--shell-canvas)]"]):not(input):not(textarea):not(select):not(button):not([role="dialog"]):not([role="menu"]):not([role="listbox"]):not(.surface-opaque):not(.surface-composer-card):not([data-testid="user-message-bubble"]):not([data-testid="agent-response"]):not([data-testid="step-plan"]):not([data-testid="worked-for-collapsible"]):not([data-testid="tool-group-collapsible"]), html[data-agy-vt="on"]:not(#agy-vt-never) body [data-testid="sidebar-split"] > div:first-child .browser-hole-opaque, html[data-agy-vt="on"]:not(#agy-vt-never) body .agy-shell, html[data-agy-vt="on"]:not(#agy-vt-never) body .agy-inset-shell, html[data-agy-vt="on"]:not(#agy-vt-never) body .agy-sheet, html[data-agy-vt="on"]:not(#agy-vt-never) body .browser-hole-ancestor, html[data-agy-vt="on"]:not(#agy-vt-never) [data-agy-vt-clear-bg="1"] { background: transparent !important; background-color: transparent !important; background-image: none !important; box-shadow: none !important; }',
    'html[data-agy-vt="on"]:not(#agy-vt-never) [data-agy-vt-clear-pseudo="1"]::before, html[data-agy-vt="on"]:not(#agy-vt-never) [data-agy-vt-clear-pseudo="1"]::after { background: transparent !important; background-color: transparent !important; background-image: none !important; }',
    'html[data-agy-vt="on"]:not(#agy-vt-never) .agy-sheet[data-sheet-inset] [data-main-content-body]::after { box-shadow: none !important; }',
    'html[data-agy-vt="on"] [data-testid="conversation-view"] div.absolute.bottom-0.pointer-events-none { background: transparent !important; background-image: none !important; }',
    'html[data-agy-vt="on"] .agy-sheet:has(.agy-home) { background-image: none !important; }',
    'html[data-agy-vt="on"] .agy-home .bg-background:not(input):not(textarea):not(select):not(button):not([role="dialog"]):not([role="menu"]):not([role="listbox"]):not(.surface-opaque) { background-color: transparent !important; }',
    'html[data-agy-vt="on"] [data-testid="window-controls-reserve"], html[data-agy-vt="on"] div:has(> [data-testid="toggle-aux-sidebar"]), html[data-agy-vt="on"] [data-testid="custom-window-controls"] { background: transparent !important; background-color: transparent !important; box-shadow: none !important; }',
    'html[data-agy-vt="on"] [data-testid="title-menu-bar"] { border-bottom-color: transparent !important; box-shadow: none !important; backdrop-filter: none !important; }',
    /* Left sidebar: floating 4-sided rounded frosted card on ::before */
    'html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child { position: relative !important; background: transparent !important; background-color: transparent !important; border-right: none !important; backdrop-filter: none !important; }',
    'html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child::before {',
    '  content: ""; position: absolute; inset: 6px 6px 10px 8px; z-index: 0; pointer-events: none;',
    '  border-radius: var(--agy-vt-radius, 20px);',
    '  overflow: hidden;',
    '  clip-path: inset(0 round var(--agy-vt-radius, 20px));',
    '  background: var(--agy-vt-sidebar-bg);',
    '  border: 1px solid var(--agy-vt-sidebar-border);',
    '  box-shadow: none;',
    '  backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(122%);',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(122%);',
    '}',
    'html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child > * { position: relative; z-index: 1; }',
    'html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child .bg-sidebar, html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child .bg-background, html[data-agy-vt="on"] [data-testid="conversation-list-sidebar"], html[data-agy-vt="on"] [data-testid="conversation-list-sidebar"] .bg-sidebar { background: transparent !important; background-color: transparent !important; border-color: transparent !important; }',
    'html[data-agy-vt="on"] [data-testid="sidebar-split"] > div:first-child > div { padding: 8px 10px 12px 12px !important; }',
    'html[data-agy-vt="on"] [data-testid="conversation-row-sidebar"][data-selected="true"], html[data-agy-vt="on"] [data-testid="conversation-row-sidebar"][aria-current="page"], html[data-agy-vt="on"] [data-testid="conversation-row-sidebar"].bg-sidebar-secondary, html[data-agy-vt="on"] [data-testid="conversation-row-sidebar"].bg-onyx-selected { background: var(--agy-vt-bubble-bg) !important; border: var(--agy-vt-bubble-border) !important; border-radius: 10px !important; }',
    /* Non-chat main pages (Automations, Plugins): unified frosted Liquid Glass panel (Home / New Conversation stays frameless like chats) */
    'html[data-agy-vt="on"] .agy-sheet [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home)) {',
    '  background-color: var(--agy-vt-sidebar-bg) !important;',
    '  border-radius: var(--agy-vt-radius, 20px) !important;',
    '  clip-path: inset(0 round var(--agy-vt-radius, 20px)) !important;',
    '  border: 1px solid var(--agy-vt-sidebar-border) !important;',
    '  box-shadow: none !important;',
    '  backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(122%) !important;',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(122%) !important;',
    '}',
    'html[data-agy-vt="on"] .agy-sheet [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home)) .bg-background:not(input):not(textarea):not(select):not(button):not([role="dialog"]):not([role="menu"]):not([role="listbox"]):not(.surface-opaque) { background-color: transparent !important; }',
    'html[data-agy-vt="on"] .agy-sheet [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home)) .sticky.bg-background { background-color: transparent !important; backdrop-filter: blur(10px) !important; -webkit-backdrop-filter: blur(10px) !important; }',
    /* Bottom composer bar: static frosted glass */
    'html[data-agy-vt="on"] [data-testid="agent-input-box"] { background: transparent !important; background-color: transparent !important; backdrop-filter: none !important; }',
    'html[data-agy-vt="on"] .surface-composer { background: transparent !important; background-color: transparent !important; background-image: none !important; border: none !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; padding: 0 !important; }',
    'html[data-agy-vt="on"] .surface-composer-card, html[data-agy-vt="on"] [data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer), html[data-agy-vt="on"] [data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer) {',
    '  background: var(--agy-vt-composer-bg) !important;',
    '  backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(124%) !important;',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-blur, 8px)) saturate(124%) !important;',
    '  border: var(--agy-vt-composer-border) !important;',
    '  border-radius: var(--agy-vt-radius, 20px) !important;',
    '  clip-path: inset(0 round var(--agy-vt-radius, 20px)) !important;',
    '  box-shadow: none !important;',
    '}',
    /* Scrolling chat cards: NO backdrop-filter (zero scroll flicker) */
    'html[data-agy-vt="on"] [data-testid="user-message-bubble"], html[data-agy-vt="on"] .agy-user-bubble {',
    '  background: var(--agy-vt-bubble-bg) !important;',
    '  border: var(--agy-vt-bubble-border) !important;',
    '  border-radius: var(--agy-vt-radius, 18px) !important;',
    '  box-shadow: var(--agy-vt-card-shadow) !important;',
    '  backdrop-filter: none !important; -webkit-backdrop-filter: none !important;',
    '}',
    'html[data-agy-vt="on"] [data-testid="planner-response-text"], html[data-agy-vt="on"] [data-testid="agent-response"] > div:has(> .prose, > .markdown-body), html[data-agy-vt="on"] [data-testid="agent-response"] > div > div.px-2.py-1:has(> .contents), html[data-agy-vt="on"] [data-testid="step-plan"], html[data-agy-vt="on"] [data-testid="changed-files-card"] > div, html[data-agy-vt="on"] .artifact-card {',
    '  background: var(--agy-vt-card-bg) !important;',
    '  border: var(--agy-vt-card-border) !important;',
    '  border-radius: var(--agy-vt-radius, 18px) !important;',
    '  box-shadow: var(--agy-vt-card-shadow) !important;',
    '  padding: 12px 16px !important;',
    '  backdrop-filter: none !important; -webkit-backdrop-filter: none !important;',
    '}',
    'html[data-agy-vt="on"] [data-testid="tool-group-collapsible"], html[data-agy-vt="on"] [data-testid="worked-for-collapsible"] {',
    '  background: var(--agy-vt-card-bg) !important;',
    '  border: var(--agy-vt-card-border) !important;',
    '  border-radius: calc(var(--agy-vt-radius, 18px) - 4px) !important;',
    '  box-shadow: none !important;',
    '  overflow: hidden !important;',
    '  background-clip: padding-box !important;',
    '  clip-path: inset(0 round calc(var(--agy-vt-radius, 18px) - 4px)) !important;',
    '  backdrop-filter: none !important; -webkit-backdrop-filter: none !important;',
    '}',
    'html[data-agy-vt="on"]:not(#agy-vt-never) div:has(> [data-testid="tool-group-collapsible"]):not([data-testid="agent-response"]):not([data-testid="conversation-view"]):not([data-main-content-body]):not([data-testid="step-plan"]):not([data-testid="changed-files-card"]):not(.artifact-card), html[data-agy-vt="on"]:not(#agy-vt-never) div:has(> [data-testid="worked-for-collapsible"]):not([data-testid="agent-response"]):not([data-testid="conversation-view"]):not([data-main-content-body]):not([data-testid="step-plan"]):not([data-testid="changed-files-card"]):not(.artifact-card), html[data-agy-vt="on"]:not(#agy-vt-never) div:has(> div:only-child > [data-testid="tool-group-collapsible"]):not([data-testid="agent-response"]):not([data-testid="conversation-view"]):not([data-main-content-body]):not([data-testid="step-plan"]):not([data-testid="changed-files-card"]):not(.artifact-card), html[data-agy-vt="on"]:not(#agy-vt-never) div:has(> div:only-child > [data-testid="worked-for-collapsible"]):not([data-testid="agent-response"]):not([data-testid="conversation-view"]):not([data-main-content-body]):not([data-testid="step-plan"]):not([data-testid="changed-files-card"]):not(.artifact-card) { background: transparent !important; background-color: transparent !important; background-image: none !important; box-shadow: none !important; border-radius: calc(var(--agy-vt-radius, 18px) - 4px) !important; }',
    'html[data-agy-vt="on"] [data-testid="planner-response-text"] pre, html[data-agy-vt="on"] [data-testid="agent-response"] pre { background: var(--agy-vt-code-bg) !important; border-radius: 10px !important; }',
    /* Liquid Glass (iOS 26 / macOS Tahoe optics): crystal-clear fill, directional 45° masked specular rim, pure narrow-bezel lens refraction, pointer glint, and unified glass controls */
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child::before {',
    '  background-color: var(--agy-vt-lg-sidebar-fill);',
    '  background-image:',
    '    radial-gradient(300px circle at var(--agy-vt-mx, -300px) var(--agy-vt-my, -300px), rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * var(--agy-vt-lg-hover, 0))), transparent 65%),',
    '    linear-gradient(152deg, rgba(255, 255, 255, var(--agy-vt-lg-sheen, 0.14)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.24)) 24%, transparent 54%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.20)) 100%);',
    '  border: none;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, var(--agy-vt-lg-bevel-top, 0.48)),',
    '    inset 0 12px 24px -14px rgba(255, 255, 255, var(--agy-vt-lg-glow, 0.18)),',
    '    inset 0 -10px 20px -12px var(--agy-vt-lg-bevel-dark, rgba(0, 0, 0, 0.24)),',
    '    inset 0 -1px 1px 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.34));',
    '  backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03);',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03);',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"][data-agy-vt-refract="on"] [data-testid="sidebar-split"] > div:first-child::before {',
    '  backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) url(#' + LG_SIDEBAR_FILTER_ID + ') saturate(105%) brightness(1.03);',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) url(#' + LG_SIDEBAR_FILTER_ID + ') saturate(105%) brightness(1.03);',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child::after {',
    '  content: ""; position: absolute; inset: 6px 6px 10px 8px; z-index: 2; pointer-events: none;',
    '  border-radius: var(--agy-vt-radius, 20px); padding: 1.25px;',
    '  background:',
    '    radial-gradient(220px circle at var(--agy-vt-mx, -220px) var(--agy-vt-my, -220px), rgba(255, 255, 255, calc(var(--agy-vt-lg-hi, 0.62) * var(--agy-vt-lg-hover, 0))), transparent 72%),',
    '    linear-gradient(135deg, rgba(255, 255, 255, var(--agy-vt-lg-rim-hi, 0.78)) 0%, rgba(255, 255, 255, var(--agy-vt-lg-rim-mid, 0.24)) 18%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 48%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 68%, rgba(255, 255, 255, var(--agy-vt-lg-rim-bot, 0.38)) 100%);',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  mask-composite: exclude;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] .agy-sheet [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home)) {',
    '  background-color: var(--agy-vt-lg-sidebar-fill) !important;',
    '  background-image:',
    '    radial-gradient(300px circle at var(--agy-vt-mx, -300px) var(--agy-vt-my, -300px), rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * var(--agy-vt-lg-hover, 0))), transparent 65%),',
    '    linear-gradient(152deg, rgba(255, 255, 255, var(--agy-vt-lg-sheen, 0.14)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.24)) 24%, transparent 54%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.20)) 100%) !important;',
    '  border: none !important;',
    '  clip-path: inset(0 round var(--agy-vt-radius, 20px)) !important;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, var(--agy-vt-lg-bevel-top, 0.48)),',
    '    inset 0 12px 24px -14px rgba(255, 255, 255, var(--agy-vt-lg-glow, 0.18)),',
    '    inset 0 -10px 20px -12px var(--agy-vt-lg-bevel-dark, rgba(0, 0, 0, 0.24)),',
    '    inset 0 -1px 1px 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.34)) !important;',
    '  backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03) !important;',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] .agy-sheet [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home))::after {',
    '  content: ""; position: absolute; inset: 0; z-index: 45; pointer-events: none;',
    '  border-radius: inherit; padding: 1.25px; box-shadow: none !important;',
    '  background:',
    '    radial-gradient(220px circle at var(--agy-vt-mx, -220px) var(--agy-vt-my, -220px), rgba(255, 255, 255, calc(var(--agy-vt-lg-hi, 0.62) * var(--agy-vt-lg-hover, 0))), transparent 72%),',
    '    linear-gradient(135deg, rgba(255, 255, 255, var(--agy-vt-lg-rim-hi, 0.78)) 0%, rgba(255, 255, 255, var(--agy-vt-lg-rim-mid, 0.24)) 18%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 48%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 68%, rgba(255, 255, 255, var(--agy-vt-lg-rim-bot, 0.38)) 100%);',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  mask-composite: exclude;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer), html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer) {',
    '  position: relative !important;',
    '  background-color: var(--agy-vt-lg-composer-fill) !important;',
    '  background-image:',
    '    radial-gradient(300px circle at var(--agy-vt-mx, -300px) var(--agy-vt-my, -300px), rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * var(--agy-vt-lg-hover, 0))), transparent 65%),',
    '    linear-gradient(152deg, rgba(255, 255, 255, var(--agy-vt-lg-sheen, 0.14)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.24)) 24%, transparent 54%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.20)) 100%) !important;',
    '  border: none !important;',
    '  clip-path: inset(0 round var(--agy-vt-radius, 20px)) !important;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, var(--agy-vt-lg-bevel-top, 0.48)),',
    '    inset 0 12px 24px -14px rgba(255, 255, 255, var(--agy-vt-lg-glow, 0.18)),',
    '    inset 0 -10px 20px -12px var(--agy-vt-lg-bevel-dark, rgba(0, 0, 0, 0.24)),',
    '    inset 0 -1px 1px 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.34)) !important;',
    '  backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03) !important;',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) saturate(105%) brightness(1.03) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"][data-agy-vt-refract="on"] .surface-composer-card, html[data-agy-vt="on"][data-agy-vt-lg="on"][data-agy-vt-refract="on"] [data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer), html[data-agy-vt="on"][data-agy-vt-lg="on"][data-agy-vt-refract="on"] [data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer) {',
    '  backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) url(#' + LG_COMPOSER_FILTER_ID + ') saturate(105%) brightness(1.03) !important;',
    '  -webkit-backdrop-filter: blur(var(--agy-vt-lg-blur, 2.4px)) url(#' + LG_COMPOSER_FILTER_ID + ') saturate(105%) brightness(1.03) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card::before, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer)::before, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer)::before {',
    '  content: ""; position: absolute; inset: 0; z-index: 3; pointer-events: none;',
    '  border-radius: inherit; padding: 1.25px;',
    '  background:',
    '    radial-gradient(220px circle at var(--agy-vt-mx, -220px) var(--agy-vt-my, -220px), rgba(255, 255, 255, calc(var(--agy-vt-lg-hi, 0.62) * var(--agy-vt-lg-hover, 0))), transparent 72%),',
    '    linear-gradient(135deg, rgba(255, 255, 255, var(--agy-vt-lg-rim-hi, 0.78)) 0%, rgba(255, 255, 255, var(--agy-vt-lg-rim-mid, 0.24)) 18%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 48%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 68%, rgba(255, 255, 255, var(--agy-vt-lg-rim-bot, 0.38)) 100%);',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  mask-composite: exclude;',
    '}',
    /* Unified Liquid Glass controls inside sidebar & composer */
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child button[data-testid="new-conversation-button"] {',
    '  background: var(--agy-vt-lg-btn-bg) !important;',
    '  border: 1px solid var(--agy-vt-lg-btn-border) !important;',
    '  border-radius: calc(var(--agy-vt-radius, 20px) - 6px) !important;',
    '  box-shadow: inset 0 1px 0.5px 0 var(--agy-vt-lg-btn-hi), inset 0 -1px 0 0 var(--agy-vt-lg-bevel-dark), 0 2px 8px rgba(0, 0, 0, 0.10) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button[data-testid="add-context-button"], html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button[data-testid="voice-start-button"] {',
    '  background: var(--agy-vt-lg-btn-bg) !important;',
    '  border: 1px solid var(--agy-vt-lg-btn-border) !important;',
    '  box-shadow: inset 0 1px 0.5px 0 var(--agy-vt-lg-btn-hi), 0 2px 6px rgba(0, 0, 0, 0.10) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child button, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child [role="button"], html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button {',
    '  transition: background-color 160ms ease, box-shadow 160ms ease, transform 140ms ease;',
    '}',
    '@media (hover: hover) {',
    '  html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child button[data-testid="new-conversation-button"]:not(:disabled):hover {',
    '    background: var(--agy-vt-lg-btn-hover) !important;',
    '    box-shadow: inset 0 1.5px 1px 0 var(--agy-vt-lg-btn-hi), 0 4px 12px rgba(0, 0, 0, 0.14) !important;',
    '  }',
    '  html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button[data-testid="add-context-button"]:not(:disabled):hover, html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button[data-testid="voice-start-button"]:not(:disabled):hover {',
    '    background: var(--agy-vt-lg-btn-hover) !important;',
    '  }',
    '  html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child button:not([data-testid="new-conversation-button"]):not(:disabled):hover, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child [role="button"]:hover {',
    '    background-color: rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.75)) !important;',
    '    box-shadow: inset 0 1px 0 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.60)), 0 2px 10px rgba(0, 0, 0, 0.08);',
    '  }',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child button:not(:disabled):active, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="sidebar-split"] > div:first-child [role="button"]:active, html[data-agy-vt="on"][data-agy-vt-lg="on"] .surface-composer-card button:not(:disabled):active {',
    '  transform: scale(0.985);',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="user-message-bubble"], html[data-agy-vt="on"][data-agy-vt-lg="on"] .agy-user-bubble, html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="planner-response-text"], html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-response"] > div:has(> .prose, > .markdown-body), html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="agent-response"] > div > div.px-2.py-1:has(> .contents) {',
    '  border: 1px solid rgba(255, 255, 255, calc(var(--agy-vt-lg-rim-mid, 0.24) * 0.95)) !important;',
    '  background-image: linear-gradient(148deg, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.78)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.16)) 34%, transparent 62%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.22)) 100%) !important;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.85)),',
    '    inset 1px 0 0 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-rim-mid, 0.24) * 0.85)),',
    '    inset 0 10px 20px -14px rgba(255, 255, 255, calc(var(--agy-vt-lg-glow, 0.18) * 0.85)),',
    '    inset 0 -1px 0 0 rgba(255, 255, 255, 0.10),',
    '    var(--agy-vt-card-shadow) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="tool-group-collapsible"], html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-testid="worked-for-collapsible"] {',
    '  border: 1px solid rgba(255, 255, 255, calc(var(--agy-vt-lg-rim-mid, 0.24) * 0.95)) !important;',
    '  background-image: linear-gradient(148deg, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.78)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.16)) 34%, transparent 62%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.22)) 100%) !important;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.85)),',
    '    inset 1px 0 0 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-rim-mid, 0.24) * 0.85)),',
    '    inset 0 10px 20px -14px rgba(255, 255, 255, calc(var(--agy-vt-lg-glow, 0.18) * 0.85)),',
    '    inset 0 -1px 0 0 rgba(255, 255, 255, 0.10) !important;',
    '}',
    /* Native Settings modal: unified translucent Liquid Glass */
    'html[data-agy-vt="on"] [data-agy-vt-settings-dialog="1"], html[data-agy-vt="on"] [role="dialog"]:has([data-testid="settings-sidebar"]) {',
    '  background-color: var(--agy-vt-sidebar-bg) !important;',
    '  border-radius: var(--agy-vt-radius, 20px) !important;',
    '  border: 1px solid var(--agy-vt-sidebar-border) !important;',
    '  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.36) !important;',
    '  backdrop-filter: blur(calc(var(--agy-vt-blur, 8px) + 4px)) saturate(120%) !important;',
    '  -webkit-backdrop-filter: blur(calc(var(--agy-vt-blur, 8px) + 4px)) saturate(120%) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-agy-vt-settings-dialog="1"], html[data-agy-vt="on"][data-agy-vt-lg="on"] [role="dialog"]:has([data-testid="settings-sidebar"]) {',
    '  background-color: var(--agy-vt-lg-sidebar-fill) !important;',
    '  background-image:',
    '    radial-gradient(300px circle at var(--agy-vt-mx, -300px) var(--agy-vt-my, -300px), rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * var(--agy-vt-lg-hover, 0))), transparent 65%),',
    '    linear-gradient(152deg, rgba(255, 255, 255, var(--agy-vt-lg-sheen, 0.14)) 0%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.24)) 24%, transparent 54%, rgba(255, 255, 255, calc(var(--agy-vt-lg-sheen, 0.14) * 0.20)) 100%) !important;',
    '  border: none !important;',
    '  box-shadow:',
    '    inset 0 1.5px 1px -0.5px rgba(255, 255, 255, var(--agy-vt-lg-bevel-top, 0.48)),',
    '    inset 0 12px 24px -14px rgba(255, 255, 255, var(--agy-vt-lg-glow, 0.18)),',
    '    inset 0 -10px 20px -12px var(--agy-vt-lg-bevel-dark, rgba(0, 0, 0, 0.24)),',
    '    inset 0 -1px 1px 0 rgba(255, 255, 255, calc(var(--agy-vt-lg-bevel-top, 0.48) * 0.34)),',
    '    0 24px 64px rgba(0, 0, 0, 0.36) !important;',
    '  backdrop-filter: blur(calc(var(--agy-vt-lg-blur, 2.4px) + 4px)) saturate(108%) brightness(1.03) !important;',
    '  -webkit-backdrop-filter: blur(calc(var(--agy-vt-lg-blur, 2.4px) + 4px)) saturate(108%) brightness(1.03) !important;',
    '}',
    'html[data-agy-vt="on"][data-agy-vt-lg="on"] [data-agy-vt-settings-dialog="1"]::after, html[data-agy-vt="on"][data-agy-vt-lg="on"] [role="dialog"]:has([data-testid="settings-sidebar"])::after {',
    '  content: ""; position: absolute; inset: 0; z-index: 60; pointer-events: none;',
    '  border-radius: inherit; padding: 1.25px;',
    '  background:',
    '    radial-gradient(220px circle at var(--agy-vt-mx, -220px) var(--agy-vt-my, -220px), rgba(255, 255, 255, calc(var(--agy-vt-lg-hi, 0.62) * var(--agy-vt-lg-hover, 0))), transparent 72%),',
    '    linear-gradient(135deg, rgba(255, 255, 255, var(--agy-vt-lg-rim-hi, 0.78)) 0%, rgba(255, 255, 255, var(--agy-vt-lg-rim-mid, 0.24)) 18%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 48%, var(--agy-vt-lg-rim-side, rgba(255, 255, 255, 0.05)) 68%, rgba(255, 255, 255, var(--agy-vt-lg-rim-bot, 0.38)) 100%);',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  mask-composite: exclude;',
    '}',
    'html[data-agy-vt="on"] [data-agy-vt-settings-dialog="1"] .bg-background:not(input):not(textarea):not(select):not(button):not([role="menu"]):not([role="listbox"]):not(.surface-opaque), html[data-agy-vt="on"] [role="dialog"]:has([data-testid="settings-sidebar"]) .bg-background:not(input):not(textarea):not(select):not(button):not([role="menu"]):not([role="listbox"]):not(.surface-opaque) { background-color: transparent !important; }',
    'html[data-agy-vt="on"] [data-testid="settings-sidebar"] { background-color: transparent !important; }',
    'html[data-agy-vt="on"] [data-testid="settings-sidebar"] .bg-sidebar { background-color: transparent !important; }',
    /* Translucent live preview when dragging any slider inside Settings */
    'html[data-agy-vt-previewing="on"] [data-agy-vt-settings-backdrop="1"] { background: transparent !important; opacity: 0.15 !important; transition: opacity 120ms ease !important; }',
    'html[data-agy-vt-previewing="on"] [data-agy-vt-settings-dialog="1"] { opacity: 0.28 !important; transition: opacity 120ms ease !important; }',
  ].join('\n');

  const ensureStyleTag = () => {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = THEME_CSS;
      (document.head || document.documentElement).appendChild(style);
    } else if (style.textContent !== THEME_CSS) {
      style.textContent = THEME_CSS;
    }
  };

  // ---------------- SVG Liquid Glass SDF Displacement Generator ----------------
  const createSvgEl = tag => document.createElementNS(SVG_NS, tag);

  const buildDisplacementMapUri = (width, height, radiusPx) => {
    const w = Math.max(40, Math.round(Number(width) || 280));
    const h = Math.max(36, Math.round(Number(height) || 120));
    const maxDim = Math.max(w, h);
    const scale = maxDim > 640 ? 640 / maxDim : 1;
    const cw = Math.max(24, Math.round(w * scale));
    const ch = Math.max(24, Math.round(h * scale));
    const r = Math.max(4, Math.min((Number(radiusPx) || 20) * scale, cw * 0.46, ch * 0.46));
    const bezel = Math.max(6, Math.min(14 * scale, Math.min(cw, ch) * 0.14));

    try {
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx2d = canvas.getContext && canvas.getContext('2d');
      if (ctx2d && typeof canvas.toDataURL === 'function') {
        const imgData = ctx2d.createImageData(cw, ch);
        const data = imgData.data;
        const hx = cw * 0.5;
        const hy = ch * 0.5;
        const ix = hx - r;
        const iy = hy - r;
        for (let y = 0; y < ch; y++) {
          const py = (y + 0.5) - hy;
          const ay = Math.abs(py) - iy;
          const oy = ay > 0 ? ay : 0;
          const sy = py < 0 ? -1 : 1;
          for (let x = 0; x < cw; x++) {
            const px = (x + 0.5) - hx;
            const ax = Math.abs(px) - ix;
            const ox = ax > 0 ? ax : 0;
            const sx = px < 0 ? -1 : 1;
            const dist = Math.hypot(ox, oy) + Math.min(Math.max(ax, ay), 0) - r;
            const idx = (y * cw + x) * 4;
            if (dist < -bezel) {
              data[idx] = 128; data[idx + 1] = 128; data[idx + 2] = 128; data[idx + 3] = 255;
              continue;
            }
            let nx = 0; let ny = 0;
            if (ox > 0 || oy > 0) {
              const len = Math.hypot(ox, oy) || 1;
              nx = (sx * ox) / len;
              ny = (sy * oy) / len;
            } else if (ax > ay) {
              nx = sx;
            } else {
              ny = sy;
            }
            const t = Math.min(1, Math.max(0, (dist + bezel) / bezel));
            const m = Math.pow(Math.sin(t * Math.PI * 0.5), 1.85);
            data[idx] = Math.round(128 - 126 * nx * m);
            data[idx + 1] = Math.round(128 - 126 * ny * m);
            data[idx + 2] = 128;
            data[idx + 3] = 255;
          }
        }
        ctx2d.putImageData(imgData, 0, 0);
        return canvas.toDataURL('image/png');
      }
    } catch {}
    const fb = '<svg xmlns="http://www.w3.org/2000/svg" width="' + cw + '" height="' + ch + '"><rect width="100%" height="100%" rx="' + Math.round(r) + '" fill="#808080"/></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fb);
  };

  const ensureLiquidGlassFilterNode = (defs, id, imgId, dispId, scaleVal) => {
    const effectiveScale = (scaleVal * 0.85).toFixed(2);
    let filter = document.getElementById(id);
    if (!filter) {
      filter = createSvgEl('filter');
      filter.id = id;
      filter.setAttribute('x', '0%'); filter.setAttribute('y', '0%');
      filter.setAttribute('width', '100%'); filter.setAttribute('height', '100%');
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      const feImg = createSvgEl('feImage');
      feImg.id = imgId;
      feImg.setAttribute('x', '0%'); feImg.setAttribute('y', '0%');
      feImg.setAttribute('width', '100%'); feImg.setAttribute('height', '100%');
      feImg.setAttribute('preserveAspectRatio', 'none');
      feImg.setAttribute('result', 'map');
      const feDisp = createSvgEl('feDisplacementMap');
      feDisp.id = dispId;
      feDisp.setAttribute('in', 'SourceGraphic');
      feDisp.setAttribute('in2', 'map');
      feDisp.setAttribute('scale', effectiveScale);
      feDisp.setAttribute('xChannelSelector', 'R');
      feDisp.setAttribute('yChannelSelector', 'G');
      feDisp.setAttribute('result', 'disp');
      const feComp = createSvgEl('feComposite');
      feComp.setAttribute('in', 'disp');
      feComp.setAttribute('in2', 'SourceGraphic');
      feComp.setAttribute('operator', 'in');
      filter.appendChild(feImg);
      filter.appendChild(feDisp);
      filter.appendChild(feComp);
      defs.appendChild(filter);
    }
    const disp = document.getElementById(dispId);
    if (disp) disp.setAttribute('scale', effectiveScale);
  };

  const ensureLiquidGlassSvg = scaleVal => {
    let svg = document.getElementById(LG_SVG_ID);
    if (!svg && document.body) {
      svg = createSvgEl('svg');
      svg.id = LG_SVG_ID;
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;';
      const defs = createSvgEl('defs');
      svg.appendChild(defs);
      document.body.prepend(svg);
    }
    if (!svg) return null;
    const defs = svg.firstChild || svg;
    ensureLiquidGlassFilterNode(defs, LG_SIDEBAR_FILTER_ID, LG_SIDEBAR_FILTER_ID + '-img', LG_SIDEBAR_FILTER_ID + '-disp', scaleVal);
    ensureLiquidGlassFilterNode(defs, LG_COMPOSER_FILTER_ID, LG_COMPOSER_FILTER_ID + '-img', LG_COMPOSER_FILTER_ID + '-disp', scaleVal);
    return svg;
  };

  const updateDisplacementTarget = (slotName, filterId, el, padW, padH, radiusPx) => {
    const w = Math.max(40, Math.round((el?.clientWidth || 280) - padW));
    const h = Math.max(36, Math.round((el?.clientHeight || 160) - padH));
    const quantW = Math.round(w / 4) * 4;
    const quantH = Math.round(h / 4) * 4;
    const nextKey = quantW + 'x' + quantH + '@' + radiusPx;
    if (lgState[slotName] === nextKey) return;
    lgState[slotName] = nextKey;
    const feImg = document.getElementById(filterId + '-img');
    if (!feImg) return;
    const uri = buildDisplacementMapUri(w, h, radiusPx);
    feImg.setAttribute('href', uri);
    if (typeof feImg.setAttributeNS === 'function') {
      feImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', uri);
    }
  };

  const LG_POINTER_SEL = '[data-testid="sidebar-split"] > div:first-child, .surface-composer-card, [data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer), [data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer), [data-main-content-body]:not(:has([data-testid="conversation-view"], .agy-home)), [data-agy-vt-settings-dialog="1"], [role="dialog"]:has([data-testid="settings-sidebar"])';

  const clearPointerVarsOnElement = el => {
    if (!el || !el.style || typeof el.style.removeProperty !== 'function') return;
    el.style.removeProperty('--agy-vt-mx');
    el.style.removeProperty('--agy-vt-my');
    el.style.removeProperty('--agy-vt-lg-hover');
  };

  const attachLiquidPointerListeners = () => {
    if (lgState.onPointerMove) return;

    const flushPointer = () => {
      lgState.pointerRafId = null;
      const pt = lgState.pendingPointer;
      lgState.pendingPointer = null;
      if (!pt || disposed) return;

      const panel = pt.target && typeof pt.target.closest === 'function'
        ? pt.target.closest(LG_POINTER_SEL)
        : null;

      if (lgState.activeHoverEl && lgState.activeHoverEl !== panel) {
        if (lgState.activeHoverEl.style) {
          lgState.activeHoverEl.style.setProperty('--agy-vt-lg-hover', '0');
        }
      }

      if (panel && typeof panel.getBoundingClientRect === 'function' && panel.style) {
        const rect = panel.getBoundingClientRect();
        const isSidebar = typeof panel.matches === 'function' && panel.matches('[data-testid="sidebar-split"] > div:first-child');
        const ox = isSidebar ? 8 : 0;
        const oy = isSidebar ? 6 : 0;
        panel.style.setProperty('--agy-vt-mx', (pt.x - rect.left - ox).toFixed(1) + 'px');
        panel.style.setProperty('--agy-vt-my', (pt.y - rect.top - oy).toFixed(1) + 'px');
        panel.style.setProperty('--agy-vt-lg-hover', '1');
      }

      lgState.activeHoverEl = panel;
    };

    lgState.onPointerMove = e => {
      lgState.pendingPointer = {
        x: Number(e.clientX) || 0,
        y: Number(e.clientY) || 0,
        target: e.target || null,
      };
      if (lgState.pointerRafId) return;
      lgState.pointerRafId = requestAnimationFrame(flushPointer);
    };

    lgState.onPointerLeave = () => {
      lgState.pendingPointer = null;
      if (lgState.activeHoverEl && lgState.activeHoverEl.style) {
        lgState.activeHoverEl.style.setProperty('--agy-vt-lg-hover', '0');
      }
      lgState.activeHoverEl = null;
    };

    window.addEventListener('pointermove', lgState.onPointerMove, { passive: true });
    document.documentElement?.addEventListener?.('pointerleave', lgState.onPointerLeave, { passive: true });
  };

  const detachLiquidPointerListeners = () => {
    if (lgState.onPointerMove) {
      window.removeEventListener('pointermove', lgState.onPointerMove);
      lgState.onPointerMove = null;
    }
    if (lgState.onPointerLeave) {
      document.documentElement?.removeEventListener?.('pointerleave', lgState.onPointerLeave);
      lgState.onPointerLeave = null;
    }
    if (lgState.pointerRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(lgState.pointerRafId);
    }
    lgState.pointerRafId = null;
    lgState.pendingPointer = null;
    clearPointerVarsOnElement(lgState.activeHoverEl);
    lgState.activeHoverEl = null;
  };

  const cleanupLiquidGlass = () => {
    if (lgState.probeTimer) { clearTimeout(lgState.probeTimer); lgState.probeTimer = null; }
    if (lgState.rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(lgState.rafId);
    lgState.rafId = null;
    if (lgState.observer) { try { lgState.observer.disconnect(); } catch {} lgState.observer = null; }
    detachLiquidPointerListeners();
    lgState.sidebarEl = null;
    lgState.composerEl = null;
    lgState.sidebarKey = '';
    lgState.composerKey = '';
    lgState.probeCount = 0;
    document.getElementById(LG_SVG_ID)?.remove();
  };

  const syncLiquidGlassFilters = () => {
    const enabled = Boolean(config.enabled && config.liquidGlass && mediaInfo.exists && mediaInfo.isSupported);
    if (!enabled) {
      cleanupLiquidGlass();
      return;
    }
    attachLiquidPointerListeners();
    const scaleVal = Math.min(40, Math.max(0, Number(config.refractionStrength) || 0));
    ensureLiquidGlassSvg(scaleVal);
    if (scaleVal <= 0) return;
    const sbEl = document.querySelector('[data-testid="sidebar-split"] > div:first-child');
    const compEl = document.querySelector('.surface-composer-card') || document.querySelector('[data-testid="agent-input-box"] > div.rounded-xl:not(.surface-composer)') || document.querySelector('[data-testid="agent-input-box"] > div.rounded-2xl:not(.surface-composer)');
    if (typeof ResizeObserver === 'function') {
      if (!lgState.observer) {
        lgState.observer = new ResizeObserver(() => {
          if (lgState.rafId) return;
          lgState.rafId = requestAnimationFrame(() => {
            lgState.rafId = null;
            syncLiquidGlassFilters();
          });
        });
      }
      if (sbEl && lgState.sidebarEl !== sbEl) { lgState.sidebarEl = sbEl; lgState.observer.observe(sbEl); }
      if (compEl && lgState.composerEl !== compEl) { lgState.composerEl = compEl; lgState.observer.observe(compEl); }
    }
    updateDisplacementTarget('sidebarKey', LG_SIDEBAR_FILTER_ID, sbEl, 14, 16, config.borderRadiusPx || 20);
    updateDisplacementTarget('composerKey', LG_COMPOSER_FILTER_ID, compEl, 0, 0, config.borderRadiusPx || 20);
    if ((!sbEl || !compEl) && lgState.probeCount < 16 && !lgState.probeTimer) {
      lgState.probeCount++;
      lgState.probeTimer = setTimeout(() => { lgState.probeTimer = null; syncLiquidGlassFilters(); }, 250);
    }
  };

  // ---------------- Win32 TitleBar Overlay ----------------
  const syncTitleBarOverlay = (force = false) => {
    const tbo = window.electronNative?.setTitleBarOverlay;
    if (typeof tbo !== 'function' || window.electronNative?.customWindowControls === true) return;
    const active = Boolean(config.enabled && mediaInfo.exists && mediaInfo.isSupported);
    const dark = isHostDark();
    const bar = document.querySelector('[data-testid="title-menu-bar"]');
    const height = Math.max(24, Math.min(48, Math.round(bar?.getBoundingClientRect()?.height || 29)));
    if (!active) {
      if (!titleBarModified) return;
      titleBarModified = false;
      lastTboSig = '';
      try {
        tbo({ color: dark ? '#131313' : '#FAFAFA', symbolColor: dark ? '#FAFAFA' : '#3F3F46', height });
      } catch {}
      return;
    }
    const symbolColor = dark ? '#e2e8f0' : '#1e293b';
    const sig = 'transparent:' + symbolColor + ':' + height;
    if (!force && sig === lastTboSig) return;
    lastTboSig = sig;
    try {
      tbo({ color: '#00000000', symbolColor, height });
      titleBarModified = true;
    } catch {}
  };

  // ---------------- Browser-Hole Cutout Manager ----------------
  const isVisibleHoleEl = el => {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    try {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    } catch {}
    if (typeof el.closest === 'function' && el.closest('[data-split-overlaid="true"]')) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 80 && r.height >= 80;
  };

  const toHoleRect = r => ({
    left: Math.max(0, Math.floor(r.left)),
    top: Math.max(0, Math.floor(r.top)),
    right: Math.ceil(r.right),
    bottom: Math.ceil(r.bottom),
  });

  const findBrowserHoleRects = () => {
    const out = [];
    const explicitEls = document.querySelectorAll('[data-browser-hole="true"], [data-browser-hole]:not([data-browser-hole="false"]), [data-testid="browser-hole"], [data-testid="browser-viewport"], [data-testid="browser-webview-container"], .browser-hole');
    for (const el of explicitEls) {
      if (!isVisibleHoleEl(el)) continue;
      const hr = toHoleRect(el.getBoundingClientRect());
      if (hr.right > hr.left && hr.bottom > hr.top) out.push(hr);
    }
    if (out.length > 0) return out;

    const holeShell = document.querySelector('[data-has-browser-hole="true"]');
    if (!holeShell) return [];

    let panels = Array.from(document.querySelectorAll('[data-side-panel-body]')).filter(isVisibleHoleEl);
    if (panels.length === 0) {
      panels = Array.from(document.querySelectorAll('[data-testid="aux-pane-split"] > div:last-child')).filter(isVisibleHoleEl);
    }

    for (const panel of panels) {
      const bodyRect = panel.getBoundingClientRect();
      let cur = panel;
      let chosen = bodyRect;
      for (let depth = 0; depth < 8 && cur && cur.children; depth++) {
        const kids = Array.from(cur.children).filter(ch => {
          if (!ch || typeof ch.getBoundingClientRect !== 'function') return false;
          try {
            const cs = getComputedStyle(ch);
            if (cs.visibility === 'hidden' || cs.display === 'none') return false;
          } catch {}
          const cr = ch.getBoundingClientRect();
          return cr.width >= bodyRect.width * 0.75 && cr.height > 0;
        });
        if (kids.length === 1) {
          cur = kids[0];
          continue;
        }
        if (kids.length >= 2) {
          let bestRect = null;
          let bestArea = 0;
          for (const ch of kids) {
            const cr = ch.getBoundingClientRect();
            if (cr.height < 120) continue;
            if (ch.classList && ch.classList.contains('browser-hole-opaque')) continue;
            if (typeof ch.querySelector === 'function' && (ch.querySelector('[data-side-panel-strip]') || ch.querySelector('input'))) continue;
            const area = cr.width * cr.height;
            if (area > bestArea) {
              bestArea = area;
              bestRect = cr;
            }
          }
          if (bestRect && bestRect.height >= bodyRect.height * 0.45) {
            chosen = bestRect;
          }
        }
        break;
      }
      const hr = toHoleRect(chosen);
      if (hr.right > hr.left && hr.bottom > hr.top) out.push(hr);
    }
    return out;
  };

  const parseOpaqueBgAlpha = bgStr => {
    const s = String(bgStr || '').trim().toLowerCase();
    if (!s || s === 'transparent') return 0;
    const rgba = /^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/.exec(s);
    if (rgba) return Number(rgba[1]);
    if (/^rgb\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*\)$/.test(s)) return 1;
    const colorFn = /^color\([^)]*\)$/.test(s);
    if (colorFn) {
      const slash = /\/\s*([\d.]+)\s*\)$/.exec(s);
      return slash ? Number(slash[1]) : 1;
    }
    return 0;
  };

  const HOLE_SKIP_CARD_SEL = 'button, input, textarea, select, pre, code, [role="dialog"], [role="menu"], [role="listbox"], .surface-composer-card, [data-testid="agent-input-box"], [data-testid="user-message-bubble"], [data-testid="agent-response"], [data-testid="step-plan"], [data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], .artifact-card';

  const clearOpaqueChatBackdrops = () => {
    if (disposed || document.documentElement.getAttribute('data-agy-vt') !== 'on') return;
    const bodyEl = document.querySelector('[data-main-content-body]:has([data-testid="conversation-view"], .agy-home)');
    if (!bodyEl || typeof bodyEl.getBoundingClientRect !== 'function') return;
    const br = bodyEl.getBoundingClientRect();
    if (br.width < 100 || br.height < 100) return;

    const candidates = new Set();
    const anchor = bodyEl.querySelector('[data-testid="conversation-view"], .agy-home') || bodyEl;
    let anc = anchor;
    while (anc && anc !== document.body && anc !== document.documentElement) {
      if (typeof anc.closest === 'function') {
        if (
          anc.closest('[data-side-panel-body]') ||
          anc.closest('[data-testid="sidebar-split"] > div:first-child') ||
          anc.closest('#' + ROOT_ID) ||
          anc.closest('#agy-vt-monitor-overlay')
        ) {
          break;
        }
      }
      candidates.add(anc);
      if (anc.classList && anc.classList.contains('agy-shell')) break;
      anc = anc.parentElement;
    }

    candidates.add(bodyEl);
    const descs = bodyEl.querySelectorAll('div, main, section');
    for (const el of descs) {
      if (candidates.has(el)) continue;
      if (typeof el.matches === 'function' && el.matches(HOLE_SKIP_CARD_SEL)) continue;
      if (typeof el.closest === 'function' && el.closest(HOLE_SKIP_CARD_SEL)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= br.width * 0.88 && r.height >= br.height * 0.72) {
        candidates.add(el);
      }
    }

    for (const el of candidates) {
      if (!el || typeof el.getAttribute !== 'function') continue;
      if (typeof el.matches === 'function' && el.matches(HOLE_SKIP_CARD_SEL)) continue;
      if (typeof el.closest === 'function' && el.closest(HOLE_SKIP_CARD_SEL)) continue;
      const cs = getComputedStyle(el);
      if (parseOpaqueBgAlpha(cs.backgroundColor) >= 0.85) {
        if (el.getAttribute('data-agy-vt-clear-bg') !== '1') {
          el.setAttribute('data-agy-vt-clear-bg', '1');
        }
        if (parseOpaqueBgAlpha(getComputedStyle(el).backgroundColor) >= 0.85 && el.style) {
          el.style.setProperty('background-color', 'transparent', 'important');
          el.style.setProperty('background', 'transparent', 'important');
        }
        clearedHoleBgEls.add(el);
      }
      for (const pseudo of ['::before', '::after']) {
        let pcs;
        try { pcs = getComputedStyle(el, pseudo); } catch { continue; }
        if (pcs && pcs.content && pcs.content !== 'none' && pcs.content !== 'normal' && parseOpaqueBgAlpha(pcs.backgroundColor) >= 0.85) {
          if (el.getAttribute('data-agy-vt-clear-pseudo') !== '1') {
            el.setAttribute('data-agy-vt-clear-pseudo', '1');
          }
          clearedHolePseudoEls.add(el);
        }
      }
    }
  };

  const cleanupBrowserHoleObservers = () => {
    if (holeRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(holeRafId);
    }
    holeRafId = null;
    if (holeAttrObserver) {
      try { holeAttrObserver.disconnect(); } catch {}
      holeAttrObserver = null;
    }
    if (holeResizeObserver) {
      try { holeResizeObserver.disconnect(); } catch {}
      holeResizeObserver = null;
    }
    holeObservedShell = null;
    holeObservedSideEl = null;
    lastHoleClipSig = '';
    for (const el of clearedHoleBgEls) {
      try {
        el.removeAttribute('data-agy-vt-clear-bg');
        el.style?.removeProperty('background-color');
        el.style?.removeProperty('background');
      } catch {}
    }
    clearedHoleBgEls.clear();
    for (const el of clearedHolePseudoEls) {
      try {
        el.removeAttribute('data-agy-vt-clear-pseudo');
      } catch {}
    }
    clearedHolePseudoEls.clear();
    const root = document.getElementById(ROOT_ID);
    if (root && root.style) {
      root.style.clipPath = '';
      root.style.webkitClipPath = '';
    }
  };

  const scheduleBrowserHoleSync = () => {
    if (disposed || holeRafId) return;
    if (typeof requestAnimationFrame === 'function') {
      holeRafId = requestAnimationFrame(() => {
        holeRafId = null;
        syncBrowserHoleClip();
      });
    } else {
      syncBrowserHoleClip();
    }
  };

  const syncBrowserHoleClip = () => {
    if (disposed) return;
    const shell = document.querySelector('.agy-inset-shell') || document.querySelector('.agy-sheet');
    if (shell !== holeObservedShell) {
      if (holeAttrObserver) {
        try { holeAttrObserver.disconnect(); } catch {}
        holeAttrObserver = null;
      }
      holeObservedShell = shell;
      if (shell && typeof MutationObserver === 'function') {
        holeAttrObserver = new MutationObserver(() => { scheduleBrowserHoleSync(); });
        holeAttrObserver.observe(shell, {
          attributes: true,
          attributeFilter: ['data-has-browser-hole', 'data-side-panel-docked', 'data-side-panel-maximized'],
        });
      }
    }

    const sideEl = document.querySelector('[data-side-panel-body]');
    if (sideEl !== holeObservedSideEl) {
      if (holeResizeObserver) {
        try { holeResizeObserver.disconnect(); } catch {}
        holeResizeObserver = null;
      }
      holeObservedSideEl = sideEl;
      if (typeof ResizeObserver === 'function' && document.body) {
        holeResizeObserver = new ResizeObserver(() => { scheduleBrowserHoleSync(); });
        try { holeResizeObserver.observe(document.body); } catch {}
        if (sideEl) {
          try { holeResizeObserver.observe(sideEl); } catch {}
        }
      }
    }

    clearOpaqueChatBackdrops();

    const root = document.getElementById(ROOT_ID);
    if (!root || !root.style) return;
    const rects = findBrowserHoleRects();
    if (rects.length === 0) {
      if (lastHoleClipSig !== '') {
        lastHoleClipSig = '';
        root.style.clipPath = '';
        root.style.webkitClipPath = '';
      }
      return;
    }

    const pts = ['0px 0px', '100% 0px', '100% 100%', '0px 100%', '0px 0px'];
    for (const r of rects) {
      pts.push(
        r.left + 'px ' + r.top + 'px',
        r.left + 'px ' + r.bottom + 'px',
        r.right + 'px ' + r.bottom + 'px',
        r.right + 'px ' + r.top + 'px',
        r.left + 'px ' + r.top + 'px',
        '0px 0px'
      );
    }
    const poly = 'polygon(evenodd, ' + pts.join(', ') + ')';
    if (poly === lastHoleClipSig) return;
    lastHoleClipSig = poly;
    root.style.clipPath = poly;
    root.style.webkitClipPath = poly;
  };

  // ---------------- Full-Canvas Background Video / Image Lifecycle ----------------
  const syncBackgroundMedia = () => {
    ensureStyleTag();
    const html = document.documentElement;
    const active = Boolean(config.enabled && mediaInfo.exists && mediaInfo.isSupported && mediaInfo.mediaUrl);
    const dark = isHostDark();

    html.setAttribute('data-agy-vt-theme', dark ? 'dark' : 'light');
    if (!active) {
      html.removeAttribute('data-agy-vt');
      html.removeAttribute('data-agy-vt-lg');
      html.removeAttribute('data-agy-vt-refract');
      currentMediaKey = '';
      const rootEl = document.getElementById(ROOT_ID);
      const mediaEl = document.getElementById(MEDIA_ID);
      if (mediaEl && mediaEl.tagName === 'VIDEO') {
        try { mediaEl.pause(); mediaEl.removeAttribute('src'); mediaEl.load(); } catch {}
      }
      rootEl?.remove();
      cleanupLiquidGlass();
      cleanupBrowserHoleObservers();
      syncTitleBarOverlay(false);
      return;
    }

    html.setAttribute('data-agy-vt', 'on');
    if (config.liquidGlass !== false) {
      html.setAttribute('data-agy-vt-lg', 'on');
      if (Number(config.refractionStrength) > 0) html.setAttribute('data-agy-vt-refract', 'on');
      else html.removeAttribute('data-agy-vt-refract');
    } else {
      html.removeAttribute('data-agy-vt-lg');
      html.removeAttribute('data-agy-vt-refract');
    }

    const s = html.style;
    const dim = Number(config.dimOpacity ?? 0.18);
    const card = Number(config.cardOpacity ?? 0.20);
    const bubble = Number(config.bubbleOpacity ?? 0.24);
    const sidebar = Number(config.sidebarOpacity ?? 0.20);
    const composer = Number(config.composerOpacity ?? 0.22);
    s.setProperty('--agy-vt-dim', String(dim));
    s.setProperty('--agy-vt-light-dim', String(Math.max(0.06, Math.round(dim * 0.78 * 100) / 100)));
    s.setProperty('--agy-vt-card-alpha', String(card));
    s.setProperty('--agy-vt-light-card', String(Math.min(0.92, Math.max(0.14, Math.round((card + 0.08) * 100) / 100))));
    s.setProperty('--agy-vt-bubble-alpha', String(bubble));
    s.setProperty('--agy-vt-light-bubble', String(Math.min(0.94, Math.max(0.18, Math.round((bubble + 0.10) * 100) / 100))));
    s.setProperty('--agy-vt-sidebar-alpha', String(sidebar));
    s.setProperty('--agy-vt-light-sidebar', String(Math.min(0.92, Math.max(0.16, Math.round((sidebar + 0.08) * 100) / 100))));
    s.setProperty('--agy-vt-composer-alpha', String(composer));
    s.setProperty('--agy-vt-light-composer', String(Math.min(0.94, Math.max(0.18, Math.round((composer + 0.10) * 100) / 100))));
    const rawBlur = Number(config.blurPx ?? 8) || 0;
    const lgBlur = rawBlur <= 0 ? 0 : Math.min(5, Math.max(0.5, rawBlur * 0.30));
    s.setProperty('--agy-vt-blur', rawBlur + 'px');
    s.setProperty('--agy-vt-lg-blur', lgBlur.toFixed(1) + 'px');
    s.setProperty('--agy-vt-radius', (config.borderRadiusPx ?? 20) + 'px');
    s.setProperty('--agy-vt-pos-x', (config.posX ?? 50) + '%');
    s.setProperty('--agy-vt-pos-y', (config.posY ?? 50) + '%');
    s.setProperty('--agy-vt-scale', String(config.mediaScale ?? 1.00));
    s.setProperty('--agy-vt-media-filter', 'brightness(' + (config.brightness ?? 1) + ') contrast(' + (config.contrast ?? 1) + ') saturate(' + (config.saturate ?? 1) + ')');

    const spec = config.liquidGlass !== false ? Math.min(1, Math.max(0, Number(config.specularIntensity ?? 0.72))) : 0;
    s.setProperty('--agy-vt-lg-sheen', (spec * 0.20).toFixed(3));
    s.setProperty('--agy-vt-lg-hi', (spec * 0.86).toFixed(3));
    s.setProperty('--agy-vt-lg-rim-hi', (spec * 0.96).toFixed(3));
    s.setProperty('--agy-vt-lg-rim-mid', (spec * 0.34).toFixed(3));
    s.setProperty('--agy-vt-lg-rim-bot', (spec * 0.52).toFixed(3));
    s.setProperty('--agy-vt-lg-bevel-top', (spec * 0.66).toFixed(3));
    s.setProperty('--agy-vt-lg-glow', (spec * 0.26).toFixed(3));

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.setAttribute('aria-hidden', 'true');
      const scrim = document.createElement('div');
      scrim.id = SCRIM_ID;
      root.appendChild(scrim);
      (document.body || document.documentElement).prepend(root);
    }

    const nextKey = mediaInfo.mediaType + '|' + mediaInfo.mediaUrl;
    let mediaEl = document.getElementById(MEDIA_ID);
    const wantTag = mediaInfo.mediaType === 'video' ? 'VIDEO' : 'IMG';
    if (!mediaEl || mediaEl.tagName !== wantTag || currentMediaKey !== nextKey) {
      if (mediaEl) {
        if (mediaEl.tagName === 'VIDEO') {
          try { mediaEl.pause(); mediaEl.removeAttribute('src'); mediaEl.load(); } catch {}
        }
        mediaEl.remove();
      }
      currentMediaKey = nextKey;
      if (wantTag === 'VIDEO') {
        mediaEl = document.createElement('video');
        mediaEl.id = MEDIA_ID;
        mediaEl.autoplay = true;
        mediaEl.loop = true;
        mediaEl.playsInline = true;
        mediaEl.preload = 'auto';
        mediaEl.muted = config.muted !== false;
        mediaEl.src = mediaInfo.mediaUrl;
      } else {
        mediaEl = document.createElement('img');
        mediaEl.id = MEDIA_ID;
        mediaEl.alt = '';
        mediaEl.decoding = 'async';
        mediaEl.src = mediaInfo.mediaUrl;
      }
      root.prepend(mediaEl);
    }

    if (mediaEl && mediaEl.tagName === 'VIDEO') {
      mediaEl.muted = config.muted !== false;
      mediaEl.volume = Math.min(1, Math.max(0, Number(config.volume ?? 0.3)));
      mediaEl.playbackRate = Math.min(2, Math.max(0.25, Number(config.playbackRate ?? 1)));
      const hasModal = Boolean(config.pauseOnModal && document.querySelector('[role="dialog"]'));
      const hidden = document.visibilityState === 'hidden';
      const shouldPause = Boolean(config.videoPaused || hasModal || hidden);
      if (shouldPause) {
        if (!mediaEl.paused) try { mediaEl.pause(); } catch {}
      } else if (mediaEl.paused) {
        try { void mediaEl.play().catch(() => {}); } catch {}
      }
    }

    syncLiquidGlassFilters();
    syncBrowserHoleClip();
    syncTitleBarOverlay(false);
  };

  const syncRotationTimer = () => {
    const mins = Math.max(0, Math.round(Number(config.rotateIntervalMin || 0)));
    const sig = String(Boolean(config.enabled)) + ':' + mins + ':' + (config.rotateOrder || 'sequential') + ':' + library.length;
    if (sig === rotateTimerSig) return;
    rotateTimerSig = sig;
    if (rotateTimer) { clearInterval(rotateTimer); rotateTimer = null; }
    if (config.enabled && mins > 0 && library.length >= 2) {
      rotateTimer = setInterval(() => {
        if (disposed || !config.enabled) return;
        const action = config.rotateOrder === 'random' ? 'randomWallpaper' : 'nextWallpaper';
        void invokeSidecar({ action });
      }, mins * 60_000);
    }
  };

  // ---------------- Context Compaction Engine ----------------
  const inspectQueuedItemIsCompact = item => {
    if (!item) return false;
    if (typeof item === 'string') return /^\s*\/compact(?:\s|$)/i.test(item);
    if (typeof item !== 'object') return false;
    try {
      const step = item.step && typeof item.step === 'object' ? item.step : item;
      if (typeof step.userResponse === 'string' && /^\s*\/compact(?:\s|$)/i.test(step.userResponse)) return true;
      if (typeof step.text === 'string' && /^\s*\/compact(?:\s|$)/i.test(step.text)) return true;
      const items = Array.isArray(step.items) ? step.items : [];
      for (const entry of items) {
        const ch = entry?.chunk && typeof entry.chunk === 'object' ? entry.chunk : entry;
        if (ch?.case === 'text' && typeof ch.value === 'string' && /^\s*\/compact(?:\s|$)/i.test(ch.value)) return true;
        if (ch?.case === 'item' && ch.value?.scopeItem?.case === 'slashCommand') {
          const name = String(ch.value.scopeItem.value?.info?.name || ch.value.scopeItem.value?.name || '').trim().toLowerCase();
          if (name === 'compact') return true;
        }
      }
    } catch {}
    return false;
  };

  const readComposerControl = () => {
    const ib = document.querySelector('[data-testid="agent-input-box"]');
    if (!ib) return null;
    const fk = Object.keys(ib).find(k => k.startsWith('__reactFiber$'));
    let f = fk && ib[fk];
    if (f?.alternate) {
      let root = f;
      while (root.return) root = root.return;
      if (root.stateNode?.current && root !== root.stateNode.current) f = f.alternate;
    }
    let propsFound = null;
    for (let i = 0; f && i < 16; f = f.return, i++) {
      const p = f.memoizedProps;
      if (p && typeof p === 'object' && typeof p.handleSubmit === 'function') {
        propsFound = p;
        break;
      }
    }
    const isRunning = Boolean(propsFound?.isRunning) || Boolean(document.querySelector('button[data-testid="input-cancel-button"]'));
    let queuedCount = 0;
    let hasQueuedCompact = false;
    const qCard = ib.querySelector('[data-testid="queued-messages-card"]') || document.querySelector('[data-testid="queued-messages-card"]');
    if (qCard) {
      try {
        const qfk = Object.keys(qCard).find(k => k.startsWith('__reactFiber$'));
        let qf = qfk && qCard[qfk];
        for (let i = 0; qf && i < 10; qf = qf.return, i++) {
          const qp = qf.memoizedProps;
          const items = qp?.queuedMessages || qp?.messages || qp?.items;
          if (Array.isArray(items)) {
            queuedCount = Math.max(queuedCount, items.length);
            if (items.some(inspectQueuedItemIsCompact)) hasQueuedCompact = true;
            break;
          }
        }
      } catch {}
      const txt = qCard.textContent || '';
      if (/\/compact\b/i.test(txt)) hasQueuedCompact = true;
      if (queuedCount === 0 && /\d/.test(txt)) queuedCount = 1;
    }
    const hasActiveBackgroundWork = Boolean(telemetry?.context?.activity?.running || telemetry?.context?.hasPendingCompact);
    return { ib, props: propsFound, isRunning, queuedCount, hasQueuedCompact, hasActiveBackgroundWork };
  };

  const triggerCompactContext = async ({ auto = false } = {}) => {
    if (compactSubmitting) return false;
    const ctrl = readComposerControl();
    if (!ctrl) {
      if (!auto) showToast('未找到当前对话输入框', true);
      return false;
    }
    if (ctrl.hasQueuedCompact) {
      if (!auto) showToast('排队队列中已存在待执行的 /compact');
      return false;
    }
    if (auto && (ctrl.isRunning || ctrl.queuedCount > 0 || ctrl.hasActiveBackgroundWork)) return false;
    if (ctrl.isRunning) {
      if (!auto) {
        if (oneShotCompactPending) {
          oneShotCompactPending = false;
          oneShotCompactConvId = '';
          showToast('已取消预约压缩');
        } else {
          oneShotCompactPending = true;
          oneShotCompactConvId = readConversationId() || '';
          showToast('当前正在回复中，已预约在本轮结束后自动压缩');
        }
        syncSidebarDock(true);
      }
      return false;
    }

    const convId = readConversationId() || telemetry?.context?.conversationId || 'current';
    const reqCount = telemetry?.context?.requestCount || 0;
    const completedCompactCount = Number(telemetry?.context?.completedCompactCount || 0);
    const prevRecord = lastCompactByConv.get(convId);
    const nextRecord = { at: Date.now(), reqCount, completedCompactCount };

    const p = ctrl.props;
    const compactDef = Array.isArray(p?.slashCommandItems)
      ? p.slashCommandItems.find(x => x?.info?.name === 'compact' || x?.title === 'compact')
      : null;
    if (typeof p?.handleSubmit === 'function' && compactDef?.info) {
      compactSubmitting = true;
      lastCompactByConv.set(convId, nextRecord);
      oneShotCompactPending = false;
      oneShotCompactConvId = '';
      try {
        const chunk = {
          $typeName: 'exa.codeium_common_pb.TextOrScopeItem',
          chunk: {
            case: 'item',
            value: {
              $typeName: 'exa.codeium_common_pb.ContextScopeItem',
              scopeItem: {
                case: 'slashCommand',
                value: {
                  $typeName: 'exa.codeium_common_pb.SlashCommandScopeItem',
                  info: compactDef.info,
                  argumentValues: {},
                },
              },
            },
          },
        };
        await p.handleSubmit([chunk], [], () => {});
        showToast(auto ? '上下文超过阈值，已自动执行 /compact 压缩' : '已触发 /compact 上下文压缩');
        syncSidebarDock(true);
        setTimeout(() => { if (!disposed) void invokeSidecar({ action: 'refreshState' }); }, 1800);
        return true;
      } catch {
        if (prevRecord) lastCompactByConv.set(convId, prevRecord);
        else lastCompactByConv.delete(convId);
      } finally {
        compactSubmitting = false;
      }
    }

    const editor = ctrl.ib.querySelector('[contenteditable="true"]');
    if (editor && !(editor.textContent || '').trim()) {
      compactSubmitting = true;
      lastCompactByConv.set(convId, nextRecord);
      oneShotCompactPending = false;
      oneShotCompactConvId = '';
      try {
        editor.focus();
        document.execCommand('insertText', false, '/compact');
        await new Promise(r => setTimeout(r, 120));
        const sendBtn = ctrl.ib.querySelector('button[data-testid="send-button"]');
        if (sendBtn && !sendBtn.disabled) sendBtn.click();
        else editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
        showToast(auto ? '已自动发送 /compact 压缩上下文' : '已发送 /compact 压缩上下文');
        syncSidebarDock(true);
        setTimeout(() => { if (!disposed) void invokeSidecar({ action: 'refreshState' }); }, 1800);
        return true;
      } catch {
        if (prevRecord) lastCompactByConv.set(convId, prevRecord);
        else lastCompactByConv.delete(convId);
      } finally {
        compactSubmitting = false;
      }
    }
    if (!auto) showToast('输入框中有未发送草稿，请清空后重试', true);
    return false;
  };

  const checkAutoCompactTick = () => {
    if (disposed) return;
    const ctrl = readComposerControl();
    if (!ctrl) return;
    const curConvId = readConversationId() || '';
    const busyNow = Boolean(ctrl.isRunning || ctrl.hasActiveBackgroundWork || ctrl.queuedCount > 0);
    if (lastObservedConvId === null) { lastObservedConvId = curConvId; wasAgentBusy = busyNow; return; }
    if (curConvId !== lastObservedConvId) { lastObservedConvId = curConvId; wasAgentBusy = busyNow; return; }
    const justFinished = wasAgentBusy && !busyNow;
    wasAgentBusy = busyNow;

    if (busyNow) {
      if (autoCompactTimer) { clearTimeout(autoCompactTimer); autoCompactTimer = null; autoCompactTimerKind = ''; }
      return;
    }

    if (oneShotCompactPending) {
      if (oneShotCompactConvId && curConvId && oneShotCompactConvId !== curConvId) {
        oneShotCompactPending = false; oneShotCompactConvId = ''; syncSidebarDock(true); return;
      }
      if (autoCompactTimer && autoCompactTimerKind === 'oneshot') return;
      if (autoCompactTimer) clearTimeout(autoCompactTimer);
      autoCompactTimerKind = 'oneshot';
      autoCompactTimer = setTimeout(() => {
        autoCompactTimer = null; autoCompactTimerKind = '';
        if (disposed || !oneShotCompactPending) return;
        oneShotCompactPending = false; oneShotCompactConvId = '';
        void triggerCompactContext({ auto: false });
      }, 900);
      return;
    }

    if (!config.autoCompactEnabled) return;
    const ctx = telemetry?.context;
    if (!ctx || ctx.compacted || ctx.hasPendingCompact || ctx.activity?.running) return;
    if (curConvId && ctx.conversationId && curConvId !== ctx.conversationId) return;
    const pct = Number(ctx.contextPct || 0);
    const thresh = Number(config.autoCompactThreshold ?? 80);
    if (pct <= thresh) return;
    const prev = lastCompactByConv.get(curConvId || ctx.conversationId || 'current');
    if (prev && Date.now() - prev.at < 45_000) return;
    if (prev && Number(ctx.requestCount || 0) <= prev.reqCount && Number(ctx.completedCompactCount || 0) <= prev.completedCompactCount) return;

    if (autoCompactTimer && autoCompactTimerKind === 'auto') return;
    if (autoCompactTimer) clearTimeout(autoCompactTimer);
    autoCompactTimerKind = 'auto';
    autoCompactTimer = setTimeout(() => {
      autoCompactTimer = null; autoCompactTimerKind = '';
      if (!disposed && config.autoCompactEnabled) void triggerCompactContext({ auto: true });
    }, justFinished ? 1500 : 800);
  };

  // ---------------- Config Push Helper ----------------
  const pushConfigPatch = async (patch, { skipDock = false } = {}) => {
    localRev++;
    config = { ...config, ...patch };
    syncBackgroundMedia();
    syncRotationTimer();
    if (!skipDock) syncSidebarDock(true);
    if (popoverHost) renderPopover();
    if (settingsTabActive) renderSettingsPane();
    const res = await invokeSidecar({ action: 'updateConfig', patch });
    if (res?.config) {
      config = res.config;
      if (res.media) mediaInfo = res.media;
      if (Array.isArray(res.library)) library = res.library;
      syncBackgroundMedia();
      if (!skipDock) syncSidebarDock(true);
      if (popoverHost) renderPopover();
      if (settingsTabActive) renderSettingsPane();
    }
  };

  // ---------------- Quick Studio Popover (from status dock gauge trigger button) ----------------
  const closePopover = () => {
    if (popoverHost) {
      popoverHost.remove();
      popoverHost = null;
    }
    document.removeEventListener('pointerdown', onPopoverOutside, true);
    document.removeEventListener('keydown', onPopoverKeyDown, true);
  };

  const onPopoverOutside = ev => {
    if (!popoverHost) return;
    if (ev.target === popoverHost || popoverHost.contains(ev.target)) return;
    if (dockHost && (ev.target === dockHost || dockHost.contains(ev.target))) return;
    closePopover();
  };

  const onPopoverKeyDown = ev => {
    if (ev.key === 'Escape') closePopover();
  };

  const positionPopover = () => {
    if (!popoverHost?.shadowRoot || !dockHost) return;
    const panel = popoverHost.shadowRoot.querySelector('.pop');
    if (!panel) return;
    const dr = dockHost.getBoundingClientRect();
    const pw = panel.offsetWidth || 308;
    const ph = panel.offsetHeight || 360;
    const left = Math.min(window.innerWidth - pw - 12, Math.max(10, dr.right + 10));
    const top = Math.min(window.innerHeight - ph - 12, Math.max(12, dr.bottom - ph));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  };

  const openVideoThemeSettings = () => {
    closePopover();
    const existingModal = findNativeSettingsDialog();
    if (existingModal) {
      activateOurSettingsTab(existingModal);
      return;
    }
    const btn = document.querySelector('button[data-testid="settings-button"]');
    if (btn) btn.click();
    let tries = 0;
    const waitModal = () => {
      if (disposed) return;
      const dlg = findNativeSettingsDialog();
      if (dlg) {
        ensureSettingsNavButton(dlg);
        activateOurSettingsTab(dlg);
        return;
      }
      if (++tries < 20) setTimeout(waitModal, 100);
    };
    setTimeout(waitModal, 100);
  };

  const renderPopover = () => {
    if (!popoverHost?.shadowRoot) return;
    const dark = isHostDark();
    const dash = telemetry?.dashboard?.totals?.today || {};
    const inTot = (dash.cached || 0) + (dash.uncached || 0);
    const hitPct = inTot > 0 ? Math.round((dash.cached / inTot) * 100) : 0;
    const ctx = telemetry?.context || {};
    const fg = dark ? 'rgba(248,250,252,0.94)' : '#0f172a';
    const sub = dark ? 'rgba(203,213,225,0.62)' : 'rgba(15,23,42,0.52)';
    const bd = dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.11)';
    const popBd = dark ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.85)';
    const bg = dark ? 'linear-gradient(152deg, rgba(20,26,36,0.58), rgba(14,19,28,0.48))' : 'linear-gradient(152deg, rgba(255,255,255,0.78), rgba(244,247,255,0.68))';
    const cardBg = dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)';
    const activeWpName = mediaInfo?.fileName || '未选择壁纸';

    const shadow = popoverHost.shadowRoot;
    shadow.innerHTML = [
      '<style>',
      '* { box-sizing: border-box; }',
      '.pop { position: fixed; width: 308px; max-height: calc(100vh - 28px); overflow-y: auto; pointer-events: auto; padding: 12px; border-radius: 16px; border: 1px solid ' + popBd + '; background: ' + bg + '; color: ' + fg + '; backdrop-filter: blur(20px) saturate(115%); -webkit-backdrop-filter: blur(20px) saturate(115%); box-shadow: inset 0 1px 0 rgba(255,255,255,' + (dark ? '0.28' : '0.92') + '), 0 18px 48px rgba(0,0,0,' + (dark ? '0.42' : '0.14') + '); font-family: system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif; font-size: 12px; }',
      '.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
      '.title { font-weight: 700; font-size: 13px; display: flex; align-items: center; gap: 6px; }',
      '.spark { display: inline-flex; align-items: center; justify-content: center; color: ' + (dark ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.82)') + '; font-weight: 700; }',
      '.xbtn { border: 0; background: transparent; color: ' + sub + '; cursor: pointer; font-size: 14px; padding: 2px 6px; border-radius: 6px; }',
      '.xbtn:hover { background: ' + cardBg + '; color: ' + fg + '; }',
      '.card { margin-top: 9px; padding: 9px 10px; border-radius: 11px; background: ' + cardBg + '; border: 1px solid ' + bd + '; }',
      '.lbl { font-size: 10.5px; color: ' + sub + '; margin-bottom: 5px; display: flex; justify-content: space-between; }',
      '.wp-name { font-weight: 600; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }',
      '.btns { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-top: 7px; }',
      '.btn { border: 1px solid ' + bd + '; background: ' + cardBg + '; color: ' + fg + '; border-radius: 8px; padding: 5px 4px; font-size: 11px; cursor: pointer; text-align: center; white-space: nowrap; transition: background-color .14s ease, border-color .14s ease; }',
      '.btn:hover { background: ' + (dark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.07)') + '; }',
      '.btn.on { background: ' + (dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.09)') + '; border-color: ' + (dark ? 'rgba(255,255,255,0.32)' : 'rgba(15,23,42,0.20)') + '; box-shadow: inset 0 1px 0 rgba(255,255,255,' + (dark ? '0.28' : '0.85') + '); color: ' + fg + '; font-weight: 600; }',
      '.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 7px; }',
      '.stat { padding: 6px 8px; border-radius: 8px; background: ' + cardBg + '; }',
      '.stat-k { font-size: 10px; color: ' + sub + '; }',
      '.stat-v { font-size: 12.5px; font-weight: 700; margin-top: 1px; font-variant-numeric: tabular-nums; }',
      '.sl { margin-top: 7px; }',
      'input[type=range] { width: 100%; accent-color: ' + (dark ? '#e2e8f0' : '#334155') + '; cursor: pointer; }',
      '.full-btn { width: 100%; margin-top: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.14)') + '; background: ' + (dark ? 'linear-gradient(155deg, rgba(255,255,255,0.18), rgba(255,255,255,0.07))' : 'linear-gradient(155deg, rgba(255,255,255,0.82), rgba(241,245,249,0.62))') + '; box-shadow: inset 0 1px 0 rgba(255,255,255,' + (dark ? '0.30' : '0.94') + '); color: ' + fg + '; font-weight: 600; font-size: 11.5px; cursor: pointer; transition: filter .14s ease, transform .12s ease; }',
      '.full-btn:hover { filter: brightness(1.08); }',
      '.full-btn:active { transform: scale(0.985); }',
      '</style>',
      '<div class="pop">',
      '  <div class="row">',
      '    <div class="title"><span class="spark">' + gaugeLogoSvg(15) + '</span><span>Lucid Studio · 快捷控制台</span></div>',
      '    <button type="button" class="xbtn" id="popClose">✕</button>',
      '  </div>',
      '  <div class="card">',
      '    <div class="lbl"><span>当前壁纸 (' + (library.length || 0) + ')</span><span>' + (mediaInfo.mediaType === 'video' ? '视频' : mediaInfo.mediaType === 'image' ? '图片' : '无') + '</span></div>',
      '    <div class="wp-name" title="' + escHtml(activeWpName) + '">' + escHtml(activeWpName) + '</div>',
      '    <div class="btns">',
      '      <button type="button" class="btn" id="popNext">下一张</button>',
      '      <button type="button" class="btn" id="popRand">随机</button>',
      '      <button type="button" class="btn' + (config.videoPaused ? ' on' : '') + '" id="popPause">' + (config.videoPaused ? '继续' : '定格') + '</button>',
      '      <button type="button" class="btn' + (!config.muted ? ' on' : '') + '" id="popMute">' + (config.muted ? '静音' : '有声') + '</button>',
      '    </div>',
      '  </div>',
      '  <div class="card">',
      '    <div class="lbl"><span>快捷开关与质感</span></div>',
      '    <div class="grid2">',
      '      <button type="button" class="btn' + (config.enabled ? ' on' : '') + '" id="popEnable">动态背景：' + (config.enabled ? '开' : '关') + '</button>',
      '      <button type="button" class="btn' + (config.liquidGlass ? ' on' : '') + '" id="popLg">液态玻璃：' + (config.liquidGlass ? '开' : '关') + '</button>',
      '    </div>',
      '    <div class="sl">',
      '      <div class="lbl"><span>毛玻璃模糊</span><span id="popBlurVal">' + (config.blurPx ?? 8) + ' px</span></div>',
      '      <input type="range" id="popBlur" min="0" max="32" step="1" value="' + (config.blurPx ?? 8) + '" />',
      '    </div>',
      '    <div class="sl">',
      '      <div class="lbl"><span>画布压暗遮罩</span><span id="popDimVal">' + Math.round((config.dimOpacity ?? 0.18) * 100) + '%</span></div>',
      '      <input type="range" id="popDim" min="0" max="0.85" step="0.01" value="' + (config.dimOpacity ?? 0.18) + '" />',
      '    </div>',
      '  </div>',
      '  <div class="card">',
      '    <div class="lbl"><span>今日用量概览</span><span>' + escHtml(ctx.modelName || '') + '</span></div>',
      '    <div class="grid2">',
      '      <div class="stat"><div class="stat-k">今日 Token / 请求</div><div class="stat-v">' + fmtTok(dash.tokens || 0) + ' · ' + (dash.requests || 0) + '次</div></div>',
      '      <div class="stat"><div class="stat-k">缓存命中 / 预估费用</div><div class="stat-v">' + hitPct + '% · ' + fmtUsd(dash.costUsd || 0) + '</div></div>',
      '    </div>',
      '  </div>',
      '  <button type="button" class="full-btn" id="popOpenMon">📈 打开全屏「监控台」</button>',
      '  <button type="button" class="full-btn" id="popOpenFull">⚙ 打开完整「Lucid Studio」设置</button>',
      '</div>',
    ].join('\n');

    shadow.getElementById('popClose').onclick = closePopover;
    shadow.getElementById('popNext').onclick = () => void invokeSidecar({ action: 'nextWallpaper' });
    shadow.getElementById('popRand').onclick = () => void invokeSidecar({ action: 'randomWallpaper' });
    shadow.getElementById('popPause').onclick = () => void pushConfigPatch({ videoPaused: !config.videoPaused });
    shadow.getElementById('popMute').onclick = () => void pushConfigPatch({ muted: !config.muted });
    shadow.getElementById('popEnable').onclick = () => void pushConfigPatch({ enabled: !config.enabled });
    shadow.getElementById('popLg').onclick = () => void pushConfigPatch({ liquidGlass: !config.liquidGlass });
    shadow.getElementById('popOpenMon').onclick = () => openMonitorOverlay();
    shadow.getElementById('popOpenFull').onclick = openVideoThemeSettings;

    const bindRange = (id, key, valId, fmt) => {
      const el = shadow.getElementById(id);
      if (!el) return;
      el.oninput = () => {
        const v = Number(el.value);
        const span = shadow.getElementById(valId);
        if (span) span.textContent = fmt(v);
        config = { ...config, [key]: v };
        syncBackgroundMedia();
      };
      el.onchange = () => void pushConfigPatch({ [key]: Number(el.value) });
    };
    bindRange('popBlur', 'blurPx', 'popBlurVal', v => Math.round(v) + ' px');
    bindRange('popDim', 'dimOpacity', 'popDimVal', v => Math.round(v * 100) + '%');
    requestAnimationFrame(positionPopover);
  };

  const togglePopover = () => {
    if (popoverHost) { closePopover(); return; }
    popoverHost = document.createElement('div');
    popoverHost.id = POPOVER_HOST_ID;
    popoverHost.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    popoverHost.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(popoverHost);
    renderPopover();
    document.addEventListener('pointerdown', onPopoverOutside, true);
    document.addEventListener('keydown', onPopoverKeyDown, true);
  };

  // ---------------- Bottom-Left Status Dock (Context / Speed / Quota + Quick Studio) ----------------
  const findSidebarDockAnchor = () => {
    const settingsBtn = document.querySelector('button[data-testid="settings-button"]');
    const footerWrap = settingsBtn?.parentElement;
    const sidebarCol = footerWrap?.parentElement;
    if (!sidebarCol || !footerWrap) return null;
    const prev = footerWrap.previousElementSibling;
    const anchor = prev && prev !== dockHost && prev.childElementCount === 0 && String(prev.className || '').includes('h-px')
      ? prev
      : footerWrap;
    return { parent: sidebarCol, anchor };
  };

  const syncSidebarDock = (force = false) => {
    if (disposed || config.dockEnabled === false) {
      dockHost?.remove();
      dockHost = null;
      lastDockSig = '';
      return;
    }
    if (dockDragging && !force) return;
    const spot = findSidebarDockAnchor();
    if (!spot) return;

    if (!dockHost || !dockHost.isConnected || dockHost.parentElement !== spot.parent || dockHost.nextElementSibling !== spot.anchor) {
      dockHost?.remove();
      dockHost = document.createElement('div');
      dockHost.id = DOCK_HOST_ID;
      dockHost.style.cssText = 'flex-shrink:0;width:100%;padding:4px 6px 6px;box-sizing:border-box;min-width:0;';
      dockHost.attachShadow({ mode: 'open' });
      spot.parent.insertBefore(dockHost, spot.anchor);
      lastDockSig = '';
    }

    const dark = isHostDark();
    const collapsed = Boolean(config.dockCollapsed);
    const ctx = telemetry?.context || {};
    const pct = Math.min(100, Math.round(ctx.contextPct || 0));
    const usedTok = ctx.usedContext || 0;
    const maxTok = ctx.maxContext || 200000;
    const compacted = Boolean(ctx.compacted);
    const speed = typeof ctx.speedTokPerSec === 'number' && Number.isFinite(ctx.speedTokPerSec) && ctx.speedTokPerSec > 0
      ? ctx.speedTokPerSec : null;
    const autoOn = Boolean(config.autoCompactEnabled);
    const thresh = Math.round(Number(config.autoCompactThreshold ?? 80));
    const quotas = Array.isArray(telemetry?.quotas) ? telemetry.quotas : [];
    const quotaGroups = collectQuotaWindows(quotas);

    let activePoolIdx = 0;
    if (quotaGroups.length > 1) {
      if (config.dockPoolPref === 0 || config.dockPoolPref === 1) {
        activePoolIdx = config.dockPoolPref;
      } else if (/claude|gpt|openai/i.test(ctx.modelName || '')) {
        const idx = quotaGroups.findIndex(g => /claude|gpt|3p/i.test(g.name));
        if (idx !== -1) activePoolIdx = idx;
      }
    }
    const activeGroup = quotaGroups[activePoolIdx] || null;
    const firstWin = activeGroup?.windows?.[0] || quotaGroups[0]?.windows?.[0] || null;
    const soonestReset = pickPrimaryReset(quotas);
    const resetShort = soonestReset ? fmtResetTime(soonestReset.resetTime, true) : '';
    const winSig = activeGroup ? activeGroup.windows.map(w => w.label + ':' + w.pct + ':' + fmtResetTime(w.resetTime, false)).join('|') : 'none';
    const sig = [dark, collapsed ? 1 : 0, pct, usedTok, maxTok, compacted ? 1 : 0, speed ?? 'n', autoOn ? 1 : 0, thresh, oneShotCompactPending ? 1 : 0, activePoolIdx, quotaGroups.length, winSig, resetShort, Boolean(config.enabled && config.liquidGlass)].join(':');
    if (!force && sig === lastDockSig) return;
    lastDockSig = sig;

    const warnAmber = dark ? '#f5b971' : '#b45309';
    const warnRed = dark ? '#f87171' : '#dc2626';
    const silverMain = dark ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.78)';
    const ringColor = pct >= 90 ? warnRed : pct >= 70 ? warnAmber : silverMain;
    const dashTotal = 40.84;
    const dashOffset = dashTotal * (1 - pct / 100);
    const textMain = dark ? 'rgba(248,250,252,0.94)' : '#0f172a';
    const textSub = dark ? 'rgba(226,232,240,0.72)' : 'rgba(15,23,42,0.70)';
    const textMuted = dark ? 'rgba(203,213,225,0.52)' : 'rgba(15,23,42,0.46)';
    const trackBg = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)';
    const divCol = dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)';
    const cardBg = dark
      ? 'radial-gradient(200px circle at var(--mx,-200px) var(--my,-200px), rgba(255,255,255,calc(0.11 * var(--hv,0))), transparent 65%), linear-gradient(152deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.025) 48%, rgba(255,255,255,0.05) 100%)'
      : 'radial-gradient(200px circle at var(--mx,-200px) var(--my,-200px), rgba(255,255,255,calc(0.42 * var(--hv,0))), transparent 65%), linear-gradient(152deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.34) 55%, rgba(255,255,255,0.46) 100%)';
    const shadowCol = dark
      ? 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(255,255,255,0.06)'
      : 'inset 0 1px 0 rgba(255,255,255,0.92), inset 0 -1px 0 rgba(15,23,42,0.05)';
    const rimGrad = dark
      ? 'radial-gradient(160px circle at var(--mx,-160px) var(--my,-160px), rgba(255,255,255,calc(0.72 * var(--hv,0))), transparent 72%), linear-gradient(135deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.16) 22%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.05) 70%, rgba(255,255,255,0.26) 100%)'
      : 'radial-gradient(160px circle at var(--mx,-160px) var(--my,-160px), rgba(255,255,255,calc(0.92 * var(--hv,0))), transparent 72%), linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(15,23,42,0.08) 28%, rgba(15,23,42,0.06) 62%, rgba(255,255,255,0.72) 100%)';
    const pctColor = pct >= 90 ? warnRed : pct >= 70 ? warnAmber : textMain;
    const silverBar = dark
      ? 'linear-gradient(90deg, rgba(255,255,255,0.42), rgba(255,255,255,0.90))'
      : 'linear-gradient(90deg, rgba(15,23,42,0.36), rgba(15,23,42,0.74))';
    const ctxFillCol = pct > thresh ? (pct >= 90 ? warnRed : warnAmber) : silverBar;

    const baseStyle = [
      '<style>',
      '* { box-sizing: border-box; }',
      '.dock { position: relative; width: 100%; min-width: 0; overflow: hidden; border-radius: ' + (collapsed ? '999px' : '14px') + '; padding: ' + (collapsed ? '3.5px 7px' : '8px 10px 7px') + '; font-family: system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif; font-size: 11px; color: ' + textMain + '; background: ' + cardBg + '; border: none; box-shadow: ' + shadowCol + '; user-select: none; }',
      '.dock::before { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; padding: 1.1px; background: ' + rimGrad + '; -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); mask-composite: exclude; }',
      '.dock > * { position: relative; z-index: 1; }',
      '.hd { display: flex; align-items: center; justify-content: space-between; gap: 6px; }',
      '.hd-left { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-weight: 600; font-size: 11px; }',
      '.hd-right { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }',
      '.studio-trigger { display: inline-flex; align-items: center; gap: 3px; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)') + '; background: ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)') + '; border-radius: 999px; padding: 1.5px 5px 1.5px 4px; cursor: pointer; color: ' + textMain + '; transition: border-color .14s ease, background-color .14s ease; }',
      '.studio-trigger:hover { border-color: ' + (dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.26)') + '; background: ' + (dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)') + '; }',
      '.spark { display: inline-flex; align-items: center; justify-content: center; font-size: 10px; color: ' + (dark ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.82)') + '; font-weight: 700; }',
      '.pct-val { font-weight: 700; font-variant-numeric: tabular-nums; color: ' + pctColor + '; }',
      '.tok-muted { font-size: 10px; font-weight: 500; color: ' + textMuted + '; font-variant-numeric: tabular-nums; }',
      '.fold-btn { border: 0; background: transparent; color: ' + textMuted + '; width: 18px; height: 18px; border-radius: 6px; padding: 0; display: grid; place-items: center; cursor: pointer; font-size: 11px; flex-shrink: 0; transition: background-color .14s ease, color .14s ease; }',
      '.fold-btn:hover { background: ' + (dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.07)') + '; color: ' + textMain + '; }',
      '.meter-wrap { position: relative; padding: 6px 0 4px; }',
      '.track { position: relative; height: 3.5px; border-radius: 999px; background: ' + trackBg + '; overflow: hidden; }',
      '.fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; transition: width .18s ease; }',
      '.marker { position: absolute; top: 3px; bottom: 0; width: 1px; border-radius: 1px; background: transparent; pointer-events: none; transform: translateX(-50%); }',
      '.marker::after { content: ""; position: absolute; left: 50%; top: 50%; width: 9px; height: 9px; border-radius: 50%; transform: translate(-50%,-50%); background: ' + (dark ? 'rgba(255,255,255,0.92)' : '#ffffff') + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.28)') + '; box-shadow: 0 1px 3px rgba(0,0,0,0.28); }',
      '.rng { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; }',
      '.acts { display: flex; align-items: center; gap: 5px; margin-top: 5px; }',
      '.btn-cmp { flex: 1; min-width: 0; height: 23px; padding: 0 9px; border-radius: 999px; font-size: 10.5px; font-weight: 600; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border: 1px solid ' + (oneShotCompactPending ? (dark ? 'rgba(245,185,113,0.48)' : 'rgba(180,83,9,0.34)') : (dark ? 'rgba(255,255,255,0.20)' : 'rgba(15,23,42,0.14)')) + '; background: ' + (oneShotCompactPending ? (dark ? 'rgba(245,185,113,0.16)' : 'rgba(245,158,11,0.14)') : (dark ? 'linear-gradient(155deg, rgba(255,255,255,0.16), rgba(255,255,255,0.06))' : 'linear-gradient(155deg, rgba(255,255,255,0.82), rgba(241,245,249,0.58))')) + '; box-shadow: inset 0 1px 0 rgba(255,255,255,' + (dark ? '0.30' : '0.92') + '); color: ' + (oneShotCompactPending ? warnAmber : textMain) + '; transition: filter .14s ease, transform .12s ease; }',
      '.btn-cmp:hover { filter: brightness(1.10); }',
      '.btn-cmp:active { transform: scale(0.98); }',
      '.btn-auto { flex-shrink: 0; height: 23px; padding: 0 9px; border-radius: 999px; font-size: 10px; font-weight: 600; cursor: pointer; font-variant-numeric: tabular-nums; border: 1px solid ' + (autoOn ? (dark ? 'rgba(255,255,255,0.36)' : 'rgba(15,23,42,0.24)') : (dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)')) + '; background: ' + (autoOn ? (dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)') : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.40)')) + '; box-shadow: ' + (autoOn ? 'inset 0 1px 0 rgba(255,255,255,' + (dark ? '0.32' : '0.80') + ')' : 'none') + '; color: ' + (autoOn ? textMain : textMuted) + '; transition: background-color .14s ease, transform .12s ease; }',
      '.btn-auto:hover { background: ' + (dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.08)') + '; color: ' + textMain + '; }',
      '.btn-auto:active { transform: scale(0.98); }',
      '.spd-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin-top: 6px; padding: 1px 2px; }',
      '.spd-lbl { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 500; color: ' + textMuted + '; }',
      '.spd-val { font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; color: ' + textMain + '; }',
      '.spd-unit { font-size: 9.5px; font-weight: 500; color: ' + textMuted + '; margin-left: 2px; }',
      '.div { height: 1px; background: ' + divCol + '; margin: 6px 0 5px; }',
      '.q-tabs { display: inline-flex; padding: 1.5px; border-radius: 999px; background: ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)') + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)') + '; }',
      '.q-tab { border: 0; background: transparent; color: ' + textMuted + '; padding: 1px 6px; border-radius: 999px; font-size: 9.5px; font-weight: 600; cursor: pointer; transition: background-color .14s ease, color .14s ease; }',
      '.q-tab.on { background: ' + (dark ? 'rgba(255,255,255,0.20)' : '#ffffff') + '; color: ' + (dark ? '#f8fafc' : '#0f172a') + '; box-shadow: ' + (dark ? 'inset 0 1px 0 rgba(255,255,255,0.24)' : '0 1px 3px rgba(15,23,42,0.10)') + '; }',
      '.q-row { margin-top: 4px; }',
      '.q-top { display: flex; align-items: baseline; justify-content: space-between; gap: 4px; font-size: 10px; margin-bottom: 2px; }',
      '.q-lbl { color: ' + textMuted + '; white-space: nowrap; }',
      '.q-pct { font-weight: 600; color: ' + textMain + '; font-variant-numeric: tabular-nums; margin-left: 3px; }',
      '.q-rst { font-size: 9.5px; font-weight: 500; font-variant-numeric: tabular-nums; color: ' + textSub + '; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.q-bar { height: 2.5px; border-radius: 999px; background: ' + trackBg + '; overflow: hidden; }',
      '.q-bar > i { display: block; height: 100%; border-radius: 999px; transition: width .2s ease; }',
      /* Collapsed single-line silver glass pill */
      '.pill-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: 10.5px; white-space: nowrap; }',
      '.pill-main { flex: 1; min-width: 0; display: inline-flex; align-items: center; gap: 4px; border: 0; background: transparent; color: ' + textMain + '; cursor: pointer; padding: 1px 2px; font-size: 10.5px; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }',
      '.pill-spd { font-weight: 600; color: ' + textSub + '; }',
      '.pill-rst { color: ' + textSub + '; font-weight: 500; }',
      '.sep { opacity: 0.30; }',
      '</style>',
    ].join('\n');

    const boltSvg = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:0.78;"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>';
    const ringSvg = '<svg width="12" height="12" viewBox="0 0 18 18" style="transform:rotate(-90deg);flex-shrink:0;"><circle cx="9" cy="9" r="6.5" fill="none" stroke="' + (dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)') + '" stroke-width="2.2"/><circle cx="9" cy="9" r="6.5" fill="none" stroke="' + ringColor + '" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="' + dashTotal + '" stroke-dashoffset="' + dashOffset.toFixed(2) + '"/></svg>';
    const shadow = dockHost.shadowRoot;
    const bindDockGlint = () => {
      const dockEl = shadow.querySelector('.dock');
      if (!dockEl) return;
      dockEl.onpointermove = e => {
        const rect = dockEl.getBoundingClientRect();
        dockEl.style.setProperty('--mx', (e.clientX - rect.left).toFixed(1) + 'px');
        dockEl.style.setProperty('--my', (e.clientY - rect.top).toFixed(1) + 'px');
        dockEl.style.setProperty('--hv', '1');
      };
      dockEl.onpointerleave = () => {
        dockEl.style.setProperty('--hv', '0');
      };
    };

    if (collapsed) {
      const qTxt = firstWin ? firstWin.pct + '%' : '';
      shadow.innerHTML = baseStyle + [
        '<div class="dock">',
        '  <div class="pill-row">',
        '    <button type="button" class="studio-trigger" id="dkStudio" title="点击打开 Lucid Studio 快捷控制台"><span class="spark">' + gaugeLogoSvg(12) + '</span>' + ringSvg + '</button>',
        '    <button type="button" class="pill-main" id="dkExpand" title="点击展开完整上下文/速率/配额卡片">',
        '      <span><b>' + pct + '%</b> <span class="tok-muted">' + fmtTok(usedTok) + '</span></span>',
        speed !== null ? '<span class="sep">·</span><span class="pill-spd">' + speed + ' t/s</span>' : '',
        qTxt ? '<span class="sep">·</span><span>' + qTxt + '</span>' : '',
        resetShort ? '<span class="sep">·</span><span class="pill-rst">' + escHtml(resetShort) + '</span>' : '',
        '    </button>',
        '    <button type="button" class="fold-btn" id="dkFold" title="展开面板">▴</button>',
        '  </div>',
        '</div>',
      ].join('\n');
      bindDockGlint();
      shadow.getElementById('dkStudio').onclick = ev => { ev.stopPropagation(); togglePopover(); };
      const expand = () => void pushConfigPatch({ dockCollapsed: false });
      shadow.getElementById('dkExpand').onclick = expand;
      shadow.getElementById('dkFold').onclick = expand;
      return;
    }

    const qRowsHtml = activeGroup
      ? activeGroup.windows.map(w => {
          const rstTxt = fmtResetTime(w.resetTime, false);
          const isFull = !rstTxt && w.pct >= 100;
          const barCol = w.pct <= 20 ? warnRed : w.pct <= 35 ? warnAmber : silverBar;
          return '<div class="q-row"><div class="q-top"><span class="q-lbl">' + escHtml(w.label) + '<b class="q-pct">' + w.pct + '%</b></span><span class="q-rst">' + escHtml(rstTxt || (isFull ? '满额' : '—')) + '</span></div><div class="q-bar"><i style="width:' + w.pct + '%;background:' + barCol + ';"></i></div></div>';
        }).join('')
      : '<div style="margin-top:4px;font-size:10px;color:' + textMuted + ';">正在读取配额与重置时间...</div>';

    const poolTabsHtml = quotaGroups.length > 1
      ? '<div class="q-tabs">' + quotaGroups.slice(0, 2).map((g, i) => '<button type="button" class="q-tab' + (i === activePoolIdx ? ' on' : '') + '" data-pidx="' + i + '">' + escHtml(shortPoolName(g.name)) + '</button>').join('') + '</div>'
      : '';

    shadow.innerHTML = baseStyle + [
      '<div class="dock">',
      '  <div class="hd">',
      '    <div class="hd-left" title="当前会话上下文：' + fmtTok(usedTok) + ' / ' + fmtTok(maxTok) + '">',
      '      <button type="button" class="studio-trigger" id="dkStudio" title="点击打开 Lucid Studio 快捷控制台"><span class="spark">' + gaugeLogoSvg(12) + '</span>' + ringSvg + '</button>',
      '      <span>上下文</span>',
      '      <span class="pct-val">' + pct + '%' + (compacted ? ' 已压' : '') + '</span>',
      '    </div>',
      '    <div class="hd-right">',
      '      <span class="tok-muted">' + fmtTok(usedTok) + '</span>',
      '      <button type="button" class="fold-btn" id="dkFold" title="收起为紧凑单行胶囊">▾</button>',
      '    </div>',
      '  </div>',
      '  <div class="meter-wrap" title="拖动圆点调整自动压缩阈值（40%–95%）">',
      '    <div class="track"><div class="fill" id="dkCtxFill" style="width:' + pct + '%;background:' + ctxFillCol + ';"></div></div>',
      '    <div class="marker" id="dkMarker" style="left:' + thresh + '%;"></div>',
      '    <input type="range" class="rng" id="dkRng" min="0" max="100" step="1" value="' + thresh + '" />',
      '  </div>',
      '  <div class="acts">',
      '    <button type="button" class="btn-cmp" id="dkCompactBtn">' + (oneShotCompactPending ? '已预约' : '立即压缩') + '</button>',
      '    <button type="button" class="btn-auto" id="dkAutoBtn">' + (autoOn ? '自动 ' + thresh + '%' : '自动: 关') + '</button>',
      '  </div>',
      '  <div class="spd-row">',
      '    <span class="spd-lbl">' + boltSvg + '输出速率</span>',
      '    <span class="spd-val">' + (speed !== null ? speed : '—') + '<span class="spd-unit">tok/s</span></span>',
      '  </div>',
      '  <div class="div"></div>',
      '  <div class="hd">',
      '    <div class="hd-left" style="font-size:10px;color:' + textMuted + ';font-weight:500;"><span>↺ 配额重置</span></div>',
      '    ' + poolTabsHtml,
      '  </div>',
      '  ' + qRowsHtml,
      '</div>',
    ].join('\n');

    bindDockGlint();
    shadow.getElementById('dkStudio').onclick = ev => { ev.stopPropagation(); togglePopover(); };
    shadow.getElementById('dkFold').onclick = () => void pushConfigPatch({ dockCollapsed: true });
    shadow.getElementById('dkCompactBtn').onclick = () => void triggerCompactContext({ auto: false });
    shadow.getElementById('dkAutoBtn').onclick = () => void pushConfigPatch({ autoCompactEnabled: !autoOn });

    for (const tabBtn of shadow.querySelectorAll('.q-tab[data-pidx]')) {
      tabBtn.onclick = () => void pushConfigPatch({ dockPoolPref: Number(tabBtn.dataset.pidx) || 0 });
    }

    const rng = shadow.getElementById('dkRng');
    const marker = shadow.getElementById('dkMarker');
    const fill = shadow.getElementById('dkCtxFill');
    const autoBtn = shadow.getElementById('dkAutoBtn');
    if (rng) {
      rng.onpointerdown = () => { dockDragging = true; };
      rng.onpointerup = () => { dockDragging = false; };
      rng.onpointercancel = () => { dockDragging = false; };
      rng.oninput = () => {
        const v = Math.max(40, Math.min(95, Math.round(Number(rng.value))));
        rng.value = String(v);
        if (marker) marker.style.left = v + '%';
        if (fill) fill.style.background = pct > v ? (pct >= 90 ? warnRed : warnAmber) : silverBar;
        if (autoBtn && config.autoCompactEnabled) autoBtn.textContent = '自动 ' + v + '%';
        config = { ...config, autoCompactThreshold: v };
      };
      rng.onchange = () => {
        dockDragging = false;
        const v = Math.max(40, Math.min(95, Math.round(Number(rng.value))));
        rng.value = String(v);
        void pushConfigPatch({ autoCompactThreshold: v, ...(config.autoCompactEnabled ? {} : { autoCompactEnabled: true }) });
        showToast('已设置上下文 > ' + v + '% 时自动压缩');
      };
    }
  };

  // ---------------- Native Settings「Lucid Studio」Tab Injection ----------------
  const setPreviewing = active => {
    previewingCount = Math.max(0, previewingCount + (active ? 1 : -1));
    if (previewingCount > 0) document.documentElement.setAttribute('data-agy-vt-previewing', 'on');
    else document.documentElement.removeAttribute('data-agy-vt-previewing');
  };

  const findNativeSettingsDialog = () => {
    const sb = document.querySelector('[data-testid="settings-sidebar"]');
    if (sb) {
      return sb.closest('[role="dialog"]') || sb.closest('[data-modal-shell]') || sb.parentElement?.parentElement || sb.parentElement;
    }
    for (const dlg of document.querySelectorAll('[role="dialog"]')) {
      const btns = [...dlg.querySelectorAll('button')];
      const hasGeneral = btns.some(b => /^(General|通用|常规)$/.test((b.textContent || '').trim()));
      const hasBrowser = btns.some(b => /^(Browser|浏览器|Appearance|外观)$/.test((b.textContent || '').trim()));
      if (hasGeneral && hasBrowser) return dlg;
    }
    return null;
  };

  const markDialogForPreview = dlg => {
    if (!dlg) return;
    if (dlg.getAttribute('data-agy-vt-settings-dialog') !== '1') {
      dlg.setAttribute('data-agy-vt-settings-dialog', '1');
    }
    const backdrop = document.querySelector('[data-testid="modal-backdrop"]')
      || (dlg.parentElement && /fixed|inset-0/.test(String(dlg.parentElement.className || '')) ? dlg.parentElement : null);
    if (backdrop && backdrop.getAttribute('data-agy-vt-settings-backdrop') !== '1') {
      backdrop.setAttribute('data-agy-vt-settings-backdrop', '1');
    }
  };

  const getSettingsLayoutParts = dlg => {
    const sidebarRoot = dlg.querySelector('[data-testid="settings-sidebar"]');
    const searchRoot = sidebarRoot || dlg;
    const anchorBtn = searchRoot.querySelector('button[data-testid="settings-nav-item-Browser"]')
      || searchRoot.querySelector('button[data-testid="settings-nav-item-Appearance"]')
      || searchRoot.querySelector('button[data-testid="settings-nav-item-General"]')
      || [...searchRoot.querySelectorAll('button')].find(b => /^(Browser|浏览器|Appearance|外观|General|通用|常规)$/.test((b.textContent || '').trim()));
    if (!anchorBtn) return null;
    const p = anchorBtn.parentElement;
    const isRowWrap = Boolean(p && p !== sidebarRoot && p.querySelectorAll('button').length === 1 && p.parentElement && p.parentElement.children.length >= 2);
    const anchorRow = isRowWrap ? p : anchorBtn;
    const navWrap = anchorRow.parentElement;
    if (!navWrap) return null;
    const rowClass = isRowWrap ? p.className : '';
    let sidebarEl = sidebarRoot || navWrap;
    while (sidebarEl && sidebarEl.parentElement && sidebarEl.parentElement !== dlg) {
      const siblings = [...sidebarEl.parentElement.children];
      if (siblings.length >= 2) break;
      sidebarEl = sidebarEl.parentElement;
    }
    const rowContainer = sidebarEl?.parentElement;
    if (!rowContainer) return null;
    const scroller = dlg.querySelector('[data-testid="settings-main-scroller"]');
    const contentEl = scroller
      ? (scroller.parentElement || scroller)
      : ([...rowContainer.children].filter(ch => ch !== sidebarEl && ch.tagName !== 'STYLE').pop() || null);
    if (!contentEl) return null;
    return { sidebarRoot: sidebarRoot || navWrap, navWrap, anchorRow, rowClass, browserBtn: anchorBtn, sidebarEl, contentEl };
  };

  const deactivateOurSettingsTab = dlg => {
    settingsTabActive = false;
    const host = document.getElementById(SETTINGS_PANE_ID);
    if (host) host.remove();
    const parts = dlg ? getSettingsLayoutParts(dlg) : null;
    if (parts?.contentEl) {
      for (const ch of parts.contentEl.children) {
        if (ch.dataset.agyVtHidden === '1') {
          ch.style.display = ch.dataset.agyVtPrevDisplay || '';
          delete ch.dataset.agyVtHidden;
          delete ch.dataset.agyVtPrevDisplay;
        }
      }
    }
    const ourBtn = dlg?.querySelector?.('button[' + SETTINGS_BTN_ATTR + '="1"]');
    if (ourBtn) ourBtn.style.background = '';
    previewingCount = 0;
    document.documentElement.removeAttribute('data-agy-vt-previewing');
  };

  const ensureSettingsNavButton = dlg => {
    markDialogForPreview(dlg);
    const parts = getSettingsLayoutParts(dlg);
    if (!parts) return;
    let ourBtn = parts.sidebarRoot.querySelector('button[' + SETTINGS_BTN_ATTR + '="1"]');
    if (!ourBtn) {
      ourBtn = document.createElement('button');
      ourBtn.type = 'button';
      ourBtn.setAttribute(SETTINGS_BTN_ATTR, '1');
      ourBtn.className = String(parts.browserBtn.className || '').replace(/\bbg-sidebar-secondary\b/g, 'hover:bg-sidebar-muted');
      ourBtn.innerHTML = '<span class="transition-colors select-none truncate flex-1 text-secondary-foreground group-hover/nav-item:text-foreground">Lucid Studio</span>';
      ourBtn.onclick = ev => {
        ev.stopPropagation();
        activateOurSettingsTab(dlg);
      };
      if (parts.rowClass) {
        const row = document.createElement('div');
        row.className = parts.rowClass;
        row.setAttribute('data-agy-vt-settings-row', '1');
        row.appendChild(ourBtn);
        parts.anchorRow.after(row);
      } else {
        parts.anchorRow.after(ourBtn);
      }
    }
    for (const b of parts.sidebarRoot.querySelectorAll('button:not([' + SETTINGS_BTN_ATTR + '])')) {
      if (b.dataset.agyVtBound === '1') continue;
      b.dataset.agyVtBound = '1';
      b.addEventListener('click', () => {
        if (settingsTabActive) deactivateOurSettingsTab(dlg);
      });
    }
  };

  const uploadFilesToMediaServer = async files => {
    if (!mediaBaseUrl || !mediaToken) {
      showToast('媒体服务未就绪，请稍后重试', true);
      return;
    }
    let okCount = 0;
    for (const file of files) {
      try {
        const res = await fetch(mediaBaseUrl + '/upload?name=' + encodeURIComponent(file.name) + '&token=' + encodeURIComponent(mediaToken), {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        const data = await res.json();
        if (data?.ok && data.item?.filePath) {
          okCount++;
          library = Array.isArray(data.library) ? data.library : library;
          await pushConfigPatch({ mediaPath: data.item.filePath, enabled: true });
        } else {
          showToast(data?.error || ('导入失败：' + file.name), true);
        }
      } catch (err) {
        showToast('导入异常：' + (err?.message || file.name), true);
      }
    }
    if (okCount > 0) showToast('已导入并应用 ' + okCount + ' 个壁纸');
  };

  const renderSettingsPane = () => {
    const host = document.getElementById(SETTINGS_PANE_ID);
    if (!host?.shadowRoot) return;
    const dark = isHostDark();
    const fg = dark ? '#f1f5f9' : '#0f172a';
    const sub = dark ? '#94a3b8' : '#64748b';
    const bd = dark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.10)';
    const cardBg = dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.03)';
    const pillBg = dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.05)';
    const shadow = host.shadowRoot;

    const thumbHtml = library.length
      ? library.map((item, idx) => {
          const active = item.active || (mediaInfo.filePath && item.filePath.toLowerCase() === mediaInfo.filePath.toLowerCase());
          const mediaTag = item.mediaType === 'video'
            ? '<video src="' + escHtml(item.mediaUrl) + '" muted loop playsinline preload="metadata"></video>'
            : '<img src="' + escHtml(item.mediaUrl) + '" alt="' + escHtml(item.fileName) + '" loading="lazy" />';
          return '<div class="thumb' + (active ? ' active' : '') + '" data-idx="' + idx + '">' +
            '<div class="thumb-media">' + mediaTag +
            '<span class="badge">' + (item.mediaType === 'video' ? '视频' : '图片') + '</span>' +
            (active ? '<span class="badge on">使用中</span>' : '') +
            '<button type="button" class="del" data-del="' + escHtml(item.fileName) + '" title="从壁纸库删除">✕</button>' +
            '</div>' +
            '<div class="thumb-name" title="' + escHtml(item.fileName) + '">' + escHtml(item.fileName) + ' · ' + fmtBytes(item.sizeBytes) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="empty">壁纸库暂无文件，可拖入或点击上方导入视频 / 图片</div>';

    const sliderHtml = (id, label, min, max, step, val, fmt) => (
      '<div class="sl-item"><div class="sl-hd"><span>' + label + '</span><b id="v_' + id + '">' + fmt(val) + '</b></div><input type="range" id="r_' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" /></div>'
    );
    const toggleHtml = (id, title, hint, checked) => (
      '<label class="tg-row"><div><div class="tg-t">' + title + '</div><div class="tg-h">' + hint + '</div></div><input type="checkbox" id="' + id + '" ' + (checked ? 'checked' : '') + ' /></label>'
    );

    shadow.innerHTML = [
      '<style>',
      '* { box-sizing: border-box; }',
      '.wrap { padding: 4px 8px 24px; color: ' + fg + '; font-family: system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif; font-size: 13px; }',
      'h2 { margin: 0 0 4px; font-size: 20px; font-weight: 700; }',
      '.sub { color: ' + sub + '; font-size: 12.5px; margin-bottom: 14px; }',
      '.sec { margin-top: 14px; padding: 14px; border-radius: 14px; border: 1px solid ' + bd + '; background: ' + cardBg + '; }',
      '.sec-t { font-size: 13px; font-weight: 700; margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between; }',
      '.tg-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 7px 0; cursor: pointer; }',
      '.tg-row + .tg-row { border-top: 1px solid ' + bd + '; }',
      '.tg-t { font-weight: 600; font-size: 12.5px; }',
      '.tg-h { font-size: 11.5px; color: ' + sub + '; margin-top: 2px; }',
      'input[type=checkbox] { width: 17px; height: 17px; accent-color: #3b82f6; cursor: pointer; flex-shrink: 0; }',
      '.drop { border: 1.5px dashed ' + (dark ? 'rgba(96,165,250,0.45)' : 'rgba(37,99,235,0.35)') + '; border-radius: 12px; padding: 14px; text-align: center; cursor: pointer; background: ' + pillBg + '; transition: border-color .15s; }',
      '.drop:hover, .drop.over { border-color: #3b82f6; }',
      '.gal { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 10px; margin-top: 12px; }',
      '.thumb { border-radius: 10px; overflow: hidden; border: 1.5px solid ' + bd + '; background: ' + pillBg + '; cursor: pointer; position: relative; }',
      '.thumb.active { border-color: #3b82f6; box-shadow: 0 0 0 1px #3b82f6; }',
      '.thumb-media { position: relative; aspect-ratio: 16/9; background: #0f172a; overflow: hidden; }',
      '.thumb-media img, .thumb-media video { width: 100%; height: 100%; object-fit: cover; display: block; }',
      '.badge { position: absolute; left: 6px; top: 6px; font-size: 10px; padding: 2px 6px; border-radius: 999px; background: rgba(15,23,42,0.72); color: #e2e8f0; }',
      '.badge.on { left: auto; right: 28px; background: rgba(37,99,235,0.88); color: #fff; }',
      '.del { position: absolute; right: 5px; top: 5px; border: 0; width: 20px; height: 20px; border-radius: 999px; background: rgba(15,23,42,0.76); color: #fff; font-size: 11px; cursor: pointer; display: grid; place-items: center; }',
      '.del:hover { background: #ef4444; }',
      '.thumb-name { padding: 6px 8px; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.btn-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }',
      '.btn { border: 1px solid ' + bd + '; background: ' + pillBg + '; color: ' + fg + '; border-radius: 8px; padding: 6px 11px; font-size: 12px; cursor: pointer; }',
      '.btn:hover { filter: brightness(1.1); }',
      '.btn.pri { background: rgba(37,99,235,0.22); border-color: rgba(59,130,246,0.55); color: ' + (dark ? '#93c5fd' : '#1d4ed8') + '; font-weight: 600; }',
      '.path-row { display: flex; gap: 8px; margin-top: 10px; }',
      '.inp { flex: 1; min-width: 0; border: 1px solid ' + bd + '; background: ' + pillBg + '; color: ' + fg + '; border-radius: 8px; padding: 6px 10px; font-size: 12px; }',
      '.sl-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }',
      '.sl-hd { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px; }',
      '.sl-hd b { font-variant-numeric: tabular-nums; color: #38bdf8; }',
      'input[type=range] { width: 100%; accent-color: #3b82f6; cursor: pointer; }',
      'select { border: 1px solid ' + bd + '; background: ' + (dark ? '#1e293b' : '#fff') + '; color: ' + fg + '; border-radius: 8px; padding: 5px 8px; font-size: 12px; }',
      '.empty { grid-column: 1 / -1; text-align: center; padding: 18px; color: ' + sub + '; font-size: 12px; }',
      '</style>',
      '<div class="wrap">',
      '  <h2>Lucid Studio · 动态背景与液态玻璃</h2>',
      '  <div class="sub">极简全画布动态视频 / 图片壁纸，拖动任意滑块可透过半透明遮罩实时预览变化。</div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>总开关与状态栏</span><button type="button" class="btn" id="vtResetAll">恢复默认视觉参数</button></div>',
      toggleHtml('t_enabled', '启用动态背景', '关闭后立即恢复 Antigravity 原生界面，不卸载插件。', config.enabled),
      toggleHtml('t_dock', '显示左下角上下文/速率/配额状态卡', '融合控制按钮、阈值压缩与 5h/周额度重置倒计时。', config.dockEnabled !== false),
      toggleHtml('t_monitor', '显示左侧「监控台」入口', '全屏查看 Token/美元、近 14 天趋势、20 周热力图、调用明细、工具耗时与全部会话。', config.monitorEnabled !== false),
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>我的壁纸库（本地媒体目录）</span><span style="font-size:11.5px;color:' + sub + ';">' + escHtml(mediaInfo.fileName || '未选') + '</span></div>',
      '    <div class="drop" id="vtDrop">点击或拖拽导入视频（.mp4/.webm/.mov/.m4v）或图片（.png/.jpg/.webp/.gif/.avif）<input type="file" id="vtFile" multiple accept=".mp4,.webm,.mov,.m4v,.png,.jpg,.jpeg,.webp,.gif,.avif" style="display:none;" /></div>',
      '    <div class="gal" id="vtGal">' + thumbHtml + '</div>',
      '    <div class="btn-row">',
      '      <button type="button" class="btn pri" id="vtNext">切换下一张</button>',
      '      <button type="button" class="btn" id="vtRand">随机换一张</button>',
      ffmpegAvailable ? '<button type="button" class="btn" id="vtTranscode">转为轻量 1080p 30FPS</button>' : '',
      '    </div>',
      '    <div class="path-row"><input type="text" class="inp" id="vtPathInp" placeholder="高级：直接输入本机视频/图片绝对路径..." value="' + escHtml(config.mediaPath || '') + '" /><button type="button" class="btn" id="vtApplyPath">应用路径</button></div>',
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>液态玻璃光学质感（Liquid Glass）</span></div>',
      toggleHtml('t_lg', '启用 SVG 边缘折射与高光棱边', '静态左侧栏与底部输入框支持 Chromium 原生 feDisplacementMap 边缘折射。', config.liquidGlass !== false),
      '    <div class="sl-grid" style="margin-top:8px;">',
      sliderHtml('refractionStrength', '边缘折射强度', 0, 40, 1, config.refractionStrength ?? 16, v => Math.round(v)),
      sliderHtml('specularIntensity', '高光棱边强度', 0, 1, 0.02, config.specularIntensity ?? 0.65, v => Math.round(v * 100) + '%'),
      '    </div>',
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>界面透明、毛玻璃与圆角</span></div>',
      '    <div class="sl-grid">',
      sliderHtml('dimOpacity', '画布压暗遮罩', 0, 0.85, 0.01, config.dimOpacity ?? 0.18, v => Math.round(v * 100) + '%'),
      sliderHtml('sidebarOpacity', '左侧栏不透明度', 0.04, 0.92, 0.01, config.sidebarOpacity ?? 0.20, v => Math.round(v * 100) + '%'),
      sliderHtml('composerOpacity', '输入框不透明度', 0.04, 0.92, 0.01, config.composerOpacity ?? 0.22, v => Math.round(v * 100) + '%'),
      sliderHtml('cardOpacity', 'AI 回复卡片不透明度', 0.04, 0.90, 0.01, config.cardOpacity ?? 0.20, v => Math.round(v * 100) + '%'),
      sliderHtml('bubbleOpacity', '用户气泡不透明度', 0.04, 0.92, 0.01, config.bubbleOpacity ?? 0.24, v => Math.round(v * 100) + '%'),
      sliderHtml('blurPx', '毛玻璃模糊半径', 0, 32, 1, config.blurPx ?? 8, v => Math.round(v) + ' px'),
      sliderHtml('borderRadiusPx', '悬浮卡片圆角', 8, 28, 1, config.borderRadiusPx ?? 20, v => Math.round(v) + ' px'),
      '    </div>',
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>视频播放与声音</span></div>',
      toggleHtml('t_paused', '定格画面（暂停背景视频）', '停留在当前帧，降低功耗或作静态壁纸使用。', config.videoPaused),
      toggleHtml('t_muted', '背景视频静音', '仅对自带音轨的视频生效。', config.muted !== false),
      toggleHtml('t_pauseModal', '打开弹窗时暂停背景视频', '减少后台播放开销。', config.pauseOnModal),
      '    <div class="sl-grid" style="margin-top:8px;">',
      sliderHtml('playbackRate', '播放倍速', 0.25, 2.0, 0.05, config.playbackRate ?? 1, v => Number(v).toFixed(2) + 'x'),
      sliderHtml('volume', '背景音量', 0, 1, 0.01, config.volume ?? 0.3, v => Math.round(v * 100) + '%'),
      '    </div>',
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>画面调色与构图</span><button type="button" class="btn" id="vtResetColor">重置调色构图</button></div>',
      '    <div class="sl-grid">',
      sliderHtml('brightness', '亮度', 0.30, 1.80, 0.02, config.brightness ?? 1, v => Math.round(v * 100) + '%'),
      sliderHtml('contrast', '对比度', 0.50, 1.80, 0.02, config.contrast ?? 1, v => Math.round(v * 100) + '%'),
      sliderHtml('saturate', '饱和度', 0.00, 2.00, 0.02, config.saturate ?? 1, v => Math.round(v * 100) + '%'),
      sliderHtml('mediaScale', '画面缩放', 1.00, 2.00, 0.02, config.mediaScale ?? 1, v => Number(v).toFixed(2) + 'x'),
      sliderHtml('posX', '水平焦点 X', 0, 100, 1, config.posX ?? 50, v => Math.round(v) + '%'),
      sliderHtml('posY', '垂直焦点 Y', 0, 100, 1, config.posY ?? 50, v => Math.round(v) + '%'),
      '    </div>',
      '  </div>',
      '  <div class="sec">',
      '    <div class="sec-t"><span>自动轮播（壁纸库 ≥ 2 张时生效）</span></div>',
      toggleHtml('t_rotStart', '每次启动自动切换壁纸', '开启新会话或重启客户端时切换到下一张。', config.rotateOnStartup),
      '    <div class="btn-row" style="align-items:center;">',
      '      <label>定时轮播：<select id="s_rotInt"><option value="0">关闭</option><option value="5">每 5 分钟</option><option value="15">每 15 分钟</option><option value="30">每 30 分钟</option><option value="60">每 60 分钟</option></select></label>',
      '      <label>轮播顺序：<select id="s_rotOrd"><option value="sequential">顺序循环</option><option value="random">随机切换</option></select></label>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');

    shadow.getElementById('s_rotInt').value = String([0, 5, 15, 30, 60].includes(config.rotateIntervalMin) ? config.rotateIntervalMin : 0);
    shadow.getElementById('s_rotOrd').value = config.rotateOrder === 'random' ? 'random' : 'sequential';

    const bindToggle = (id, key) => {
      const el = shadow.getElementById(id);
      if (el) el.onchange = () => void pushConfigPatch({ [key]: el.checked });
    };
    bindToggle('t_enabled', 'enabled');
    bindToggle('t_dock', 'dockEnabled');
    bindToggle('t_monitor', 'monitorEnabled');
    bindToggle('t_lg', 'liquidGlass');
    bindToggle('t_paused', 'videoPaused');
    bindToggle('t_muted', 'muted');
    bindToggle('t_pauseModal', 'pauseOnModal');
    bindToggle('t_rotStart', 'rotateOnStartup');

    shadow.getElementById('s_rotInt').onchange = ev => void pushConfigPatch({ rotateIntervalMin: Number(ev.target.value) });
    shadow.getElementById('s_rotOrd').onchange = ev => void pushConfigPatch({ rotateOrder: ev.target.value });

    const bindSlider = (key, fmt) => {
      const rng = shadow.getElementById('r_' + key);
      const valEl = shadow.getElementById('v_' + key);
      if (!rng) return;
      let activePrev = false;
      const startPrev = () => { if (!activePrev) { activePrev = true; setPreviewing(true); } };
      const endPrev = () => { if (activePrev) { activePrev = false; setPreviewing(false); } };
      rng.onpointerdown = startPrev;
      rng.onpointerup = endPrev;
      rng.onpointercancel = endPrev;
      rng.onblur = endPrev;
      rng.oninput = () => {
        const v = Number(rng.value);
        if (valEl) valEl.textContent = fmt(v);
        config = { ...config, [key]: v };
        syncBackgroundMedia();
      };
      rng.onchange = () => {
        endPrev();
        void pushConfigPatch({ [key]: Number(rng.value) });
      };
    };
    bindSlider('refractionStrength', v => Math.round(v));
    bindSlider('specularIntensity', v => Math.round(v * 100) + '%');
    bindSlider('dimOpacity', v => Math.round(v * 100) + '%');
    bindSlider('sidebarOpacity', v => Math.round(v * 100) + '%');
    bindSlider('composerOpacity', v => Math.round(v * 100) + '%');
    bindSlider('cardOpacity', v => Math.round(v * 100) + '%');
    bindSlider('bubbleOpacity', v => Math.round(v * 100) + '%');
    bindSlider('blurPx', v => Math.round(v) + ' px');
    bindSlider('borderRadiusPx', v => Math.round(v) + ' px');
    bindSlider('playbackRate', v => Number(v).toFixed(2) + 'x');
    bindSlider('volume', v => Math.round(v * 100) + '%');
    bindSlider('brightness', v => Math.round(v * 100) + '%');
    bindSlider('contrast', v => Math.round(v * 100) + '%');
    bindSlider('saturate', v => Math.round(v * 100) + '%');
    bindSlider('mediaScale', v => Number(v).toFixed(2) + 'x');
    bindSlider('posX', v => Math.round(v) + '%');
    bindSlider('posY', v => Math.round(v) + '%');

    const drop = shadow.getElementById('vtDrop');
    const fileInp = shadow.getElementById('vtFile');
    drop.onclick = () => fileInp.click();
    fileInp.onchange = () => {
      if (fileInp.files?.length) void uploadFilesToMediaServer([...fileInp.files]);
      fileInp.value = '';
    };
    drop.ondragover = ev => { ev.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = ev => {
      ev.preventDefault();
      drop.classList.remove('over');
      if (ev.dataTransfer?.files?.length) void uploadFilesToMediaServer([...ev.dataTransfer.files]);
    };

    for (const card of shadow.querySelectorAll('.thumb[data-idx]')) {
      card.onclick = ev => {
        if (ev.target?.closest?.('.del')) return;
        const item = library[Number(card.dataset.idx)];
        if (item?.filePath) void pushConfigPatch({ mediaPath: item.filePath, enabled: true });
      };
    }
    for (const delBtn of shadow.querySelectorAll('.del[data-del]')) {
      delBtn.onclick = ev => {
        ev.stopPropagation();
        void invokeSidecar({ action: 'deleteWallpaper', fileName: delBtn.dataset.del });
      };
    }

    shadow.getElementById('vtNext').onclick = () => void invokeSidecar({ action: 'nextWallpaper' });
    shadow.getElementById('vtRand').onclick = () => void invokeSidecar({ action: 'randomWallpaper' });
    const tcBtn = shadow.getElementById('vtTranscode');
    if (tcBtn) {
      tcBtn.onclick = () => {
        showToast('正在后台转码为 1080p 30FPS，请稍候...');
        void invokeSidecar({ action: 'transcodeMedia' });
      };
    }
    shadow.getElementById('vtApplyPath').onclick = () => {
      const p = shadow.getElementById('vtPathInp').value.trim();
      void invokeSidecar({ action: 'applyLocalPath', mediaPath: p });
    };
    shadow.getElementById('vtResetColor').onclick = () => void pushConfigPatch({ brightness: 1, contrast: 1, saturate: 1, posX: 50, posY: 50, mediaScale: 1 });
    shadow.getElementById('vtResetAll').onclick = () => void invokeSidecar({ action: 'resetDefaults' });
  };

  const activateOurSettingsTab = dlg => {
    ensureSettingsNavButton(dlg);
    const parts = getSettingsLayoutParts(dlg);
    if (!parts) return;
    settingsTabActive = true;
    const ourBtn = parts.sidebarRoot.querySelector('button[' + SETTINGS_BTN_ATTR + '="1"]');
    if (ourBtn) ourBtn.style.background = isHostDark() ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)';
    for (const ch of parts.contentEl.children) {
      if (ch.id === SETTINGS_PANE_ID) continue;
      if (ch.dataset.agyVtHidden !== '1') {
        ch.dataset.agyVtPrevDisplay = ch.style.display || '';
        ch.dataset.agyVtHidden = '1';
        ch.style.display = 'none';
      }
    }
    let host = document.getElementById(SETTINGS_PANE_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = SETTINGS_PANE_ID;
      host.style.cssText = 'width:100%;height:100%;overflow-y:auto;padding:24px 30px 32px;box-sizing:border-box;';
      host.attachShadow({ mode: 'open' });
      parts.contentEl.appendChild(host);
    }
    renderSettingsPane();
  };

  const syncSettingsModalHook = () => {
    const dlg = findNativeSettingsDialog();
    if (!dlg) {
      if (settingsTabActive) settingsTabActive = false;
      previewingCount = 0;
      document.documentElement.removeAttribute('data-agy-vt-previewing');
      return;
    }
    ensureSettingsNavButton(dlg);
  };

  // ---------------- Lifecycle & State Sync ----------------
  const onVisibilityOrResize = () => {
    if (disposed) return;
    syncBackgroundMedia();
    scheduleBrowserHoleSync();
    syncTitleBarOverlay(false);
    if (popoverHost) positionPopover();
  };

  const applyState = payload => {
    if (disposed || !payload || typeof payload !== 'object') return;
    if (payload.config) config = payload.config;
    if (payload.media) mediaInfo = payload.media;
    if (Array.isArray(payload.library)) library = payload.library;
    if (payload.mediaBaseUrl) mediaBaseUrl = payload.mediaBaseUrl;
    if (payload.mediaToken) mediaToken = payload.mediaToken;
    if (typeof payload.ffmpegAvailable === 'boolean') ffmpegAvailable = payload.ffmpegAvailable;
    if (payload.telemetry) telemetry = payload.telemetry;

    if (!startupRotated && config.enabled && config.rotateOnStartup && library.length >= 2) {
      startupRotated = true;
      const action = config.rotateOrder === 'random' ? 'randomWallpaper' : 'nextWallpaper';
      void invokeSidecar({ action });
    }

    syncBackgroundMedia();
    syncRotationTimer();
    syncSidebarDock(false);
    syncMonitorNav();
    syncSettingsModalHook();
    if (popoverHost) renderPopover();
    if (settingsTabActive) renderSettingsPane();
    if (monitorOpen) renderMonitorOverlay(false);
  };

  const updateTelemetry = tele => {
    if (disposed || !tele) return;
    telemetry = tele;
    syncSidebarDock(false);
    syncMonitorNav();
    if (popoverHost) renderPopover();
    if (monitorOpen) renderMonitorOverlay(false);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (syncTimer) clearInterval(syncTimer);
    if (observerFlushTimer) { clearTimeout(observerFlushTimer); observerFlushTimer = null; }
    if (rotateTimer) clearInterval(rotateTimer);
    if (autoCompactTimer) clearTimeout(autoCompactTimer);
    if (toastTimer) clearTimeout(toastTimer);
    try { settingsObserver?.disconnect(); } catch {}
    try { dockObserver?.disconnect(); } catch {}
    try { modalObserver?.disconnect(); } catch {}
    document.removeEventListener('visibilitychange', onVisibilityOrResize);
    window.removeEventListener('resize', onVisibilityOrResize);
    closePopover();
    cleanupMonitor();
    dockHost?.remove();
    toastHost?.remove();
    const dlg = findNativeSettingsDialog();
    if (dlg) {
      deactivateOurSettingsTab(dlg);
      dlg.querySelector('[data-agy-vt-settings-row="1"]')?.remove();
      dlg.querySelector('button[' + SETTINGS_BTN_ATTR + '="1"]')?.remove();
    }
    document.documentElement.removeAttribute('data-agy-vt');
    document.documentElement.removeAttribute('data-agy-vt-theme');
    document.documentElement.removeAttribute('data-agy-vt-lg');
    document.documentElement.removeAttribute('data-agy-vt-refract');
    document.documentElement.removeAttribute('data-agy-vt-previewing');
    const mediaEl = document.getElementById(MEDIA_ID);
    if (mediaEl && mediaEl.tagName === 'VIDEO') {
      try { mediaEl.pause(); mediaEl.removeAttribute('src'); mediaEl.load(); } catch {}
    }
    document.getElementById(ROOT_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    cleanupLiquidGlass();
    cleanupBrowserHoleObservers();
    config = { ...config, enabled: false };
    syncTitleBarOverlay(false);
  };

  document.addEventListener('visibilitychange', onVisibilityOrResize);
  window.addEventListener('resize', onVisibilityOrResize);
  // Document-wide observer, hardened against self-triggered feedback loops:
  //  1. never runs syncs synchronously inside the observer microtask (throttled
  //     to a macrotask, so the renderer always gets to process input/paint);
  //  2. re-entrancy guard;
  //  3. records produced by our own syncs are discarded via takeRecords();
  //  4. circuit breaker: if flushes still storm, back off and rely on the 1.5s timer.
  let observerFlushTimer = null;
  let observerFlushing = false;
  let observerWindowStart = 0;
  let observerWindowCount = 0;
  let observerPausedUntil = 0;
  const OBSERVER_THROTTLE_MS = 150;
  const flushObserverSyncs = () => {
    observerFlushTimer = null;
    if (disposed || observerFlushing) return;
    const now = Date.now();
    if (now < observerPausedUntil) return;
    if (now - observerWindowStart > 2000) { observerWindowStart = now; observerWindowCount = 0; }
    if (++observerWindowCount > 12) {
      observerPausedUntil = now + 5000;
      try { console.warn('[agy-lucid-studio] DOM observer storm detected; pausing observer-driven sync for 5s'); } catch {}
      return;
    }
    observerFlushing = true;
    try {
      syncSettingsModalHook();
      syncSidebarDock(false);
      syncMonitorNav();
      scheduleBrowserHoleSync();
      if (config.pauseOnModal) syncBackgroundMedia();
    } catch (err) {
      try { console.warn('[agy-lucid-studio] observer sync failed:', err); } catch {}
    } finally {
      try { settingsObserver?.takeRecords(); } catch {}
      observerFlushing = false;
    }
  };
  if (typeof MutationObserver === 'function' && document.body) {
    settingsObserver = new MutationObserver(() => {
      if (disposed || observerFlushing || observerFlushTimer) return;
      observerFlushTimer = setTimeout(flushObserverSyncs, OBSERVER_THROTTLE_MS);
    });
    settingsObserver.observe(document.body, { childList: true, subtree: true });
  }
  syncTimer = setInterval(() => {
    if (disposed) return;
    checkAutoCompactTick();
    syncSidebarDock(false);
    syncMonitorNav();
    syncSettingsModalHook();
    syncBrowserHoleClip();
  }, 1500);
`;

export function buildClientBundle(owner) {
  const preCode = `(() => {
  const OWNER = ${Number(owner) || Date.now()};
  const INVOKE_BINDING_NAME = ${JSON.stringify(INVOKE_BINDING)};
  if (globalThis.__AGY_LUCID_STUDIO__?.owner > OWNER) return 'superseded';
  try { globalThis.__AGY_LUCID_STUDIO__?.dispose?.(); } catch {}
${CLIENT_BODY}
${MONITOR_CLIENT_BODY}`;
  const hash = createHash('sha256').update(preCode).digest('hex').slice(0, 16);
  const code = `${preCode}
  globalThis.__AGY_LUCID_STUDIO__ = {
    owner: OWNER,
    hash: ${JSON.stringify(hash)},
    applyState,
    updateTelemetry,
    readConversationId,
    triggerCompact: opts => triggerCompactContext(opts),
    openSettingsTab: openVideoThemeSettings,
    openMonitor: openMonitorOverlay,
    resolveInvoke,
    notify: showToast,
    dispose,
  };
  return true;
})()`;
  return { code, hash };
}
