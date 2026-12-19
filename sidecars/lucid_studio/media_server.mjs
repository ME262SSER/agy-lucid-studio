import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { detectMediaKind, getDefaultMediaDir, normalizeMediaPathInput } from './config.mjs';

const execFileAsync = promisify(execFile);
const MAX_UPLOAD_BYTES = 512 * 1024 * 1024;
const MAX_JSON_BYTES = 1024 * 1024;

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range, X-File-Name',
    'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    ...extra,
  };
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, corsHeaders({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
  }));
  res.end(body);
}

function sanitizeUploadFileName(rawName) {
  let decoded = '';
  try {
    decoded = decodeURIComponent(String(rawName || ''));
  } catch {
    decoded = String(rawName || '');
  }
  const base = path.basename(decoded).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return base || `wallpaper-${Date.now()}.mp4`;
}

export function resolveSafeLibraryFile(mediaDir, rawFileName) {
  if (typeof rawFileName !== 'string' || !rawFileName || rawFileName.includes('\0')) return null;
  if (rawFileName.includes('/') || rawFileName.includes('\\') || rawFileName.includes('..')) return null;
  if (path.basename(rawFileName) !== rawFileName) return null;
  const baseDir = path.resolve(mediaDir);
  const resolved = path.resolve(baseDir, rawFileName);
  if (path.dirname(resolved) !== baseDir) return null;
  return resolved;
}

export function pathsEqual(a, b) {
  if (!a || !b) return false;
  const na = path.resolve(a);
  const nb = path.resolve(b);
  return process.platform === 'win32' ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

export function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return { invalid: true };
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return { invalid: true };

  let start;
  let end;
  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? totalSize - 1 : Math.min(totalSize - 1, Number(rawEnd));
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || start > end) {
    return { invalid: true };
  }
  return { start, end };
}

export async function probeMedia(filePath) {
  const normalized = normalizeMediaPathInput(filePath);
  if (!normalized) {
    return { exists: false, isSupported: false, mediaType: 'none', mimeType: '', fileName: '', filePath: '', sizeBytes: 0, mtimeMs: 0 };
  }
  const ext = path.extname(normalized).toLowerCase();
  const kind = detectMediaKind(ext);
  const fileName = path.basename(normalized);
  try {
    const stat = await fs.promises.stat(normalized);
    if (!stat.isFile()) {
      return { exists: false, isSupported: Boolean(kind), mediaType: kind ? kind.mediaType : 'none', mimeType: kind ? kind.mimeType : '', fileName, filePath: normalized, sizeBytes: 0, mtimeMs: 0 };
    }
    return {
      exists: true,
      isSupported: Boolean(kind),
      mediaType: kind ? kind.mediaType : 'none',
      mimeType: kind ? kind.mimeType : 'application/octet-stream',
      fileName,
      filePath: normalized,
      sizeBytes: stat.size,
      mtimeMs: Math.round(stat.mtimeMs),
    };
  } catch {
    return { exists: false, isSupported: Boolean(kind), mediaType: kind ? kind.mediaType : 'none', mimeType: kind ? kind.mimeType : '', fileName, filePath: normalized, sizeBytes: 0, mtimeMs: 0 };
  }
}

