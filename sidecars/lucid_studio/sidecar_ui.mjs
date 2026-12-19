export function createSidecarHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>AGY Lucid Studio</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 14px;
      font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      background: #0f172a;
      color: #f1f5f9;
    }
    @media (prefers-color-scheme: light) {
      body { background: #f8fafc; color: #0f172a; }
      .card { background: #ffffff !important; border-color: rgba(15,23,42,0.10) !important; }
      .btn { background: rgba(15,23,42,0.05) !important; color: #0f172a !important; border-color: rgba(15,23,42,0.12) !important; }
      .muted { color: #64748b !important; }
    }
    .hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
    h1 { margin: 0; font-size: 16px; }
    .badge { font-size: 11px; padding: 3px 8px; border-radius: 999px; background: rgba(56,189,248,0.18); color: #38bdf8; }
    .badge.err { background: rgba(248,113,113,0.18); color: #f87171; }
    .card { padding: 12px; border-radius: 12px; background: rgba(30,41,59,0.72); border: 1px solid rgba(255,255,255,0.10); margin-bottom: 12px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; }
    .muted { font-size: 11.5px; color: #94a3b8; }
    .gal { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
    .thumb { border-radius: 9px; overflow: hidden; border: 1.5px solid rgba(148,163,184,0.25); cursor: pointer; position: relative; }
    .thumb.on { border-color: #38bdf8; }
    .thumb video, .thumb img { width: 100%; aspect-ratio: 16/9; object-fit: cover; display: block; }
    .thumb-lbl { font-size: 11px; padding: 4px 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .btn { border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06); color: #f1f5f9; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; }
    .btn.pri { background: rgba(37,99,235,0.28); border-color: rgba(56,189,248,0.5); }
    .sl { margin-top: 8px; }
    .sl-hd { display: flex; justify-content: space-between; font-size: 12px; }
    input[type=range] { width: 100%; accent-color: #38bdf8; }
  </style>
</head>
<body>
  <div class="hd">
    <h1>AGY Lucid Studio</h1>
    <span class="badge" id="cdpBadge">检测中...</span>
  </div>
  <div class="card">
    <div class="row"><span>启用动态背景</span><input type="checkbox" id="enabled" /></div>
    <div class="row"><span>启用 SVG 液态玻璃折射</span><input type="checkbox" id="liquidGlass" /></div>
    <div class="row"><span>左下角状态卡（上下文 / 速率 / 配额）</span><input type="checkbox" id="dockEnabled" /></div>
    <div class="row"><span>左侧「监控台」入口</span><input type="checkbox" id="monitorEnabled" /></div>
    <div class="row"><span>定格背景视频</span><input type="checkbox" id="videoPaused" /></div>
    <div class="row"><span>静音播放</span><input type="checkbox" id="muted" /></div>
    <div class="btns">
      <button class="btn pri" id="openMonitorBtn">打开全屏监控台</button>
      <button class="btn pri" id="openNativeBtn">打开原生设置「Lucid Studio」页</button>
      <button class="btn" id="resetBtn">恢复默认视觉参数</button>
    </div>
  </div>
  <div class="card">
    <div class="row"><b>壁纸库</b><span class="muted" id="libCount">0 项</span></div>
    <div class="btns">
      <button class="btn" id="pickBtn">导入视频/图片</button>
      <button class="btn" id="nextBtn">下一张</button>
      <button class="btn" id="randBtn">随机</button>
    </div>
    <input type="file" id="fileInp" multiple accept=".mp4,.webm,.mov,.m4v,.png,.jpg,.jpeg,.webp,.gif,.avif" style="display:none;" />
    <div class="gal" id="gal"></div>
  </div>
  <div class="card">
    <b>质感微调</b>
    <div id="sliders"></div>
  </div>
  <script src="/app.js"></script>
</body>
</html>`;
}

export function createSidecarScript() {
  return `(() => {
  let state = null;
  const SLIDERS = [
    ['dimOpacity', '画布压暗', 0, 0.85, 0.01, v => Math.round(v * 100) + '%'],
    ['sidebarOpacity', '左侧栏不透明度', 0.04, 0.92, 0.01, v => Math.round(v * 100) + '%'],
    ['composerOpacity', '输入框不透明度', 0.04, 0.92, 0.01, v => Math.round(v * 100) + '%'],
    ['cardOpacity', '回复卡片不透明度', 0.04, 0.90, 0.01, v => Math.round(v * 100) + '%'],
    ['bubbleOpacity', '气泡不透明度', 0.04, 0.92, 0.01, v => Math.round(v * 100) + '%'],
    ['blurPx', '毛玻璃模糊', 0, 32, 1, v => Math.round(v) + ' px'],
    ['borderRadiusPx', '悬浮圆角', 8, 28, 1, v => Math.round(v) + ' px'],
    ['refractionStrength', '液态边缘折射', 0, 40, 1, v => Math.round(v)],
    ['specularIntensity', '镜面高光', 0, 1, 0.01, v => Number(v).toFixed(2)],
    ['brightness', '画面亮度', 0.30, 1.80, 0.01, v => Number(v).toFixed(2)],
    ['contrast', '画面对比度', 0.50, 1.80, 0.01, v => Number(v).toFixed(2)],
    ['saturate', '画面饱和度', 0.00, 2.00, 0.01, v => Number(v).toFixed(2)],
    ['playbackRate', '视频倍速', 0.25, 2.0, 0.05, v => Number(v).toFixed(2) + 'x'],
  ];

  async function api(path, body) {
    const res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return res.json();
  }

  function render() {
    if (!state) return;
    const cfg = state.config || {};
    const badge = document.getElementById('cdpBadge');
    if (state.cdpState === 'ok' && state.attachedCount > 0) {
      badge.textContent = '已挂载 (' + state.attachedCount + ' 窗口)';
      badge.className = 'badge';
    } else if (state.cdpState === 'missing') {
      badge.textContent = '需带 --remote-debugging-port=0 启动';
      badge.className = 'badge err';
    } else {
      badge.textContent = state.cdpState || '等待连接';
      badge.className = 'badge';
    }

    for (const id of ['enabled', 'liquidGlass', 'dockEnabled', 'monitorEnabled', 'videoPaused', 'muted']) {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(cfg[id]);
    }

    const lib = Array.isArray(state.library) ? state.library : [];
    document.getElementById('libCount').textContent = lib.length + ' 项';
    const gal = document.getElementById('gal');
    gal.innerHTML = lib.map((item, idx) => {
      const media = item.mediaType === 'video'
        ? '<video src="' + item.mediaUrl + '" muted loop playsinline preload="metadata"></video>'
        : '<img src="' + item.mediaUrl + '" loading="lazy" />';
      return '<div class="thumb' + (item.active ? ' on' : '') + '" data-idx="' + idx + '">' + media + '<div class="thumb-lbl">' + item.fileName + '</div></div>';
    }).join('');
    for (const card of gal.querySelectorAll('.thumb[data-idx]')) {
      card.onclick = async () => {
        const item = lib[Number(card.dataset.idx)];
        if (item?.filePath) {
          state = await api('/api/config', { mediaPath: item.filePath, enabled: true });
          render();
        }
      };
    }

    const slWrap = document.getElementById('sliders');
    slWrap.innerHTML = SLIDERS.map(([key, label, min, max, step, fmt]) => {
      const val = cfg[key] ?? min;
      return '<div class="sl"><div class="sl-hd"><span>' + label + '</span><b id="sv_' + key + '">' + fmt(val) + '</b></div><input type="range" id="sr_' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" /></div>';
    }).join('');
    for (const [key, , , , , fmt] of SLIDERS) {
      const inp = document.getElementById('sr_' + key);
      const valEl = document.getElementById('sv_' + key);
      inp.oninput = () => { valEl.textContent = fmt(Number(inp.value)); };
      inp.onchange = async () => {
        state = await api('/api/config', { [key]: Number(inp.value) });
        render();
      };
    }
  }

  for (const id of ['enabled', 'liquidGlass', 'dockEnabled', 'monitorEnabled', 'videoPaused', 'muted']) {
    document.getElementById(id).onchange = async ev => {
      state = await api('/api/config', { [id]: ev.target.checked });
      render();
    };
  }
  document.getElementById('nextBtn').onclick = async () => { state = await api('/api/wallpaper/next', {}); render(); };
  document.getElementById('randBtn').onclick = async () => { state = await api('/api/wallpaper/random', {}); render(); };
  document.getElementById('resetBtn').onclick = async () => { state = await api('/api/reset', {}); render(); };
  document.getElementById('openMonitorBtn').onclick = async () => { await api('/api/open-monitor', {}); };
  document.getElementById('openNativeBtn').onclick = async () => { await api('/api/open-settings', {}); };

  const fileInp = document.getElementById('fileInp');
  document.getElementById('pickBtn').onclick = () => fileInp.click();
  fileInp.onchange = async () => {
    if (!fileInp.files?.length || !state?.mediaBaseUrl || !state?.mediaToken) return;
    for (const f of fileInp.files) {
      const r = await fetch(state.mediaBaseUrl + '/upload?name=' + encodeURIComponent(f.name) + '&token=' + encodeURIComponent(state.mediaToken), {
        method: 'POST',
        headers: { 'Content-Type': f.type || 'application/octet-stream' },
        body: f,
      });
      const d = await r.json();
      if (d?.ok && d.item?.filePath) {
        await api('/api/config', { mediaPath: d.item.filePath, enabled: true });
      }
    }
    fileInp.value = '';
    state = await api('/api/state', {});
    render();
  };

  async function refresh() {
    if (document.activeElement && document.activeElement.type === 'range') return;
    state = await api('/api/state', {});
    render();
  }
  void refresh();
  setInterval(() => { void refresh(); }, 4000);
})();`;
}
