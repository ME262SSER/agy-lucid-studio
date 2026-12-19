// Adapted from hongyanmo/agy-beautify (https://github.com/hongyanmo/agy-beautify)
// Copyright (c) 2026 Kaora (hongyanmo) — MIT License
// Modifications Copyright (c) 2026 me262 (ME262SSER) — MIT License

export const MONITOR_CLIENT_BODY = String.raw`
  // ---------------- Token & USD Monitor Dashboard (监控台) ----------------
  const MONITOR_NAV_ID = 'agy-vt-monitor-nav';
  const MONITOR_OVERLAY_ID = 'agy-vt-monitor-overlay';

  const fmtCny = v => '≈ ¥' + Math.round((Number(v) || 0) * 7.25).toLocaleString('en-US');
  const activeCurrency = () => (config?.monitorCurrency === 'cny' ? 'cny' : 'usd');
  const fmtMoney = usd => {
    const val = Number(usd) || 0;
    if (activeCurrency() === 'cny') {
      const c = val * 7.25;
      return '¥' + (c >= 100 ? Math.round(c).toLocaleString('en-US') : c.toFixed(2));
    }
    return fmtUsd(val);
  };
  const fmtAltMoney = usd => {
    const val = Number(usd) || 0;
    return activeCurrency() === 'cny' ? ('≈ ' + fmtUsd(val)) : fmtCny(val);
  };
  const fmtReqMoney = usd => {
    const val = Number(usd) || 0;
    return activeCurrency() === 'cny' ? ('¥' + (val * 7.25).toFixed(3)) : ('$' + val.toFixed(4));
  };
  const moneyLabel = () => (activeCurrency() === 'cny' ? '人民币' : '美元');
  const moneyBtnLabel = () => (activeCurrency() === 'cny' ? '¥ 人民币' : '$ 美元');
  const fmtDur = sec => {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s === 0) return '0s';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
    if (m > 0) return m + 'm ' + String(rem).padStart(2, '0') + 's';
    return rem + 's';
  };
  const fmtRelTime = ms => {
    const diff = Math.max(0, Date.now() - (Number(ms) || 0));
    const min = Math.floor(diff / 60000);
    if (min < 2) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + ' 小时前';
    const day = Math.floor(hr / 24);
    if (day < 30) return day + ' 天前';
    return new Date(ms).toISOString().slice(0, 10);
  };
  const modelAccentColor = name => {
    const n = String(name || '').toLowerCase();
    if (n.includes('neon')) return '#b8b2cc';
    if (n.includes('hydrogen')) return '#93b7be';
    if (n.includes('argon')) return '#9bbca9';
    if (n.includes('carbon')) return '#a7c4b5';
    if (n.includes('claude')) return '#d4be98';
    return '#cbd5e1';
  };

  const buildDonutSvg = (segments, centerTop, centerSub, trackColor, textColor, mutedColor) => {
    const r = 48;
    const c = 2 * Math.PI * r;
    const total = segments.reduce((acc, s) => acc + Math.max(0, Number(s.value) || 0), 0);
    const nonZero = segments.filter(s => (Number(s.value) || 0) > 0);
    const gap = nonZero.length > 1 ? 2.2 : 0;
    let offset = 0;
    const arcs = total > 0 ? nonZero.map(s => {
      const len = (s.value / total) * c;
      const dash = Math.max(2, len - gap);
      const html = '<circle cx="64" cy="64" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="14" stroke-linecap="butt" stroke-dasharray="' + dash.toFixed(2) + ' ' + (c - dash).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 64 64)"/>';
      offset += len;
      return html;
    }).join('') : '';
    return '<svg width="128" height="128" viewBox="0 0 128 128" style="flex-shrink:0;">' +
      '<circle cx="64" cy="64" r="' + r + '" fill="none" stroke="' + trackColor + '" stroke-width="14"/>' +
      arcs +
      '<text x="64" y="61" text-anchor="middle" fill="' + textColor + '" font-size="15.5" font-weight="800">' + escHtml(centerTop) + '</text>' +
      '<text x="64" y="77" text-anchor="middle" fill="' + mutedColor + '" font-size="10.5" font-weight="600">' + escHtml(centerSub) + '</text>' +
      '</svg>';
  };

  const buildContextRingSvg = (pct, usedLabel, trackColor, textColor, mutedColor) => {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = 22;
    const c = 2 * Math.PI * r;
    const col = p >= 90 ? '#f87171' : p >= 70 ? '#f5b971' : textColor;
    return '<svg width="56" height="56" viewBox="0 0 56 56" style="flex-shrink:0;">' +
      '<circle cx="28" cy="28" r="' + r + '" fill="none" stroke="' + trackColor + '" stroke-width="4.8"/>' +
      '<circle cx="28" cy="28" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="4.8" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - p / 100)).toFixed(2) + '" transform="rotate(-90 28 28)"/>' +
      '<text x="28" y="27" text-anchor="middle" fill="' + textColor + '" font-size="11.5" font-weight="800">' + Math.round(p) + '%</text>' +
      '<text x="28" y="38" text-anchor="middle" fill="' + mutedColor + '" font-size="8.5" font-weight="600">' + escHtml(usedLabel) + '</text>' +
      '</svg>';
  };

  let monitorNavBtn = null;
  let monitorOverlayHost = null;
  let monitorOpen = false;
  let monitorTab = 'overview'; // 'overview' | 'logs' | 'insights' | 'sessions'
  let monitorPeriod = 'all'; // 'all' | 'month' | 'week' | 'today'
  let monitorChartMode = 'usd'; // 'usd' | 'tokens'
  let monitorOverviewDonut = 'tokens'; // 'tokens' | 'time'
  let monitorHeatMode = 'usd'; // 'usd' | 'tokens'
  let monitorSelectedDay = '';
  let monitorCol3Mode = 'skills'; // 'skills' | 'workspaces'
  let monitorSearch = '';
  let monitorWorkspace = 'all';
  let monitorSort = 'cost'; // 'cost' | 'tokens' | 'recent' | 'context'
  let monitorLogSearch = '';
  let monitorLogModel = 'all';
  let monitorLogSort = 'time'; // 'time' | 'cost' | 'ttft' | 'speed'
  let monitorLogLimit = 50;
  let monitorThemeKey = '';
  let monitorRenderSig = '';

  const onMonitorKeyDown = ev => {
    if (ev.key === 'Escape' && monitorOpen) closeMonitorOverlay();
  };

  const onSidebarOtherClick = ev => {
    if (!monitorOpen || disposed) return;
    const t = ev.target instanceof Element ? ev.target : ev.target?.parentElement;
    if (!t) return;
    if (t.closest('#' + MONITOR_NAV_ID) || t.closest('#' + MONITOR_OVERLAY_ID) || t.closest('#' + DOCK_HOST_ID)) return;
    if (t.closest('[data-testid="sidebar-split"] > div:first-child')) {
      closeMonitorOverlay();
    }
  };
  window.addEventListener('click', onSidebarOtherClick, true);

  const updateMonitorNavVisual = () => {
    if (!monitorNavBtn) return;
    const dark = isHostDark();
    const dash = telemetry?.dashboard;
    const allUsd = dash?.totals?.all?.costUsd;
    // Idempotent writes only: this runs from a document-wide MutationObserver, so
    // rewriting unchanged text (which replaces the text node) would re-trigger the
    // observer forever and lock the renderer main thread.
    const setStyle = (el, prop, val) => { if (el.style[prop] !== val) el.style[prop] = val; };
    const badge = monitorNavBtn.querySelector('.agy-vt-mon-badge');
    if (badge) {
      const text = typeof allUsd === 'number' && allUsd > 0 ? fmtMoney(allUsd) : '';
      if (badge.textContent !== text) badge.textContent = text;
      setStyle(badge, 'display', text ? 'inline-flex' : 'none');
      setStyle(badge, 'background', dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.07)');
      setStyle(badge, 'color', dark ? 'rgba(241, 245, 249, 0.84)' : 'rgba(15, 23, 42, 0.74)');
      setStyle(badge, 'border', dark ? '1px solid rgba(255, 255, 255, 0.14)' : '1px solid rgba(15, 23, 42, 0.1)');
    }
    const sig = (monitorOpen ? 'open' : 'closed') + ':' + (dark ? 'd' : 'l') + ':' + activeCurrency();
    if (monitorNavBtn.dataset.agyVtSig === sig) return;
    monitorNavBtn.dataset.agyVtSig = sig;
    if (monitorOpen) {
      monitorNavBtn.style.background = dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.09)';
      monitorNavBtn.style.color = dark ? '#f8fafc' : '#0f172a';
      monitorNavBtn.style.boxShadow = dark
        ? 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(255,255,255,0.06)'
        : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 1px 4px rgba(15,23,42,0.08)';
    } else {
      monitorNavBtn.style.background = '';
      monitorNavBtn.style.color = '';
      monitorNavBtn.style.boxShadow = '';
    }
  };

  function closeMonitorOverlay() {
    monitorOpen = false;
    document.documentElement.removeAttribute('data-agy-vt-monitor-open');
    if (monitorOverlayHost) {
      monitorOverlayHost.remove();
      monitorOverlayHost = null;
    }
    document.removeEventListener('keydown', onMonitorKeyDown, true);
    updateMonitorNavVisual();
  }

  const openConversationById = convId => {
    if (!convId) return;
    closeMonitorOverlay();
    if (location.pathname.includes(convId)) return;
    const link = document.querySelector('a[href*="' + convId + '"]');
    if (link) { link.click(); return; }
    window.location.assign('/c/' + convId);
  };

  const renderMonitorOverlay = (force = false) => {
    if (!monitorOpen) return;
    const sheet = document.querySelector('.agy-sheet') || document.querySelector('[data-testid="aux-pane-split"]');
    if (!sheet) return;

    let firstMount = false;
    if (!monitorOverlayHost || !monitorOverlayHost.isConnected || monitorOverlayHost.parentElement !== sheet) {
      monitorOverlayHost?.remove();
      monitorOverlayHost = document.createElement('div');
      monitorOverlayHost.id = MONITOR_OVERLAY_ID;
      monitorOverlayHost.style.cssText = 'position:absolute;inset:0;z-index:55;overflow:hidden;';
      monitorOverlayHost.attachShadow({ mode: 'open' });
      sheet.appendChild(monitorOverlayHost);
      monitorThemeKey = '';
      monitorRenderSig = '';
      firstMount = true;
    }

    const shadow = monitorOverlayHost.shadowRoot;
    if (!force && !firstMount && (shadow.activeElement?.id === 'monSearch' || shadow.activeElement?.id === 'monLogSearch')) return;

    const dark = isHostDark();
    const dash = telemetry?.dashboard;
    const quotas = Array.isArray(telemetry?.quotas) ? telemetry.quotas : [];
    const themeKey = (dark ? 'd' : 'l') + ':' + (config.liquidGlass !== false ? 'lg' : 'fr');
    const nextSig = JSON.stringify([
      themeKey, activeCurrency(), monitorTab, monitorPeriod, monitorChartMode, monitorOverviewDonut,
      monitorHeatMode, monitorCol3Mode, monitorWorkspace, monitorSort,
      monitorLogModel, monitorLogSort, monitorLogLimit,
      dash?.updatedAt || 0, dash?.totals?.[monitorPeriod]?.tokens || 0,
      Array.isArray(dash?.recentRequests) ? dash.recentRequests.length : 0,
      quotas.length,
    ]);
    if (!force && !firstMount && nextSig === monitorRenderSig) return;
    monitorRenderSig = nextSig;

    const totals = dash?.totals || {};
    const b = totals[monitorPeriod] || totals.all || {
      tokens: 0, requests: 0, cached: 0, uncached: 0, output: 0, think: 0, reply: 0,
      costUsd: 0, savedUsd: 0, inputUsd: 0, cachedUsd: 0, outputUsd: 0, avgSpeed: null, avgTtft: null, p95Ttft: null,
      toolCalls: 0, turns: 0, sessions: 0,
      timings: { waitSec: 0, thinkSec: 0, replySec: 0, toolSec: 0, totalSec: 0 },
      byModel: [], topTools: [], topCommands: [], topSkills: [],
    };
    const daily14 = Array.isArray(dash?.daily14) ? dash.daily14 : [];
    const heatmap = Array.isArray(dash?.heatmap) ? dash.heatmap : [];
    const byModel = Array.isArray(b.byModel) && b.byModel.length ? b.byModel : (Array.isArray(dash?.byModel) ? dash.byModel : []);
    const topTools = Array.isArray(b.topTools) ? b.topTools : [];
    const topCommands = Array.isArray(b.topCommands) ? b.topCommands : [];
    const topSkills = Array.isArray(b.topSkills) ? b.topSkills : [];
    const byWorkspace = Array.isArray(dash?.byWorkspace) ? dash.byWorkspace : [];
    const allConvs = Array.isArray(dash?.conversations) ? dash.conversations : (Array.isArray(dash?.topConversations) ? dash.topConversations : []);
    const allReqLogs = Array.isArray(dash?.recentRequests) ? dash.recentRequests : [];
    const periodReqLogs = (() => {
      if (monitorPeriod === 'all') return allReqLogs;
      const nowMs = Date.now();
      const dNow = new Date(nowMs);
      const todayKeyStr = dNow.getFullYear() + '-' + String(dNow.getMonth() + 1).padStart(2, '0') + '-' + String(dNow.getDate()).padStart(2, '0');
      if (monitorPeriod === 'today') return allReqLogs.filter(r => r.dateKey === todayKeyStr);
      const cutoff = monitorPeriod === 'week' ? (nowMs - 7 * 86400_000) : (nowMs - 30 * 86400_000);
      return allReqLogs.filter(r => (r.atMs || 0) >= cutoff);
    })();
    const timings = b.timings || { waitSec: 0, thinkSec: 0, replySec: 0, toolSec: 0, totalSec: 0 };

    const inputTotal = b.cached + b.uncached;
    const cacheHitPct = inputTotal > 0 ? ((b.cached / inputTotal) * 100).toFixed(1) : '0.0';
    const periodLabel = { all: '全部累计', month: '近 30 天', week: '近 7 天', today: '今日' }[monitorPeriod] || '全部累计';
    const avgCostPerConv = b.sessions > 0 ? b.costUsd / b.sessions : 0;

    // Translucent monochrome crystal Liquid Glass + subtle Morandi mist accents
    const shellBg = dark ? 'rgba(10, 14, 20, 0.22)' : 'rgba(244, 247, 252, 0.34)';
    const cardBg = dark
      ? 'linear-gradient(152deg, rgba(255,255,255,0.085) 0%, rgba(255,255,255,0.025) 48%, rgba(255,255,255,0.045) 100%)'
      : 'linear-gradient(152deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.42) 55%, rgba(255,255,255,0.54) 100%)';
    const rimGrad = dark
      ? 'linear-gradient(135deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.14) 22%, rgba(255,255,255,0.05) 52%, rgba(255,255,255,0.05) 70%, rgba(255,255,255,0.22) 100%)'
      : 'linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(15,23,42,0.09) 28%, rgba(15,23,42,0.06) 62%, rgba(255,255,255,0.72) 100%)';
    const silverBar = dark
      ? 'linear-gradient(90deg, rgba(255,255,255,0.38), rgba(255,255,255,0.88))'
      : 'linear-gradient(90deg, rgba(15,23,42,0.34), rgba(15,23,42,0.74))';
    const borderCol = dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)';
    const innerTop = dark ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.94)';
    const textMain = dark ? 'rgba(248,250,252,0.94)' : '#0f172a';
    const textSub = dark ? 'rgba(226,232,240,0.74)' : 'rgba(15,23,42,0.70)';
    const textMuted = dark ? 'rgba(203,213,225,0.54)' : 'rgba(15,23,42,0.48)';
    const trackBg = dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)';
    const subCardBg = dark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.36)';

    let style = shadow.getElementById('agy-vt-mon-style');
    let shell = shadow.getElementById('agy-vt-mon-shell');
    let container = shadow.getElementById('agy-vt-mon-container');
    if (!style) {
      style = document.createElement('style');
      style.id = 'agy-vt-mon-style';
      shadow.appendChild(style);
    }

    if (monitorThemeKey !== themeKey) {
      monitorThemeKey = themeKey;
      style.textContent = [
        '* { box-sizing: border-box; }',
        '@keyframes fadeSlide { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }',
        '.shell { width: 100%; height: 100%; overflow-y: auto; padding: 54px 28px 40px; font-family: system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif; color: ' + textMain + '; background: ' + shellBg + '; backdrop-filter: blur(8px) saturate(108%); -webkit-backdrop-filter: blur(8px) saturate(108%); }',
        '.shell.entering { animation: fadeSlide 150ms cubic-bezier(.16,1,.3,1); }',
        '.shell::-webkit-scrollbar { width: 6px; }',
        '.shell::-webkit-scrollbar-thumb { background: ' + (dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.16)') + '; border-radius: 999px; }',
        '.container { max-width: 1280px; margin: 0 auto; }',
        '.topbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }',
        '.title-wrap { display: flex; align-items: center; gap: 12px; }',
        '.logo-box { width: 38px; height: 38px; border-radius: 12px; background: ' + (dark ? 'linear-gradient(155deg, rgba(255,255,255,0.22), rgba(255,255,255,0.07))' : 'linear-gradient(155deg, rgba(255,255,255,0.90), rgba(241,245,249,0.68))') + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)') + '; display: grid; place-items: center; color: ' + textMain + '; font-size: 16px; font-weight: 700; box-shadow: inset 0 1px 0 ' + innerTop + '; }',
        '.title-h h1 { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -0.02em; }',
        '.subtitle { font-size: 11.5px; color: ' + textMuted + '; margin-top: 2px; }',
        '.nav-tabs { display: inline-flex; gap: 4px; padding: 3.5px; border-radius: 13px; background: ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)') + '; border: 1px solid ' + borderCol + '; box-shadow: inset 0 1px 0 ' + (dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)') + '; }',
        '.nav-tabs button { border: 0; background: transparent; color: ' + textSub + '; padding: 6px 14px; border-radius: 9px; font-size: 12.5px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: all .14s ease; }',
        '.nav-tabs button:hover { color: ' + textMain + '; }',
        '.nav-tabs button.on { background: ' + (dark ? 'rgba(255,255,255,0.20)' : '#ffffff') + '; color: ' + textMain + '; box-shadow: ' + (dark ? 'inset 0 1px 0 rgba(255,255,255,0.30)' : '0 1px 4px rgba(15,23,42,0.10)') + '; }',
        '.tab-cnt { font-size: 10.5px; padding: 0 6px; border-radius: 999px; background: ' + (dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.08)') + '; font-weight: 600; color: ' + textSub + '; }',
        '.actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
        '.seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 11px; background: ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)') + '; border: 1px solid ' + borderCol + '; }',
        '.seg button { border: 0; background: transparent; color: ' + textSub + '; padding: 5px 10px; border-radius: 8px; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: all .14s ease; }',
        '.seg button:hover { color: ' + textMain + '; }',
        '.seg button.on { background: ' + (dark ? 'rgba(255,255,255,0.20)' : '#ffffff') + '; color: ' + textMain + '; box-shadow: ' + (dark ? 'inset 0 1px 0 rgba(255,255,255,0.30)' : '0 1px 3px rgba(15,23,42,0.10)') + '; }',
        '.act-btn { border: 1px solid ' + borderCol + '; background: ' + (dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.62)') + '; color: ' + textMain + '; border-radius: 10px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; box-shadow: inset 0 1px 0 ' + (dark ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.90)') + '; transition: border-color .14s ease, background-color .14s ease; }',
        '.act-btn:hover { border-color: ' + (dark ? 'rgba(255,255,255,0.32)' : 'rgba(15,23,42,0.24)') + '; background: ' + (dark ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.82)') + '; }',
        '.kpi-grid-6 { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }',
        '@media (max-width: 1280px) { .kpi-grid-6 { grid-template-columns: repeat(3, minmax(0, 1fr)); } }',
        '@media (max-width: 720px) { .kpi-grid-6 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
        '.card, .sess-card, .log-kpi, .log-card { position: relative; background: ' + cardBg + '; border: none; box-shadow: inset 0 1px 0 ' + innerTop + ', inset 0 -1px 0 ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)') + '; }',
        '.card::before, .sess-card::before, .log-kpi::before, .log-card::before { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; padding: 1.1px; background: ' + rimGrad + '; -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); mask-composite: exclude; }',
        '.card > *, .sess-card > *, .log-kpi > *, .log-card > * { position: relative; z-index: 1; }',
        '.card { border-radius: 17px; padding: 15px 17px; }',
        '.kpi-card { padding: 13px 15px; }',
        '.kpi-lbl { font-size: 11.5px; font-weight: 600; color: ' + textMuted + '; display: flex; justify-content: space-between; align-items: center; gap: 4px; }',
        '.kpi-val { font-size: 25px; font-weight: 700; letter-spacing: -0.03em; margin: 7px 0 4px; line-height: 1.1; white-space: nowrap; color: ' + textMain + '; font-variant-numeric: tabular-nums; }',
        '.grad-blue, .grad-usd, .grad-save { color: ' + textMain + '; }',
        '.kpi-sub { font-size: 11px; color: ' + textSub + '; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
        '.kpi-tag { font-size: 10px; padding: 1.5px 6px; border-radius: 999px; font-weight: 600; white-space: nowrap; background: ' + (dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.06)') + '; color: ' + (dark ? 'rgba(241,245,249,0.82)' : 'rgba(15,23,42,0.72)') + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)') + '; }',
        '.grid-2-wide { display: grid; grid-template-columns: 1.32fr 1fr; gap: 14px; margin-bottom: 14px; }',
        '.grid-2-eq { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }',
        '.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }',
        '@media (max-width: 1020px) { .grid-2-wide, .grid-2-eq, .grid-3 { grid-template-columns: 1fr; } }',
        '.card-hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 13px; }',
        '.card-hd h2 { margin: 0; font-size: 13.5px; font-weight: 700; color: ' + textMain + '; }',
        '.hd-meta { font-size: 11px; color: ' + textMuted + '; }',
        '.mini-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 8px; background: ' + trackBg + '; }',
        '.mini-seg button { border: 0; background: transparent; color: ' + textSub + '; padding: 3px 9px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; }',
        '.mini-seg button.on { background: ' + (dark ? 'rgba(255,255,255,0.20)' : '#ffffff') + '; color: ' + textMain + '; box-shadow: ' + (dark ? 'inset 0 1px 0 rgba(255,255,255,0.26)' : '0 1px 3px rgba(15,23,42,0.08)') + '; }',
        '.chart-wrap { display: flex; align-items: flex-end; gap: 7px; height: 190px; padding: 18px 4px 2px; }',
        '.c-col { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }',
        '.c-val { font-size: 9.5px; font-weight: 600; color: ' + textSub + '; margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-variant-numeric: tabular-nums; }',
        '.c-bar { width: 100%; max-width: 32px; min-height: 4px; border-radius: 7px 7px 3px 3px; background: ' + (dark ? 'linear-gradient(180deg, rgba(255,255,255,0.86) 0%, rgba(226,232,240,0.46) 55%, rgba(203,213,225,0.18) 100%)' : 'linear-gradient(180deg, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.40) 55%, rgba(15,23,42,0.16) 100%)') + '; box-shadow: inset 0 1px 0 ' + (dark ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.40)') + '; transition: transform .14s ease, filter .14s ease; }',
        '.c-col:hover .c-bar { transform: scaleY(1.03); filter: brightness(1.12); }',
        '.c-lbl { font-size: 10px; color: ' + textMuted + '; margin-top: 6px; }',
        '.donut-layout { display: flex; align-items: center; gap: 18px; }',
        '@media (max-width: 560px) { .donut-layout { flex-direction: column; align-items: flex-start; } }',
        '.donut-legend { flex: 1; min-width: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }',
        '.leg-item { padding: 9px 11px; border-radius: 11px; background: ' + subCardBg + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)') + '; }',
        '.leg-top { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: ' + textSub + '; gap: 4px; }',
        '.leg-name { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }',
        '.leg-val { font-size: 14.5px; font-weight: 700; margin-top: 4px; display: flex; align-items: baseline; justify-content: space-between; gap: 4px; }',
        '.leg-extra { font-size: 11px; font-weight: 600; color: ' + textSub + '; }',
        '.dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }',
        '.heat-body { display: flex; gap: 10px; align-items: flex-start; }',
        '.heat-days { display: grid; grid-template-rows: repeat(7, 17px); gap: 5px; padding-top: 21px; font-size: 10px; color: ' + textMuted + '; flex-shrink: 0; }',
        '.heat-days span { line-height: 17px; }',
        '.heat-grid-wrap { flex: 1; min-width: 0; overflow-x: auto; padding-bottom: 2px; }',
        '.heat-months { display: grid; gap: 5px; height: 16px; margin-bottom: 5px; font-size: 10px; color: ' + textMuted + '; }',
        '.heat-months span { white-space: nowrap; overflow: visible; line-height: 16px; }',
        '.heat-cols { display: grid; gap: 5px; }',
        '.heat-col { display: grid; grid-template-rows: repeat(7, 17px); gap: 5px; }',
        '.h-cell { width: 100%; min-width: 16px; height: 17px; border-radius: 4px; cursor: pointer; border: 1px solid transparent; transition: transform .1s ease, border-color .1s ease; }',
        '.h-cell.empty { background: transparent; cursor: default; pointer-events: none; }',
        '.h-cell.lv0 { background: ' + (dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)') + '; }',
        '.h-cell.lv1 { background: ' + (dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)') + '; }',
        '.h-cell.lv2 { background: ' + (dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.34)') + '; }',
        '.h-cell.lv3 { background: ' + (dark ? 'rgba(255,255,255,0.58)' : 'rgba(15,23,42,0.56)') + '; }',
        '.h-cell.lv4 { background: ' + (dark ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.82)') + '; }',
        '.h-cell:hover { transform: scale(1.18); border-color: ' + (dark ? '#fff' : '#0f172a') + '; }',
        '.h-cell.sel { border-color: ' + (dark ? '#ffffff' : '#0f172a') + '; box-shadow: 0 0 0 1px ' + (dark ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.45)') + '; }',
        '.heat-foot { margin-top: 12px; padding-top: 10px; border-top: 1px solid ' + (dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)') + '; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 11.5px; color: ' + textSub + '; }',
        '.heat-foot b { color: ' + textMain + '; }',
        '.heat-scale { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; color: ' + textMuted + '; }',
        '.heat-scale i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }',
        '.m-row { margin-bottom: 11px; }',
        '.m-row:last-child { margin-bottom: 0; }',
        '.m-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-size: 12px; }',
        '.m-name { display: flex; align-items: center; gap: 7px; font-weight: 600; min-width: 0; }',
        '.m-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
        '.m-nums { display: flex; align-items: baseline; gap: 7px; flex-shrink: 0; }',
        '.m-usd { font-weight: 700; color: ' + textMain + '; font-variant-numeric: tabular-nums; }',
        '.m-tok { font-size: 11px; color: ' + textMuted + '; }',
        '.track { height: 4px; border-radius: 999px; background: ' + trackBg + '; overflow: hidden; }',
        '.fill { height: 100%; border-radius: 999px; background: ' + silverBar + '; }',
        '.m-rate { font-size: 10px; color: ' + textMuted + '; margin-top: 3px; display: flex; justify-content: space-between; }',
        '.rank-row { margin-bottom: 9px; }',
        '.rank-row:last-child { margin-bottom: 0; }',
        '.rank-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; margin-bottom: 4px; }',
        '.rank-lbl { display: flex; align-items: center; gap: 7px; min-width: 0; font-family: ui-monospace,"Cascadia Code",Consolas,monospace; font-weight: 600; }',
        '.rank-lbl span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
        '.rank-val { display: flex; align-items: baseline; gap: 7px; flex-shrink: 0; font-size: 11.5px; color: ' + textSub + '; font-weight: 700; }',
        '.rank-sub { font-size: 10.5px; font-weight: 500; color: ' + textMuted + '; }',
        '.sess-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }',
        '.sess-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1; min-width: 240px; }',
        '.search-inp { width: 240px; max-width: 100%; padding: 7px 12px; border-radius: 10px; border: 1px solid ' + borderCol + '; background: ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.72)') + '; color: ' + textMain + '; font-size: 12px; outline: none; }',
        '.search-inp:focus { border-color: ' + (dark ? 'rgba(255,255,255,0.36)' : 'rgba(15,23,42,0.32)') + '; }',
        '.ws-pills { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }',
        '.ws-pill { border: 1px solid ' + borderCol + '; background: ' + subCardBg + '; color: ' + textSub + '; border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all .14s ease; }',
        '.ws-pill.on { border-color: ' + (dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.24)') + '; background: ' + (dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.10)') + '; color: ' + textMain + '; }',
        '.sess-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 13px; }',
        '.sess-card { border-radius: 16px; padding: 14px 15px; cursor: pointer; transition: transform .14s ease, filter .14s ease; }',
        '.sess-card:hover { transform: translateY(-2px); filter: brightness(1.08); }',
        '.sess-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 7px; }',
        '.sess-title { font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
        '.sess-time { font-size: 10.5px; color: ' + textMuted + '; flex-shrink: 0; }',
        '.sess-tags { display: flex; align-items: center; gap: 5px; margin-bottom: 11px; flex-wrap: wrap; }',
        '.s-tag { font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: ' + subCardBg + '; color: ' + textSub + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)') + '; }',
        '.sess-body { display: flex; align-items: center; gap: 14px; }',
        '.sess-metrics { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }',
        '.sm-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }',
        '.sm-k { color: ' + textMuted + '; }',
        '.sm-v { font-weight: 700; color: ' + textMain + '; }',
        '.sm-usd { font-weight: 700; color: ' + textMain + '; font-size: 13px; font-variant-numeric: tabular-nums; }',
        '.quota-strip { margin-top: 12px; padding-top: 10px; border-top: 1px solid ' + (dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)') + '; }',
        '.log-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }',
        '@media (max-width: 860px) { .log-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
        '.log-kpi { border-radius: 15px; padding: 13px 15px; }',
        '.log-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11.5px; font-weight: 600; color: ' + textMuted + '; margin-bottom: 6px; }',
        '.log-kpi-pill { font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: ' + subCardBg + '; color: ' + textSub + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)') + '; }',
        '.log-kpi-val { font-size: 21px; font-weight: 700; color: ' + textMain + '; line-height: 1.2; font-variant-numeric: tabular-nums; }',
        '.log-kpi-sub { font-size: 11px; color: ' + textMuted + '; margin-top: 4px; }',
        '.log-card { border-radius: 16px; overflow: hidden; }',
        '.log-table-wrap { width: 100%; overflow-x: auto; }',
        'table.log-tbl { width: 100%; border-collapse: collapse; min-width: 860px; font-size: 12.5px; font-variant-numeric: tabular-nums; }',
        'table.log-tbl thead th { text-align: left; font-size: 11.5px; font-weight: 600; color: ' + textMuted + '; padding: 11px 13px; white-space: nowrap; background: ' + (dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.03)') + '; border-bottom: 1px solid ' + (dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)') + '; user-select: none; }',
        'table.log-tbl thead th.num, table.log-tbl tbody td.num { text-align: right; }',
        'table.log-tbl tbody tr { cursor: pointer; transition: background .12s ease; border-bottom: 1px solid ' + (dark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.065)') + '; }',
        'table.log-tbl tbody tr:last-child { border-bottom: 0; }',
        'table.log-tbl tbody tr:hover { background: ' + (dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.045)') + '; }',
        'table.log-tbl tbody td { padding: 11px 13px; white-space: nowrap; color: ' + textMain + '; vertical-align: middle; }',
        '.log-time { font-family: ui-monospace,"Cascadia Code",Consolas,monospace; color: ' + textSub + '; font-size: 12px; }',
        '.log-app { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: ' + textMain + '; }',
        '.log-app-ic { width: 17px; height: 17px; border-radius: 5px; display: inline-grid; place-items: center; background: ' + (dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.07)') + '; border: 1px solid ' + (dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)') + '; color: ' + textMain + '; font-size: 10.5px; line-height: 1; flex-shrink: 0; }',
        '.log-prov { color: ' + textSub + '; font-size: 12px; }',
        '.log-model { font-family: ui-monospace,"Cascadia Code",Consolas,monospace; font-size: 12px; color: ' + textMain + '; max-width: 210px; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: bottom; }',
        '.log-cost { font-weight: 700; color: ' + textMain + '; font-family: ui-monospace,"Cascadia Code",Consolas,monospace; }',
        '.log-num { font-family: ui-monospace,"Cascadia Code",Consolas,monospace; color: ' + textSub + '; }',
        '.log-spd { font-family: ui-monospace,"Cascadia Code",Consolas,monospace; font-weight: 700; color: ' + textMain + '; }',
        '.log-spd .u { font-weight: 500; font-size: 11px; color: ' + textMuted + '; margin-left: 2px; }',
        '.log-ttft { font-family: ui-monospace,"Cascadia Code",Consolas,monospace; font-weight: 600; color: ' + textMain + '; }',
        '.log-ttft.fast { color: ' + (dark ? '#9bbca9' : '#2f6f52') + '; }',
        '.log-ttft.slow { color: ' + (dark ? '#f5b971' : '#b45309') + '; }',
        '.th-q { display: inline-grid; place-items: center; width: 14px; height: 14px; margin-left: 4px; border-radius: 50%; border: 1px solid ' + textMuted + '; color: ' + textMuted + '; font-size: 9.5px; font-weight: 700; line-height: 1; cursor: help; vertical-align: -1px; opacity: 0.78; }',
        '.log-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-top: 1px solid ' + (dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)') + '; background: ' + (dark ? 'rgba(255,255,255,0.02)' : 'rgba(15,23,42,0.02)') + '; font-size: 11.5px; color: ' + textMuted + '; }',
      ].join('\n');
    }

    if (!shell) {
      shell = document.createElement('div');
      shell.id = 'agy-vt-mon-shell';
      shell.className = 'shell entering';
      shell.addEventListener('animationend', () => shell.classList.remove('entering'), { once: true });
      container = document.createElement('div');
      container.id = 'agy-vt-mon-container';
      container.className = 'container';
      shell.appendChild(container);
      shadow.appendChild(shell);
    }

    const totalTokComp = Math.max(1, b.cached + b.uncached + b.think + b.reply);
    const tokenSegs = [
      { label: '缓存读取', value: b.cached, pct: (b.cached / totalTokComp) * 100, main: fmtTok(b.cached), extra: fmtMoney(b.cachedUsd), color: '#93b7be' },
      { label: '未缓存输入', value: b.uncached, pct: (b.uncached / totalTokComp) * 100, main: fmtTok(b.uncached), extra: fmtMoney(b.inputUsd), color: '#b8c4d4' },
      { label: '深度思考', value: b.think, pct: (b.think / totalTokComp) * 100, main: fmtTok(b.think), extra: '含于输出', color: '#b8b2cc' },
      { label: '回复输出', value: b.reply, pct: (b.reply / totalTokComp) * 100, main: fmtTok(b.reply), extra: fmtMoney(b.outputUsd), color: '#9bbca9' },
    ];
    const totalTimeSec = Math.max(0.01, timings.totalSec || (timings.waitSec + timings.thinkSec + timings.replySec + timings.toolSec));
    const timeSegs = [
      { label: '工具执行', value: timings.toolSec, pct: (timings.toolSec / totalTimeSec) * 100, main: fmtDur(timings.toolSec), extra: b.toolCalls + ' 次', color: '#d4be98' },
      { label: '模型等待', value: timings.waitSec, pct: (timings.waitSec / totalTimeSec) * 100, main: fmtDur(timings.waitSec), extra: b.requests + ' 次', color: '#93b7be' },
      { label: '模型回复', value: timings.replySec, pct: (timings.replySec / totalTimeSec) * 100, main: fmtDur(timings.replySec), extra: b.avgSpeed ? b.avgSpeed + ' t/s' : '', color: '#9bbca9' },
      { label: '模型思考', value: timings.thinkSec, pct: (timings.thinkSec / totalTimeSec) * 100, main: fmtDur(timings.thinkSec), extra: fmtTok(b.think), color: '#b8b2cc' },
    ];
    const renderDonutCardBody = (segs, centerTop, centerSub) => (
      '<div class="donut-layout">' +
        buildDonutSvg(segs, centerTop, centerSub, trackBg, textMain, textMuted) +
        '<div class="donut-legend">' +
          segs.map(s => (
            '<div class="leg-item"><div class="leg-top"><span class="leg-name"><i class="dot" style="background:' + s.color + '"></i>' + s.label + '</span><span>' + s.pct.toFixed(1) + '%</span></div><div class="leg-val"><span>' + s.main + '</span><span class="leg-extra">' + s.extra + '</span></div></div>'
          )).join('') +
        '</div>' +
      '</div>'
    );

    const nowDateObj = new Date();
    const todayDatePrefix = nowDateObj.getFullYear() + '-' + String(nowDateObj.getMonth() + 1).padStart(2, '0') + '-' + String(nowDateObj.getDate()).padStart(2, '0');
    const fmtReqTime = ms => {
      if (!ms) return '—';
      const d = new Date(ms);
      const pad = n => String(n).padStart(2, '0');
      const hhmmss = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      const dk = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      return dk === todayDatePrefix ? hhmmss : pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + hhmmss;
    };
    const fmtReqFullTime = ms => {
      if (!ms) return '';
      const d = new Date(ms);
      const pad = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    };
    const fmtReqNum = n => {
      const v = Math.max(0, Math.round(Number(n) || 0));
      return v < 10_000 ? v.toLocaleString('en-US') : fmtTok(v);
    };
    const fmtReqCost = v => fmtReqMoney(v);
    const buildRequestRowsHtml = rows => {
      if (!rows.length) {
        return '<tr><td colspan="10" style="text-align:center;color:' + textMuted + ';padding:28px 12px;">该时段暂无模型调用记录</td></tr>';
      }
      return rows.map(r => {
        const hitBase = (r.cachedIn || 0) + (r.uncachedIn || 0);
        const hitPct = hitBase > 0 ? Math.round((r.cachedIn / hitBase) * 100) : 0;
        const spdHtml = typeof r.speed === 'number' && r.speed > 0
          ? '<span class="log-spd">≈' + Math.round(r.speed) + '<span class="u">tok/s</span></span>'
          : r.speedSkipReason === 'short_step'
            ? '<span class="log-num" style="opacity:0.62;font-size:10.5px;">短步</span>'
            : '<span class="log-num">—</span>';
        const ttftCls = typeof r.ttft === 'number' ? (r.ttft <= 3 ? ' fast' : r.ttft >= 20 ? ' slow' : '') : '';
        const ttftHtml = typeof r.ttft === 'number' ? '<span class="log-ttft' + ttftCls + '">≈' + r.ttft.toFixed(1) + 's</span>' : '<span class="log-num">—</span>';
        const rowTip = fmtReqFullTime(r.atMs) + ' · ' + (r.convTitle || r.convId) + ' (' + (r.workspace || '全局对话') + ')\n点击跳转到该会话';
        const outTip = '总输出 ' + fmtReqNum(r.totalOut) + '（思考 ' + fmtReqNum(r.thinkTokens) + ' + 回复 ' + fmtReqNum(r.replyTokens) + '）';
        const cacheTip = '缓存命中 ' + fmtReqNum(r.cachedIn) + '（命中率 ' + hitPct + '% · 节省 ' + fmtReqCost(r.savedUsd) + '）';
        const spdTip = typeof r.speed === 'number' && r.speed > 0
          ? '纯流式解码速率：输出 ' + r.totalOut + ' tok ÷ 流式 ' + (r.streaming || 0).toFixed(1) + 's'
          : '短步或缓冲样本未计入解码速率';
        return '<tr data-cid="' + escHtml(r.convId || '') + '" title="' + escHtml(rowTip) + '">' +
          '<td class="log-time">' + escHtml(fmtReqTime(r.atMs)) + '</td>' +
          '<td><span class="log-app"><span class="log-app-ic">' + gaugeLogoSvg(11) + '</span><span>' + escHtml(r.app || 'Antigravity') + '</span></span></td>' +
          '<td class="log-prov">' + escHtml(r.provider || '会话日志') + '</td>' +
          '<td><span class="log-model" title="' + escHtml(r.modelId || r.model) + '">' + escHtml(r.model || 'Unknown') + '</span></td>' +
          '<td class="num log-cost">' + fmtReqCost(r.costUsd) + '</td>' +
          '<td class="num log-num">' + fmtReqNum(r.uncachedIn) + '</td>' +
          '<td class="num log-num" title="' + escHtml(outTip) + '">' + fmtReqNum(r.totalOut) + '</td>' +
          '<td class="num log-num" title="' + escHtml(cacheTip) + '">' + fmtReqNum(r.cachedIn) + '</td>' +
          '<td class="num" title="' + escHtml(spdTip) + '">' + spdHtml + '</td>' +
          '<td class="num" title="TTFT 首字响应耗时">' + ttftHtml + '</td>' +
          '</tr>';
      }).join('');
    };
    const buildRequestTableShell = (tbodyId, rowsHtml) => (
      '<div class="log-table-wrap"><table class="log-tbl"><thead><tr>' +
      '<th>时间</th><th>应用</th><th>供应商</th><th>模型</th>' +
      '<th class="num">成本</th><th class="num">新增输入</th><th class="num">输出</th><th class="num">缓存命中</th>' +
      '<th class="num">速度<span class="th-q" title="纯流式解码速率（不含 TTFT 首字等待）">?</span></th>' +
      '<th class="num">首字<span class="th-q" title="TTFT 首字响应耗时">?</span></th>' +
      '</tr></thead><tbody' + (tbodyId ? ' id="' + tbodyId + '"' : '') + '>' + rowsHtml + '</tbody></table></div>'
    );

    let bodyHtml = '';
    if (monitorTab === 'overview') {
      const maxBarVal = Math.max(0.0001, ...daily14.map(d => (monitorChartMode === 'usd' ? d.costUsd : d.tokens)));
      const maxModelUsd = Math.max(0.0001, ...byModel.map(m => m.costUsd));
      const totalModelUsd = Math.max(0.0001, byModel.reduce((a, m) => a + m.costUsd, 0));

      const padLead = heatmap.length ? heatmap[0].dow : 0;
      const heatCells = [...Array.from({ length: padLead }, () => null), ...heatmap];
      const weeks = [];
      for (let i = 0; i < heatCells.length; i += 7) weeks.push(heatCells.slice(i, i + 7));
      const maxHeat = Math.max(0.0001, ...heatmap.map(d => (monitorHeatMode === 'usd' ? d.costUsd : d.tokens)));
      const defaultDay = [...heatmap].reverse().find(d => d.tokens > 0) || heatmap[heatmap.length - 1] || null;
      const activeDayObj = heatmap.find(d => d.date === monitorSelectedDay) || defaultDay;
      if (activeDayObj && !monitorSelectedDay) monitorSelectedDay = activeDayObj.date;

      const monthMarks = [];
      let lastMo = '';
      weeks.forEach(wk => {
        const firstReal = wk.find(Boolean);
        const mo = firstReal ? firstReal.date.slice(5, 7) + '月' : '';
        monthMarks.push(mo && mo !== lastMo ? (lastMo = mo, mo) : '');
      });

      const ovSegs = monitorOverviewDonut === 'time' ? timeSegs : tokenSegs;
      const ovCenterTop = monitorOverviewDonut === 'time' ? fmtDur(timings.totalSec) : fmtTok(b.tokens);
      const ovCenterSub = monitorOverviewDonut === 'time' ? '活跃时长' : '总 Token';

      const qGroups = collectQuotaWindows(quotas);
      const quotaHtml = qGroups.length ? (
        '<div class="quota-strip"><div style="font-size:11.5px;font-weight:700;color:' + textMain + ';margin-bottom:8px;">实时配额与重置时间</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">' +
        qGroups.slice(0, 2).map(g => (
          '<div style="padding:8px 10px;border-radius:11px;background:' + subCardBg + ';border:1px solid ' + (dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)') + ';">' +
          '<div style="font-size:11.5px;font-weight:700;color:' + textMain + ';margin-bottom:6px;">' + escHtml(g.name) + '</div>' +
          g.windows.map(w => {
            const rst = fmtResetTime(w.resetTime, false) || (w.pct >= 100 ? '满额' : '');
            const col = w.pct <= 20 ? '#f87171' : w.pct <= 35 ? '#f5b971' : silverBar;
            return '<div style="margin-bottom:6px;"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-size:10.5px;margin-bottom:3px;"><span style="color:' + textSub + ';font-weight:600;">' + escHtml(w.label) + ' · <b style="color:' + textMain + ';">' + w.pct + '%</b></span><span style="color:' + textMuted + ';font-size:10px;">' + escHtml(rst) + '</span></div><div class="track"><div class="fill" style="width:' + w.pct + '%;background:' + col + ';"></div></div></div>';
          }).join('') +
          '</div>'
        )).join('') +
        '</div></div>'
      ) : '';

      bodyHtml = [
        '<div class="kpi-grid-6">',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>总 Token</span><span class="kpi-tag">' + periodLabel + '</span></div><div class="kpi-val grad-blue">' + fmtTok(b.tokens) + '</div><div class="kpi-sub">输入 ' + fmtTok(b.uncached) + ' · 缓存 ' + fmtTok(b.cached) + '</div></div>',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>' + moneyLabel() + '</span><span class="kpi-tag">' + fmtAltMoney(b.costUsd) + '</span></div><div class="kpi-val grad-usd">' + fmtMoney(b.costUsd) + '</div><div class="kpi-sub">入 ' + fmtMoney(b.inputUsd) + ' · 缓 ' + fmtMoney(b.cachedUsd) + ' · 出 ' + fmtMoney(b.outputUsd) + '</div></div>',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>缓存节省</span><span class="kpi-tag">命中 ' + cacheHitPct + '%</span></div><div class="kpi-val grad-save">' + fmtMoney(b.savedUsd) + '</div><div class="kpi-sub">相比无缓存省下 ' + fmtAltMoney(b.savedUsd).replace(/^≈\s*/, '') + '</div></div>',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>工具调用</span><span class="kpi-tag">' + fmtDur(timings.toolSec) + '</span></div><div class="kpi-val">' + b.toolCalls.toLocaleString('en-US') + '</div><div class="kpi-sub">模型调用 ' + b.requests.toLocaleString('en-US') + ' 次</div></div>',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>活跃时长</span><span class="kpi-tag">' + (b.avgSpeed ? b.avgSpeed + ' t/s' : '—') + '</span></div><div class="kpi-val">' + fmtDur(timings.totalSec) + '</div><div class="kpi-sub">模型 ' + fmtDur(timings.waitSec + timings.thinkSec + timings.replySec) + ' · 工具 ' + fmtDur(timings.toolSec) + '</div></div>',
        '  <div class="card kpi-card"><div class="kpi-lbl"><span>会话数</span><span class="kpi-tag">' + b.turns + ' 轮</span></div><div class="kpi-val">' + b.sessions + '</div><div class="kpi-sub">均价 ' + fmtMoney(avgCostPerConv) + ' / 会话</div></div>',
        '</div>',
        '<div class="grid-2-wide">',
        '  <div class="card"><div class="card-hd"><h2>近 14 天趋势（' + (monitorChartMode === 'usd' ? moneyLabel() : 'Token') + '）</h2><div class="mini-seg" id="monChartMode"><button type="button" data-m="usd" class="' + (monitorChartMode === 'usd' ? 'on' : '') + '">' + moneyBtnLabel() + '</button><button type="button" data-m="tokens" class="' + (monitorChartMode === 'tokens' ? 'on' : '') + '">Token</button></div></div><div class="chart-wrap">' +
            daily14.map(d => {
              const v = monitorChartMode === 'usd' ? d.costUsd : d.tokens;
              const h = v > 0 ? Math.max(8, Math.round((v / maxBarVal) * 136)) : 4;
              const topTxt = v > 0 ? (monitorChartMode === 'usd' ? fmtMoney(v) : fmtTok(v)) : '';
              const tip = d.date + '\n费用：' + fmtMoney(d.costUsd) + ' (' + fmtAltMoney(d.costUsd) + ')\nToken：' + fmtTok(d.tokens) + '\n调用：' + d.requests + ' 次 · ' + d.sessions + ' 个会话';
              return '<div class="c-col" title="' + escHtml(tip) + '"><div class="c-val">' + topTxt + '</div><div class="c-bar" style="height:' + h + 'px;opacity:' + (v > 0 ? 1 : 0.25) + '"></div><div class="c-lbl">' + d.date.slice(5) + '</div></div>';
            }).join('') +
        '  </div></div>',
        '  <div class="card"><div class="card-hd"><h2>' + (monitorOverviewDonut === 'time' ? '耗时分布' : 'Token 构成') + '（' + periodLabel + '）</h2><div class="mini-seg" id="monOvDonut"><button type="button" data-d="tokens" class="' + (monitorOverviewDonut === 'tokens' ? 'on' : '') + '">Token</button><button type="button" data-d="time" class="' + (monitorOverviewDonut === 'time' ? 'on' : '') + '">耗时</button></div></div>' + renderDonutCardBody(ovSegs, ovCenterTop, ovCenterSub) + '</div>',
        '</div>',
        '<div class="grid-2-eq">',
        '  <div class="card"><div class="card-hd"><h2>近 20 周活跃度</h2><div class="mini-seg" id="monHeatMode"><button type="button" data-h="usd" class="' + (monitorHeatMode === 'usd' ? 'on' : '') + '">' + moneyBtnLabel() + '</button><button type="button" data-h="tokens" class="' + (monitorHeatMode === 'tokens' ? 'on' : '') + '">Token</button></div></div>' +
        '    <div class="heat-body"><div class="heat-days"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div><div class="heat-grid-wrap"><div class="heat-months" style="grid-template-columns:repeat(' + weeks.length + ', minmax(16px, 1fr));">' + monthMarks.map(m => '<span>' + m + '</span>').join('') + '</div><div class="heat-cols" style="grid-template-columns:repeat(' + weeks.length + ', minmax(16px, 1fr));">' +
            weeks.map(wk => '<div class="heat-col">' + wk.map(d => {
              if (!d) return '<div class="h-cell empty"></div>';
              const v = monitorHeatMode === 'usd' ? d.costUsd : d.tokens;
              const lv = v <= 0 ? 0 : v <= maxHeat * 0.25 ? 1 : v <= maxHeat * 0.5 ? 2 : v <= maxHeat * 0.78 ? 3 : 4;
              const sel = d.date === monitorSelectedDay ? ' sel' : '';
              const tip = d.date + ' · ' + moneyLabel() + ' ' + fmtMoney(d.costUsd) + ' · Token ' + fmtTok(d.tokens) + ' · ' + d.requests + ' 次调用';
              return '<div class="h-cell lv' + lv + sel + '" data-day="' + d.date + '" title="' + escHtml(tip) + '"></div>';
            }).join('') + '</div>').join('') +
        '    </div></div></div>' +
        '    <div class="heat-foot"><span id="monHeatInfo">' + (activeDayObj ? ('<b>' + activeDayObj.date + '</b> · ' + moneyLabel() + ' <b>' + fmtMoney(activeDayObj.costUsd) + '</b> · Token <b>' + fmtTok(activeDayObj.tokens) + '</b> · ' + activeDayObj.requests + ' 次调用 · ' + activeDayObj.sessions + ' 个会话') : '暂无活跃记录') + '</span><span class="heat-scale">少<i style="background:' + (dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)') + '"></i><i style="background:' + (dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)') + '"></i><i style="background:' + (dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.34)') + '"></i><i style="background:' + (dark ? 'rgba(255,255,255,0.58)' : 'rgba(15,23,42,0.56)') + '"></i><i style="background:' + (dark ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.82)') + '"></i>多</span></div>' +
        '  </div>',
        '  <div class="card"><div class="card-hd"><h2>模型费用排行</h2><span class="hd-meta">合计 ' + fmtMoney(b.costUsd) + '</span></div>' +
            (byModel.length ? byModel.slice(0, 5).map(m => {
              const pct = Math.round((m.costUsd / totalModelUsd) * 100);
              const barW = Math.max(4, Math.round((m.costUsd / maxModelUsd) * 100));
              return '<div class="m-row"><div class="m-top"><div class="m-name"><span class="dot" style="background:' + modelAccentColor(m.model) + '"></span><span>' + escHtml(m.model) + '</span></div><div class="m-nums"><span class="m-usd">' + fmtMoney(m.costUsd) + '</span><span class="m-tok">' + fmtTok(m.tokens) + ' · ' + pct + '%</span></div></div><div class="track"><div class="fill" style="width:' + barW + '%"></div></div><div class="m-rate"><span>' + m.requests + ' 次 · ' + (m.avgSpeed ? '⚡ ' + m.avgSpeed + ' t/s' : '速度待采样') + (m.avgTtft != null ? ' · 首字 ' + m.avgTtft.toFixed(1) + 's' : '') + ' · 省 ' + fmtMoney(m.savedUsd) + '</span><span>$' + m.inPerM + '/$' + m.cachedPerM + '/$' + m.outPerM + ' per 1M</span></div></div>';
            }).join('') : '<div style="color:' + textMuted + ';padding:20px 0;text-align:center;">该时段暂无模型调用记录</div>') +
            quotaHtml +
        '  </div>',
        '</div>',
        '<div class="log-card" style="margin-top:14px;"><div class="card-hd" style="padding:14px 16px 10px;margin-bottom:0;"><h2>最近调用明细（时间 · 速度 · 首字）</h2><div style="display:flex;align-items:center;gap:10px;"><span class="hd-meta">平均首字 ' + (b.avgTtft != null ? '≈' + b.avgTtft.toFixed(1) + 's' : '—') + ' · 均速 ' + (b.avgSpeed != null ? '≈' + Math.round(b.avgSpeed) + ' tok/s' : '—') + '</span><button type="button" class="act-btn" id="monOpenAllLogs" style="padding:4px 10px;font-size:11px;">查看全部明细 →</button></div></div>' + buildRequestTableShell('', buildRequestRowsHtml(periodReqLogs.slice(0, 6))) + '</div>',
      ].join('\n');
    } else if (monitorTab === 'logs') {
      const logModels = [...new Set(periodReqLogs.map(r => r.modelFamily || r.model).filter(Boolean))].slice(0, 6);
      bodyHtml = [
        '<div class="log-kpis">',
        '  <div class="log-kpi"><div class="log-kpi-top"><span>本时段调用</span><span class="log-kpi-pill">' + periodLabel + '</span></div><div class="log-kpi-val">' + b.requests.toLocaleString() + ' <span style="font-size:13px;font-weight:600;color:' + textMuted + ';">次</span></div><div class="log-kpi-sub">明细保留最近 ' + periodReqLogs.length + ' 条记录</div></div>',
        '  <div class="log-kpi"><div class="log-kpi-top"><span>估算总成本</span><span class="log-kpi-pill">API 计价</span></div><div class="log-kpi-val" style="color:' + textMain + ';">' + fmtMoney(b.costUsd) + '</div><div class="log-kpi-sub">缓存命中累计省 ' + fmtMoney(b.savedUsd) + '</div></div>',
        '  <div class="log-kpi"><div class="log-kpi-top"><span>平均输出速度</span><span class="log-kpi-pill">纯解码 tok/s</span></div><div class="log-kpi-val">' + (b.avgSpeed != null ? '≈' + b.avgSpeed + ' <span style="font-size:12.5px;font-weight:600;color:' + textMuted + ';">tok/s</span>' : '—') + '</div><div class="log-kpi-sub">流式加权 · 已过滤短步与 TTFT（输出 ' + fmtTok(b.output) + '）</div></div>',
        '  <div class="log-kpi"><div class="log-kpi-top"><span>平均首字 (TTFT)</span><span class="log-kpi-pill">P95 ' + (b.p95Ttft != null ? b.p95Ttft.toFixed(1) + 's' : '—') + '</span></div><div class="log-kpi-val">' + (b.avgTtft != null ? '≈' + b.avgTtft.toFixed(1) + 's' : '—') + '</div><div class="log-kpi-sub">从发出请求到首个 Token 返回</div></div>',
        '</div>',
        '<div class="sess-toolbar"><div class="sess-left"><input id="monLogSearch" class="search-inp" type="text" placeholder="搜索模型、会话标题、项目或供应商..." value="' + escHtml(monitorLogSearch) + '" /><div class="ws-pills" id="monLogModelPills"><button type="button" data-lm="all" class="ws-pill ' + (monitorLogModel === 'all' ? 'on' : '') + '">全部模型 ' + periodReqLogs.length + '</button>' +
          logModels.map(m => '<button type="button" data-lm="' + escHtml(m) + '" class="ws-pill ' + (monitorLogModel === m ? 'on' : '') + '">' + escHtml(m) + ' ' + periodReqLogs.filter(r => (r.modelFamily || r.model) === m).length + '</button>').join('') +
        '</div></div><div class="seg" id="monLogSort"><button type="button" data-ls="time" class="' + (monitorLogSort === 'time' ? 'on' : '') + '">最新时间</button><button type="button" data-ls="cost" class="' + (monitorLogSort === 'cost' ? 'on' : '') + '">成本最高</button><button type="button" data-ls="ttft" class="' + (monitorLogSort === 'ttft' ? 'on' : '') + '">首字最慢</button><button type="button" data-ls="speed" class="' + (monitorLogSort === 'speed' ? 'on' : '') + '">速度最快</button></div></div>',
        '<div class="log-card">' + buildRequestTableShell('monLogTbody', '') + '<div class="log-foot" id="monLogFoot"></div></div>',
      ].join('\n');
    } else if (monitorTab === 'insights') {
      const toolColors = ['#d1d9e6', '#93b7be', '#9bbca9', '#d4be98', '#b8b2cc', '#a3b8c2', '#c7bfb3', '#b0bec5', '#c5b4be', '#9aa7b8'];
      const maxTool = Math.max(1, ...topTools.map(t => t.count));
      const maxCmd = Math.max(1, ...topCommands.map(c => c.count));
      const maxSkill = Math.max(1, ...topSkills.map(s => s.count));
      const maxWs = Math.max(0.0001, ...byWorkspace.map(w => w.costUsd));
      bodyHtml = [
        '<div class="grid-2-eq">',
        '  <div class="card"><div class="card-hd"><h2>Token 构成（' + periodLabel + '）</h2><span class="hd-meta">合计 ' + fmtTok(b.tokens) + ' · ' + fmtUsd(b.costUsd) + '</span></div>' + renderDonutCardBody(tokenSegs, fmtTok(b.tokens), '总 Token') + '</div>',
        '  <div class="card"><div class="card-hd"><h2>耗时分布（' + periodLabel + '）</h2><span class="hd-meta">输出速率 ' + (b.avgSpeed ? b.avgSpeed + ' tok/s' : '—') + '</span></div>' + renderDonutCardBody(timeSegs, fmtDur(timings.totalSec), '活跃时长') + '</div>',
        '</div>',
        '<div class="grid-3">',
        '  <div class="card"><div class="card-hd"><h2>工具调用 TOP 10</h2><span class="hd-meta">' + b.toolCalls.toLocaleString('en-US') + ' 次</span></div>' +
            (topTools.length ? topTools.map((t, i) => '<div class="rank-row"><div class="rank-top"><div class="rank-lbl"><i class="dot" style="background:' + toolColors[i % toolColors.length] + '"></i><span>' + escHtml(t.name) + '</span></div><div class="rank-val"><span class="rank-sub">' + (t.durationSec > 0 ? fmtDur(t.durationSec) : '') + '</span><span>×' + t.count + '</span></div></div><div class="track"><div class="fill" style="width:' + Math.max(4, Math.round((t.count / maxTool) * 100)) + '%;background:' + silverBar + '"></div></div></div>').join('') : '<div style="color:' + textMuted + ';padding:20px 0;text-align:center;">该时段暂无工具调用</div>') +
        '  </div>',
        '  <div class="card"><div class="card-hd"><h2>命令执行 TOP 10</h2><span class="hd-meta">' + topCommands.reduce((a, c) => a + c.count, 0) + ' 次</span></div>' +
            (topCommands.length ? topCommands.map((c, i) => '<div class="rank-row"><div class="rank-top"><div class="rank-lbl"><i class="dot" style="background:' + toolColors[(i + 2) % toolColors.length] + '"></i><span>' + escHtml(c.name) + '</span></div><div class="rank-val"><span>×' + c.count + '</span></div></div><div class="track"><div class="fill" style="width:' + Math.max(4, Math.round((c.count / maxCmd) * 100)) + '%;background:' + silverBar + '"></div></div></div>').join('') : '<div style="color:' + textMuted + ';padding:20px 0;text-align:center;">该时段暂无终端命令记录</div>') +
        '  </div>',
        '  <div class="card"><div class="card-hd"><h2>' + (monitorCol3Mode === 'skills' ? '技能调用' : '项目分布') + '</h2><div class="mini-seg" id="monCol3Mode"><button type="button" data-c3="skills" class="' + (monitorCol3Mode === 'skills' ? 'on' : '') + '">技能</button><button type="button" data-c3="workspaces" class="' + (monitorCol3Mode === 'workspaces' ? 'on' : '') + '">项目</button></div></div>' +
            (monitorCol3Mode === 'skills'
              ? (topSkills.length ? topSkills.map((sk, i) => '<div class="rank-row"><div class="rank-top"><div class="rank-lbl"><i class="dot" style="background:' + toolColors[(i + 4) % toolColors.length] + '"></i><span>' + escHtml(sk.name) + '</span></div><div class="rank-val"><span class="rank-sub">' + (sk.lastUsedMs ? fmtRelTime(sk.lastUsedMs) : '') + '</span><span>×' + sk.count + '</span></div></div><div class="track"><div class="fill" style="width:' + Math.max(6, Math.round((sk.count / maxSkill) * 100)) + '%;background:' + silverBar + '"></div></div></div>').join('') : '<div style="color:' + textMuted + ';padding:20px 0;text-align:center;">该时段暂无技能加载记录</div>')
              : (byWorkspace.length ? byWorkspace.slice(0, 8).map((w, i) => '<div class="rank-row"><div class="rank-top"><div class="rank-lbl" style="font-family:inherit;"><i class="dot" style="background:' + toolColors[i % toolColors.length] + '"></i><span>' + escHtml(w.name) + '</span></div><div class="rank-val"><span class="rank-sub">' + w.sessions + ' 会话 · ' + fmtTok(w.tokens) + '</span><span class="m-usd">' + fmtUsd(w.costUsd) + '</span></div></div><div class="track"><div class="fill" style="width:' + Math.max(4, Math.round((w.costUsd / maxWs) * 100)) + '%"></div></div></div>').join('') : '<div style="color:' + textMuted + ';padding:20px 0;text-align:center;">暂无项目统计</div>')) +
        '  </div>',
        '</div>',
      ].join('\n');
    } else {
      const wsChips = byWorkspace.slice(0, 6);
      bodyHtml = [
        '<div class="sess-toolbar"><div class="sess-left"><input id="monSearch" class="search-inp" type="text" placeholder="搜索会话标题、项目或模型..." value="' + escHtml(monitorSearch) + '" /><div class="ws-pills" id="monWsPills"><button type="button" data-ws="all" class="ws-pill ' + (monitorWorkspace === 'all' ? 'on' : '') + '">全部 ' + allConvs.length + '</button>' +
          wsChips.map(w => '<button type="button" data-ws="' + escHtml(w.name) + '" class="ws-pill ' + (monitorWorkspace === w.name ? 'on' : '') + '">' + escHtml(w.name) + ' ' + w.sessions + '</button>').join('') +
        '</div></div><div class="seg" id="monSort"><button type="button" data-s="cost" class="' + (monitorSort === 'cost' ? 'on' : '') + '">按美元</button><button type="button" data-s="tokens" class="' + (monitorSort === 'tokens' ? 'on' : '') + '">按 Token</button><button type="button" data-s="recent" class="' + (monitorSort === 'recent' ? 'on' : '') + '">最近更新</button><button type="button" data-s="context" class="' + (monitorSort === 'context' ? 'on' : '') + '">当前上下文</button></div></div>',
        '<div class="sess-grid" id="monSessGrid"></div>',
      ].join('\n');
    }

    container.innerHTML = [
      '<div class="topbar">',
      '  <div class="title-wrap"><div class="logo-box">' + gaugeLogoSvg(20) + '</div><div><div class="title-h"><h1>Token 与费用监控台</h1></div><div class="subtitle">' + (dash?.scannedConversations || 0) + ' 个本地会话 · ' + periodLabel + '</div></div></div>',
      '  <div class="nav-tabs" id="monTabs">',
      '    <button type="button" data-t="overview" class="' + (monitorTab === 'overview' ? 'on' : '') + '">总览</button>',
      '    <button type="button" data-t="logs" class="' + (monitorTab === 'logs' ? 'on' : '') + '">调用明细 <span class="tab-cnt">' + periodReqLogs.length + '</span></button>',
      '    <button type="button" data-t="insights" class="' + (monitorTab === 'insights' ? 'on' : '') + '">工具与耗时</button>',
      '    <button type="button" data-t="sessions" class="' + (monitorTab === 'sessions' ? 'on' : '') + '">全部会话 <span class="tab-cnt">' + allConvs.length + '</span></button>',
      '  </div>',
      '  <div class="actions">',
      '    <div class="seg" id="monCurrency">',
      '      <button type="button" data-cur="cny" class="' + (activeCurrency() === 'cny' ? 'on' : '') + '">¥</button>',
      '      <button type="button" data-cur="usd" class="' + (activeCurrency() === 'usd' ? 'on' : '') + '">$</button>',
      '    </div>',
      '    <div class="seg" id="monPeriods" style="' + (monitorTab === 'sessions' ? 'opacity:0.45;pointer-events:none;' : '') + '">',
      '      <button type="button" data-p="today" class="' + (monitorPeriod === 'today' ? 'on' : '') + '">今日</button>',
      '      <button type="button" data-p="week" class="' + (monitorPeriod === 'week' ? 'on' : '') + '">近 7 天</button>',
      '      <button type="button" data-p="month" class="' + (monitorPeriod === 'month' ? 'on' : '') + '">近 30 天</button>',
      '      <button type="button" data-p="all" class="' + (monitorPeriod === 'all' ? 'on' : '') + '">全部</button>',
      '    </div>',
      '    <button type="button" class="act-btn" id="monRefresh">↻ 刷新</button>',
      '    <button type="button" class="act-btn" id="monClose">✕ 返回对话</button>',
      '  </div>',
      '</div>',
      bodyHtml,
    ].join('\n');

    for (const btn of container.querySelectorAll('#monTabs button')) {
      btn.onclick = () => { if (monitorTab !== btn.dataset.t) { monitorTab = btn.dataset.t; renderMonitorOverlay(true); } };
    }
    for (const btn of container.querySelectorAll('#monPeriods button')) {
      btn.onclick = () => { if (monitorPeriod !== btn.dataset.p) { monitorPeriod = btn.dataset.p; renderMonitorOverlay(true); } };
    }
    for (const btn of container.querySelectorAll('#monCurrency button')) {
      btn.onclick = () => {
        const nextCur = btn.dataset.cur === 'cny' ? 'cny' : 'usd';
        if (activeCurrency() !== nextCur) {
          config = { ...config, monitorCurrency: nextCur };
          void pushConfigPatch({ monitorCurrency: nextCur });
          renderMonitorOverlay(true);
          updateMonitorNavVisual();
        }
      };
    }
    container.querySelector('#monRefresh').onclick = async () => {
      const res = await invokeSidecar({ action: 'refreshDashboard' });
      if (res?.dashboard) telemetry = { ...telemetry, dashboard: res.dashboard };
      renderMonitorOverlay(true);
      updateMonitorNavVisual();
      showToast('已刷新用量统计');
    };
    container.querySelector('#monClose').onclick = closeMonitorOverlay;

    for (const btn of container.querySelectorAll('#monChartMode button')) {
      btn.onclick = () => { if (monitorChartMode !== btn.dataset.m) { monitorChartMode = btn.dataset.m; renderMonitorOverlay(true); } };
    }
    for (const btn of container.querySelectorAll('#monOvDonut button')) {
      btn.onclick = () => { if (monitorOverviewDonut !== btn.dataset.d) { monitorOverviewDonut = btn.dataset.d; renderMonitorOverlay(true); } };
    }
    for (const btn of container.querySelectorAll('#monHeatMode button')) {
      btn.onclick = () => { if (monitorHeatMode !== btn.dataset.h) { monitorHeatMode = btn.dataset.h; renderMonitorOverlay(true); } };
    }
    const heatInfoEl = container.querySelector('#monHeatInfo');
    for (const cell of container.querySelectorAll('.h-cell[data-day]')) {
      cell.onclick = () => {
        monitorSelectedDay = cell.dataset.day;
        for (const c of container.querySelectorAll('.h-cell.sel')) c.classList.remove('sel');
        cell.classList.add('sel');
        const d = heatmap.find(x => x.date === monitorSelectedDay);
        if (d && heatInfoEl) {
          heatInfoEl.innerHTML = '<b>' + d.date + '</b> · ' + moneyLabel() + ' <b>' + fmtMoney(d.costUsd) + '</b> · Token <b>' + fmtTok(d.tokens) + '</b> · ' + d.requests + ' 次调用 · ' + d.sessions + ' 个会话';
        }
      };
    }

    container.querySelector('#monOpenAllLogs')?.addEventListener('click', () => { monitorTab = 'logs'; renderMonitorOverlay(true); });
    if (monitorTab === 'overview') {
      for (const tr of container.querySelectorAll('table.log-tbl tbody tr[data-cid]')) {
        if (tr.dataset.cid) tr.onclick = () => openConversationById(tr.dataset.cid);
      }
    }

    if (monitorTab === 'logs') {
      const tbody = container.querySelector('#monLogTbody');
      const foot = container.querySelector('#monLogFoot');
      const renderLogRows = () => {
        if (!tbody) return;
        const q = monitorLogSearch.trim().toLowerCase();
        const filtered = periodReqLogs.filter(r => {
          if (monitorLogModel !== 'all' && (r.modelFamily || r.model) !== monitorLogModel) return false;
          if (!q) return true;
          return (r.model + ' ' + r.modelId + ' ' + r.provider + ' ' + r.app + ' ' + r.convTitle + ' ' + r.workspace).toLowerCase().includes(q);
        });
        const sorted = [...filtered].sort((a, b2) => {
          if (monitorLogSort === 'cost') return (b2.costUsd || 0) - (a.costUsd || 0);
          if (monitorLogSort === 'ttft') return (b2.ttft ?? -1) - (a.ttft ?? -1);
          if (monitorLogSort === 'speed') return (b2.speed ?? -1) - (a.speed ?? -1);
          return (b2.atMs - a.atMs) || ((b2.idx || 0) - (a.idx || 0));
        });
        const shown = sorted.slice(0, monitorLogLimit);
        tbody.innerHTML = buildRequestRowsHtml(shown);
        for (const tr of tbody.querySelectorAll('tr[data-cid]')) {
          if (tr.dataset.cid) tr.onclick = () => openConversationById(tr.dataset.cid);
        }
        if (foot) {
          const remain = Math.max(0, sorted.length - shown.length);
          foot.innerHTML = '<span>已显示 ' + shown.length + ' / ' + sorted.length + ' 条调用明细（点击任意行可跳转至对应会话）</span>' +
            (remain > 0 ? '<button type="button" class="act-btn" id="monLogMore" style="padding:4px 11px;font-size:11px;">加载更多（剩余 ' + remain + ' 条）</button>' : '<span>已展示全部匹配记录</span>');
          foot.querySelector('#monLogMore')?.addEventListener('click', () => { monitorLogLimit += 50; renderLogRows(); });
        }
      };
      renderLogRows();
      const logSearchEl = container.querySelector('#monLogSearch');
      if (logSearchEl) {
        logSearchEl.oninput = () => { monitorLogSearch = logSearchEl.value; monitorLogLimit = 50; renderLogRows(); };
      }
      for (const btn of container.querySelectorAll('#monLogModelPills button')) {
        btn.onclick = () => {
          monitorLogModel = btn.dataset.lm; monitorLogLimit = 50;
          for (const b2 of container.querySelectorAll('#monLogModelPills button')) b2.classList.toggle('on', b2 === btn);
          renderLogRows();
        };
      }
      for (const btn of container.querySelectorAll('#monLogSort button')) {
        btn.onclick = () => {
          monitorLogSort = btn.dataset.ls;
          for (const b2 of container.querySelectorAll('#monLogSort button')) b2.classList.toggle('on', b2 === btn);
          renderLogRows();
        };
      }
    }

    for (const btn of container.querySelectorAll('#monCol3Mode button')) {
      btn.onclick = () => { if (monitorCol3Mode !== btn.dataset.c3) { monitorCol3Mode = btn.dataset.c3; renderMonitorOverlay(true); } };
    }

    if (monitorTab === 'sessions') {
      const grid = container.querySelector('#monSessGrid');
      const renderSessionCards = () => {
        if (!grid) return;
        const q = monitorSearch.trim().toLowerCase();
        const filtered = allConvs.filter(c => {
          if (monitorWorkspace !== 'all' && c.workspace !== monitorWorkspace) return false;
          if (!q) return true;
          return (c.title + ' ' + c.workspace + ' ' + c.model + ' ' + c.id).toLowerCase().includes(q);
        });
        const sorted = [...filtered].sort((a, c2) => {
          if (monitorSort === 'tokens') return c2.tokens - a.tokens;
          if (monitorSort === 'recent') return (c2.lastUpdatedMs || 0) - (a.lastUpdatedMs || 0);
          if (monitorSort === 'context') return (c2.contextPct || 0) - (a.contextPct || 0);
          return c2.costUsd - a.costUsd;
        });
        if (!sorted.length) {
          grid.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;color:' + textMuted + ';padding:28px;">没有匹配的会话记录</div>';
          return;
        }
        grid.innerHTML = sorted.map(c => (
          '<div class="sess-card" data-cid="' + escHtml(c.id) + '" title="点击跳转到该会话">' +
          '  <div class="sess-head"><div class="sess-title">' + escHtml(c.title) + '</div><div class="sess-time">' + fmtRelTime(c.lastUpdatedMs) + '</div></div>' +
          '  <div class="sess-tags"><span class="s-tag">' + escHtml(c.workspace || '全局对话') + '</span><span class="s-tag" style="display:inline-flex;align-items:center;gap:4px;"><i class="dot" style="width:6px;height:6px;background:' + modelAccentColor(c.model) + '"></i>' + escHtml(c.model) + '</span></div>' +
          '  <div class="sess-body">' + buildContextRingSvg(c.contextPct, fmtTok(c.usedContext), trackBg, textMain, textMuted) +
          '    <div class="sess-metrics">' +
          '      <div class="sm-row"><span class="sm-k">' + moneyLabel() + '</span><span class="sm-usd">' + fmtMoney(c.costUsd) + '</span></div>' +
          '      <div class="sm-row"><span class="sm-k">总 Token</span><span class="sm-v">' + fmtTok(c.tokens) + '</span></div>' +
          '      <div class="sm-row"><span class="sm-k">轮次 / 工具</span><span class="sm-v">' + (c.turns || 0) + ' 轮 · ' + (c.toolCalls || 0) + ' 工具</span></div>' +
          '      <div class="sm-row"><span class="sm-k">活跃时长</span><span class="sm-v">' + fmtDur(c.activeSec) + '</span></div>' +
          '    </div>' +
          '  </div>' +
          '</div>'
        )).join('');
        for (const card of grid.querySelectorAll('.sess-card[data-cid]')) {
          card.onclick = () => openConversationById(card.dataset.cid);
        }
      };
      renderSessionCards();
      const searchEl = container.querySelector('#monSearch');
      if (searchEl) searchEl.oninput = () => { monitorSearch = searchEl.value; renderSessionCards(); };
      for (const btn of container.querySelectorAll('#monWsPills button')) {
        btn.onclick = () => {
          monitorWorkspace = btn.dataset.ws;
          for (const b2 of container.querySelectorAll('#monWsPills button')) b2.classList.toggle('on', b2 === btn);
          renderSessionCards();
        };
      }
      for (const btn of container.querySelectorAll('#monSort button')) {
        btn.onclick = () => {
          monitorSort = btn.dataset.s;
          for (const b2 of container.querySelectorAll('#monSort button')) b2.classList.toggle('on', b2 === btn);
          renderSessionCards();
        };
      }
    }
  };

  const openMonitorOverlay = () => {
    if (monitorOpen) return;
    closePopover();
    monitorOpen = true;
    document.documentElement.setAttribute('data-agy-vt-monitor-open', '1');
    void invokeSidecar({ action: 'refreshDashboard' }).then(res => {
      if (res?.dashboard) {
        telemetry = { ...telemetry, dashboard: res.dashboard };
        if (monitorOpen) renderMonitorOverlay(true);
        updateMonitorNavVisual();
      }
    });
    renderMonitorOverlay(true);
    updateMonitorNavVisual();
    document.addEventListener('keydown', onMonitorKeyDown, true);
  };

  const toggleMonitorOverlay = () => {
    if (monitorOpen) closeMonitorOverlay();
    else openMonitorOverlay();
  };

  const syncMonitorNav = () => {
    if (disposed || config.monitorEnabled === false) {
      monitorNavBtn?.remove();
      monitorNavBtn = null;
      if (monitorOpen) closeMonitorOverlay();
      return;
    }
    const autoBtn = document.querySelector('button[data-testid="automations-button"]');
    const navParent = autoBtn?.parentElement;
    if (!navParent) return;
    if (!monitorNavBtn || !monitorNavBtn.isConnected || monitorNavBtn.parentElement !== navParent) {
      monitorNavBtn?.remove();
      monitorNavBtn = document.createElement('button');
      monitorNavBtn.id = MONITOR_NAV_ID;
      monitorNavBtn.type = 'button';
      monitorNavBtn.className = 'agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer flex-grow w-full justify-between font-normal min-w-0 gap-1.5 px-2 rounded-lg py-1.5 bg-transparent text-secondary-foreground hover:bg-sidebar-muted hover:text-foreground';
      monitorNavBtn.innerHTML =
        '<span style="display:inline-flex;align-items:center;gap:8px;min-width:0;overflow:hidden;">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:0.9;"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/></svg>' +
          '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">监控台</span>' +
        '</span>' +
        '<span class="agy-vt-mon-badge" style="display:none;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;flex-shrink:0;"></span>';
      monitorNavBtn.onclick = ev => {
        ev.preventDefault();
        ev.stopPropagation();
        toggleMonitorOverlay();
      };
      navParent.appendChild(monitorNavBtn);
    }
    updateMonitorNavVisual();
  };

  const cleanupMonitor = () => {
    window.removeEventListener('click', onSidebarOtherClick, true);
    closeMonitorOverlay();
    monitorNavBtn?.remove();
    monitorNavBtn = null;
  };
`;