async function serveMediaFile(req, res, targetFilePath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, corsHeaders({ Allow: 'GET, HEAD, OPTIONS' }));
    res.end();
    return;
  }
  const info = await probeMedia(targetFilePath);
  if (!info.exists || !info.isSupported) {
    res.writeHead(404, corsHeaders({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }));
    res.end('Wallpaper media not found or unsupported format');
    return;
  }

  const totalSize = info.sizeBytes;
  const baseHeaders = corsHeaders({
    'Content-Type': info.mimeType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  });

  if (totalSize === 0) {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': '0' });
    res.end();
    return;
  }

  const parsedRange = parseByteRange(req.headers.range, totalSize);
  if (parsedRange?.invalid) {
    res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${totalSize}`, 'Content-Length': '0' });
    res.end();
    return;
  }

  if (parsedRange) {
    const { start, end } = parsedRange;
    const chunkLength = end - start + 1;
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': String(chunkLength),
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(targetFilePath, { start, end });
    res.on('close', () => stream.destroy());
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500, corsHeaders());
      res.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.writeHead(200, { ...baseHeaders, 'Content-Length': String(totalSize) });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(targetFilePath);
  res.on('close', () => stream.destroy());
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, corsHeaders());
    res.destroy();
  });
  stream.pipe(res);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let done = false;
    req.on('data', chunk => {
      if (done) return;
      total += chunk.length;
      if (total > MAX_JSON_BYTES) {
        done = true;
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      if (!chunks.length) return resolve({});
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', err => {
      if (!done) {
        done = true;
        reject(err);
      }
    });
  });
}

function makeUniquePath(mediaDir, safeName) {
  const parsed = path.parse(safeName);
  let candidate = path.join(mediaDir, safeName);
  let idx = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(mediaDir, `${parsed.name}-${idx}${parsed.ext}`);
    idx++;
  }
  return candidate;
}

export async function detectFfmpeg() {
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

export async function transcodeVideoTo1080p30(srcPath, mediaDir) {
  const hasFfmpeg = await detectFfmpeg();
  if (!hasFfmpeg) {
    return { ok: false, ffmpegAvailable: false, error: '未检测到系统 ffmpeg（仅支持直接播放）' };
  }
  const cleanSrc = normalizeMediaPathInput(srcPath);
  const info = await probeMedia(cleanSrc);
  if (!info.exists || info.mediaType !== 'video') {
    return { ok: false, ffmpegAvailable: true, error: '当前选中文件不存在或不是视频文件' };
  }
  await fs.promises.mkdir(mediaDir, { recursive: true });
  const parsed = path.parse(cleanSrc);
  const cleanBase = parsed.name.replace(/-1080p30$/i, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-|-$/g, '') || 'wallpaper';
  const outPath = makeUniquePath(mediaDir, `${cleanBase}-1080p30.mp4`);
  await execFileAsync('ffmpeg', [
    '-y',
    '-i', cleanSrc,
    '-vf', 'scale=1920:-2:flags=lanczos,fps=30',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '22',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-an',
    outPath,
  ], { timeout: 300_000, windowsHide: true });
  return { ok: true, ffmpegAvailable: true, filePath: outPath };
}

export async function startMediaServer({
  mediaDir = getDefaultMediaDir(),
  onLibraryChanged = null,
} = {}) {
  const absMediaDir = path.resolve(mediaDir);
  await fs.promises.mkdir(absMediaDir, { recursive: true });
  const token = randomBytes(16).toString('hex');
  const tokenBuf = Buffer.from(token, 'utf8');
  let port = 0;

  const isAuthorized = reqUrl => {
    const provided = String(reqUrl.searchParams.get('token') || '');
    const pBuf = Buffer.from(provided, 'utf8');
    if (pBuf.length !== tokenBuf.length) return false;
    return timingSafeEqual(pBuf, tokenBuf);
  };

  const baseUrl = () => (port ? `http://127.0.0.1:${port}` : '');

  const buildLibraryItemUrl = (fileName, mtimeMs) => {
    if (!port) return '';
    return `http://127.0.0.1:${port}/media/${encodeURIComponent(fileName)}?token=${encodeURIComponent(token)}&t=${mtimeMs}`;
  };

  const buildMediaUrlForPath = async rawPath => {
    const info = await probeMedia(rawPath);
    if (!info.exists || !info.isSupported || !port) return { ...info, mediaUrl: '' };
    if (pathsEqual(path.dirname(info.filePath), absMediaDir)) {
      return { ...info, mediaUrl: buildLibraryItemUrl(info.fileName, info.mtimeMs) };
    }
    return {
      ...info,
      mediaUrl: `http://127.0.0.1:${port}/file?path=${encodeURIComponent(info.filePath)}&token=${encodeURIComponent(token)}&t=${info.mtimeMs}`,
    };
  };

  const listLibrary = async (activeMediaPath = '') => {
    let entries = [];
    try {
      entries = await fs.promises.readdir(absMediaDir, { withFileTypes: true });
    } catch (err) {
      if (err?.code === 'ENOENT') return [];
      throw err;
    }
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const kind = detectMediaKind(path.extname(entry.name));
      if (!kind) continue;
      const filePath = path.join(absMediaDir, entry.name);
      try {
        const stat = await fs.promises.stat(filePath);
        if (!stat.isFile()) continue;
        const mtimeMs = Math.round(stat.mtimeMs);
        items.push({
          fileName: entry.name,
          filePath,
          mediaType: kind.mediaType,
          mimeType: kind.mimeType,
          sizeBytes: stat.size,
          mtimeMs,
          active: pathsEqual(filePath, activeMediaPath),
          mediaUrl: buildLibraryItemUrl(entry.name, mtimeMs),
        });
      } catch {
        // skip unreadable file
      }
    }
    items.sort((a, b) => b.mtimeMs - a.mtimeMs || a.fileName.localeCompare(b.fileName));
    return items;
  };

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    let reqUrl;
    try {
      reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { ok: false, error: 'Bad URL' });
      return;
    }

    if (!isAuthorized(reqUrl)) {
      sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return;
    }

    const pathname = reqUrl.pathname;

    if (pathname.startsWith('/media/')) {
      let rawName = '';
      try {
        rawName = decodeURIComponent(pathname.slice('/media/'.length));
      } catch {
        sendJson(res, 400, { ok: false, error: 'Invalid filename encoding' });
        return;
      }
      const target = resolveSafeLibraryFile(absMediaDir, rawName);
      if (!target) {
        sendJson(res, 400, { ok: false, error: 'Invalid media file name' });
        return;
      }
      await serveMediaFile(req, res, target);
      return;
    }

    if (pathname === '/file' && (req.method === 'GET' || req.method === 'HEAD')) {
      const rawPath = reqUrl.searchParams.get('path') || '';
      const cleanPath = normalizeMediaPathInput(rawPath);
      const kind = detectMediaKind(path.extname(cleanPath));
      if (!cleanPath || !kind) {
        sendJson(res, 400, { ok: false, error: 'Unsupported file path' });
        return;
      }
      await serveMediaFile(req, res, cleanPath);
      return;
    }

    if (pathname === '/library' && req.method === 'GET') {
      const activePath = reqUrl.searchParams.get('active') || '';
      const library = await listLibrary(activePath);
      sendJson(res, 200, { ok: true, library });
      return;
    }

    if (pathname === '/upload' && req.method === 'POST') {
      const rawName = reqUrl.searchParams.get('name') || req.headers['x-file-name'] || 'wallpaper.mp4';
      const safeName = sanitizeUploadFileName(rawName);
      const kind = detectMediaKind(path.extname(safeName));
      if (!kind) {
        sendJson(res, 400, { ok: false, error: `不支持的格式：${path.extname(safeName) || '(无)'}` });
        return;
      }
      await fs.promises.mkdir(absMediaDir, { recursive: true });
      const targetPath = makeUniquePath(absMediaDir, safeName);
      const tempPath = `${targetPath}.part-${Date.now()}`;
      try {
        await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(tempPath);
          let received = 0;
          let settled = false;
          const fail = err => {
            if (settled) return;
            settled = true;
            req.destroy();
            ws.destroy();
            reject(err);
          };
          req.on('data', chunk => {
            received += chunk.length;
            if (received > MAX_UPLOAD_BYTES) {
              fail(Object.assign(new Error('文件超过 512 MB 限制'), { statusCode: 413 }));
              return;
            }
            if (!ws.write(chunk)) req.pause();
          });
          ws.on('drain', () => req.resume());
          ws.on('error', fail);
          req.on('error', fail);
          req.on('end', () => {
            if (settled) return;
            if (received === 0) {
              fail(Object.assign(new Error('空文件无法导入'), { statusCode: 400 }));
              return;
            }
            ws.end(() => {
              if (!settled) {
                settled = true;
                resolve();
              }
            });
          });
        });
        await fs.promises.rename(tempPath, targetPath);
        const item = await buildMediaUrlForPath(targetPath);
        const library = await listLibrary(targetPath);
        await onLibraryChanged?.({ action: 'upload', item, library });
        sendJson(res, 200, { ok: true, item, library });
      } catch (err) {
        await fs.promises.rm(tempPath, { force: true }).catch(() => {});
        sendJson(res, Number(err?.statusCode) || 500, { ok: false, error: err?.message || '上传失败' });
      }
      return;
    }

    if (pathname.startsWith('/library/') && req.method === 'DELETE') {
      let rawName = '';
      try {
        rawName = decodeURIComponent(pathname.slice('/library/'.length));
      } catch {
        sendJson(res, 400, { ok: false, error: 'Invalid filename encoding' });
        return;
      }
      const target = resolveSafeLibraryFile(absMediaDir, rawName);
      if (!target) {
        sendJson(res, 400, { ok: false, error: 'Invalid media file name' });
        return;
      }
      try {
        await fs.promises.rm(target, { force: true });
        const library = await listLibrary('');
        await onLibraryChanged?.({ action: 'delete', deletedPath: target, library });
        sendJson(res, 200, { ok: true, deletedPath: target, library });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err?.message || '删除失败' });
      }
      return;
    }

    if (pathname === '/transcode' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = await transcodeVideoTo1080p30(body?.mediaPath || '', absMediaDir);
        if (!result.ok) {
          sendJson(res, result.ffmpegAvailable === false ? 200 : 400, result);
          return;
        }
        const item = await buildMediaUrlForPath(result.filePath);
        const library = await listLibrary(result.filePath);
        await onLibraryChanged?.({ action: 'transcode', item, library });
        sendJson(res, 200, { ...result, item, library });
      } catch (err) {
        sendJson(res, err?.statusCode || 500, { ok: false, error: err?.message || '转码失败' });
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      port = addr && typeof addr === 'object' ? addr.port : 0;
      server.off('error', reject);
      resolve();
    });
  });

  return {
    get port() { return port; },
    get token() { return token; },
    get baseUrl() { return baseUrl(); },
    mediaDir: absMediaDir,
    listLibrary,
    buildMediaUrlForPath,
    close: () => new Promise(resolve => {
      try { server.close(() => resolve()); } catch { resolve(); }
    }),
  };
}
