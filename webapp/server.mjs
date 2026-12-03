// Local web server for Lemo-Opuscar Trạm AI-inspired Vietnamese studio (127.0.0.1:4173)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PORT = Number(process.env.OPUSCAR_PORT || 4173);
const BIND = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.srt': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.wasm': 'application/wasm',
};

const CAT_VI = {
  'Edit & Documentary': { vi: 'Dựng Phim & Tư Liệu', desc: 'Cắt dựng từ footage thật, dòng thời gian, bản tin nhanh và phóng sự điều tra.' },
  'Painting & Illustration': { vi: 'Hội Họa & Minh Họa', desc: 'Sơn dầu dày nét, màu nước loang giấy, sáp màu, bút sắt và chì màu khoa học.' },
  'Sketch & Board': { vi: 'Phác Thảo & Bảng Giảng', desc: 'Bảng trắng vẽ tay, bảng phấn, sketchnote trực quan và nhân vật que.' },
  'Traditional Crafts': { vi: 'Thủ Công Truyền Thống', desc: 'Thủy mặc, múa rối bóng, tranh khắc gỗ Ukiyo-e, cắt giấy đèn lồng và kính màu.' },
  'Print & Printmaking': { vi: 'In Ấn & Tranh Khắc', desc: 'In Risograph, chấm Halftone, khắc gỗ, khắc đồng cổ điển và nghệ thuật Pop Art.' },
  'Graphic & Type': { vi: 'Đồ Họa & Chữ Động', desc: 'Bố cục Thụy Sĩ, Art Deco, Bauhaus, chữ flash-cut nhịp nhanh và hoạt hình tối giản.' },
  'Line Diagrams': { vi: 'Sơ Đồ Nét & Kỹ Thuật', desc: 'Bản vẽ kỹ thuật Blueprint, isometric, tháo rời sản phẩm 3D và dây chuyền cơ khí.' },
  'Cartoons': { vi: 'Hoạt Hình & Truyện Tranh', desc: 'Hoạt hình cổ điển 1930s, anime thập niên 80, sitcom viễn tưởng và khung truyện Manga.' },
  'Games': { vi: 'Trò Chơi Điện Tử', desc: 'Pixel RPG 16-bit hoài cổ, HD-2D có chiều sâu, microgame tiết tấu nhanh.' },
  'Film & Tape': { vi: 'Phim Nhựa & Băng Từ', desc: 'Màn hình CRT ASCII, phim câm 1920s, băng VHS Backrooms và phơi sáng kép.' },
  'Screens & Interfaces': { vi: 'Màn Hình & Giao Diện', desc: 'Keynote công nghệ tối giản, Hologram HUD, bảng tính sống và điểm ảnh 1-bit.' },
  'Light & Lines': { vi: 'Ánh Sáng & Đường Nét', desc: 'Mạch điện phát sáng, điểm sáng đom đóm, dòng chảy trường gió, sóng dao động và đèn neon.' },
  '3D & Miniature': { vi: '3D & Mô Hình Thu Nhỏ', desc: 'Đồ chơi xếp hình, sách nổi pop-up, hiệu ứng Tilt-Shift, đảo Low-poly và kính trong.' },
  'Instruments & Evidence': { vi: 'Thiết Bị & Thực Chứng', desc: 'Bản đồ vệ tinh, quét LiDAR, kính hiển vi, X-quang an ninh, radar và camera nhiệt.' },
  'Data & Maps': { vi: 'Dữ Liệu & Bản Đồ', desc: 'Kể chuyện dữ liệu, mô hình trắng chiếu sáng, bản đồ tàu điện, bản đồ 3D và mô phỏng.' },
};

const VALID_PRESETS = new Set(['explainer', 'tiktok', 'news', 'documentary', 'storytelling', 'tech']);

function safeResolve(baseDir, relPath) {
  const clean = relPath.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, clean);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function sendText(res, status, msg) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(msg);
}

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) return sendText(res, 404, 'Not found');
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (m) {
        const size = st.size;
        const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
        const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        if (start >= size || start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${size}` });
          return res.end();
        }
        res.writeHead(206, {
          'Content-Type': mime,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': end - start + 1,
          'Accept-Ranges': 'bytes',
        });
        return fs.createReadStream(filePath, { start, end }).pipe(res);
      }
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': st.size,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function loadCatalog() {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'styleboard', 'catalog.json'), 'utf8'));
  const filmsRepo = JSON.parse(fs.readFileSync(path.join(ROOT, 'styleboard', 'films_repo.json'), 'utf8'));
  const localWebDir = path.join(ROOT, '.release', 'web');
  const styles = catalog.map((item) => {
    const slug = item.slug;
    const styleDir = path.join(ROOT, 'styles', slug);
    let styleJson = {};
    try {
      styleJson = JSON.parse(fs.readFileSync(path.join(styleDir, 'style.json'), 'utf8'));
    } catch {}
    const hasHtmlDemo = fs.existsSync(path.join(styleDir, 'demo', 'index.html'));
    const hasLocalMp4 = fs.existsSync(path.join(localWebDir, `${slug}.mp4`));
    const viMeta = CAT_VI[item.cat_en] || { vi: item.cat_en, desc: '' };
    const filmMeta = filmsRepo.films[slug] || null;
    return {
      ...item,
      cat_vi: viMeta.vi,
      cat_desc_vi: viMeta.desc,
      needs: styleJson.needs || item.needs || [],
      hasHtmlDemo,
      hasLocalMp4,
      localVideoUrl: hasLocalMp4 ? `/local-videos/${slug}.mp4` : null,
      remoteVideoUrl: filmMeta ? `${filmsRepo.base}${slug}.mp4` : null,
      videoBytes: filmMeta ? filmMeta.bytes : 0,
      posterUrl: `/posters/${slug}.jpg`,
    };
  });
  const categories = [];
  const seen = new Set();
  for (const s of styles) {
    if (!seen.has(s.cat_en)) {
      seen.add(s.cat_en);
      const viMeta = CAT_VI[s.cat_en] || { vi: s.cat_en, desc: '' };
      categories.push({
        en: s.cat_en,
        cn: s.cat,
        vi: viMeta.vi,
        desc_vi: viMeta.desc,
        count: styles.filter((x) => x.cat_en === s.cat_en).length,
      });
    }
  }
  return { total: styles.length, categoriesCount: categories.length, categories, styles };
}

function getSystemStatus() {
  const localWebDir = path.join(ROOT, '.release', 'web');
  let localDemoCount = 0;
  try {
    localDemoCount = fs.readdirSync(localWebDir).filter((f) => f.endsWith('.mp4')).length;
  } catch {}
  const viVideo = path.join(HERE, 'media', 'gioi-thieu-opuscar-vn.mp4');
  const vnMapVideo = path.join(HERE, 'media', 'vi-tri-chien-luoc-viet-nam.mp4');
  return {
    nodeVersion: process.version,
    ffmpegReady: fs.existsSync(path.join(ROOT, '.tools', 'ffmpeg', 'bin', 'ffmpeg.exe')),
    venvReady: fs.existsSync(path.join(ROOT, '.venv', 'Scripts', 'python.exe')),
    chromiumReady: fs.existsSync(path.join(ROOT, 'node_modules', 'playwright-core')),
    edgeTtsReady: fs.existsSync(path.join(ROOT, '.venv', 'Lib', 'site-packages', 'edge_tts')) ||
                  fs.existsSync(path.join(ROOT, '.venv', 'Scripts', 'edge-tts.exe')),
    vieneuReady: fs.existsSync(path.join(ROOT, '.venv', 'Lib', 'site-packages', 'vieneu')),
    viShowcaseReady: fs.existsSync(viVideo),
    vnMapReady: fs.existsSync(vnMapVideo),
    totalTemplates: 99,
    totalCategories: 15,
    localDemoCount,
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (c) => {
      total += c.length;
      if (total > 32768) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host || '')) {
      return sendText(res, 403, 'Forbidden host');
    }
    const urlObj = new URL(req.url, `http://${req.headers.host}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }

    if (pathname === '/api/catalog' && req.method === 'GET') {
      return sendJson(res, 200, loadCatalog());
    }

    if (pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, getSystemStatus());
    }

    if (pathname.startsWith('/api/style/') && req.method === 'GET') {
      const slug = pathname.slice('/api/style/'.length).replace(/[^a-z0-9-]/gi, '');
      const styleDir = safeResolve(path.join(ROOT, 'styles'), slug);
      if (!styleDir || !fs.existsSync(styleDir)) return sendJson(res, 404, { error: 'Style not found' });
      const styleJson = JSON.parse(fs.readFileSync(path.join(styleDir, 'style.json'), 'utf8'));
      const styleMd = fs.existsSync(path.join(styleDir, 'STYLE.md'))
        ? fs.readFileSync(path.join(styleDir, 'STYLE.md'), 'utf8')
        : '';
      const srtPath = path.join(styleDir, `${slug}.srt`);
      const srtPreview = fs.existsSync(srtPath)
        ? fs.readFileSync(srtPath, 'utf8').split(/\r?\n/).slice(0, 24).join('\n')
        : '';
      return sendJson(res, 200, {
        slug,
        styleJson,
        styleMd,
        hasHtmlDemo: fs.existsSync(path.join(styleDir, 'demo', 'index.html')),
        hasSrt: Boolean(srtPreview),
        srtPreview,
      });
    }

    if (pathname === '/api/tts-preview' && req.method === 'POST') {
      const raw = await readBody(req);
      let payload;
      try { payload = JSON.parse(raw); } catch { return sendJson(res, 400, { error: 'JSON không hợp lệ' }); }
      const text = String(payload.text || '').trim();
      const preset = VALID_PRESETS.has(payload.preset) ? payload.preset : 'explainer';
      const engine = payload.engine === 'vieneu' ? 'vieneu' : 'edge';
      const rawVoice = payload.voice ? String(payload.voice).trim() : '';
      const voice = rawVoice && /^[\p{L}\p{N}\s._-]{1,40}$/u.test(rawVoice) ? rawVoice : '';
      if (!text || text.length > 300) {
        return sendJson(res, 400, { error: 'Nội dung cần từ 1 đến 300 ký tự.' });
      }
      const pyExe = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
      if (!fs.existsSync(pyExe)) {
        return sendJson(res, 503, { error: 'Môi trường Python .venv chưa sẵn sàng.' });
      }
      const hash = crypto.createHash('sha1').update(`${engine}::${preset}::${voice}::${text}`).digest('hex').slice(0, 16);
      const tmpDir = path.join(HERE, '.tmp_tts');
      fs.mkdirSync(tmpDir, { recursive: true });
      const wavName = `${engine}-${preset}-${hash}.wav`;
      const wavPath = path.join(tmpDir, wavName);
      if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 1000) {
        return sendJson(res, 200, { audioUrl: `/tts-cache/${wavName}`, cached: true, engine, preset, voice });
      }
      const ttsScript = path.join(ROOT, 'tools', 'tts_vi.py');
      const args = [ttsScript, '--text', text, '--engine', engine, '--preset', preset, '--out', wavPath];
      if (voice) args.push('--voice', voice);
      const env = {
        ...process.env,
        PYTHONUTF8: '1',
        PATH: `${path.join(ROOT, '.tools', 'ffmpeg', 'bin')};${process.env.PATH || ''}`,
      };
      execFile(pyExe, args, { env, timeout: 90000 }, (err, stdout, stderr) => {
        if (err) {
          return sendJson(res, 500, { error: `Không thể tạo giọng đọc: ${stderr || err.message}` });
        }
        let meta = {};
        try { meta = JSON.parse(stdout.trim()); } catch {}
        return sendJson(res, 200, {
          audioUrl: `/tts-cache/${wavName}`,
          duration: meta.duration || null,
          sr: meta.sr || null,
          cached: false,
          engine,
          preset,
          voice,
        });
      });
      return;
    }

    if (pathname.startsWith('/posters/')) {
      const name = pathname.slice('/posters/'.length);
      const slug = name.replace(/\.jpg$/i, '').replace(/[^a-z0-9-]/gi, '');
      const target = safeResolve(path.join(ROOT, 'styles'), path.join(slug, 'poster.jpg'));
      if (!target) return sendText(res, 403, 'Forbidden');
      return serveFile(req, res, target);
    }

    if (pathname.startsWith('/local-videos/')) {
      const name = pathname.slice('/local-videos/'.length).replace(/[^a-z0-9.-]/gi, '');
      const target = safeResolve(path.join(ROOT, '.release', 'web'), name);
      if (!target) return sendText(res, 403, 'Forbidden');
      return serveFile(req, res, target);
    }

    if (pathname.startsWith('/media/')) {
      const target = safeResolve(path.join(HERE, 'media'), pathname.slice('/media/'.length));
      if (!target) return sendText(res, 403, 'Forbidden');
      return serveFile(req, res, target);
    }

    if (pathname.startsWith('/tts-cache/')) {
      const target = safeResolve(path.join(HERE, '.tmp_tts'), pathname.slice('/tts-cache/'.length));
      if (!target) return sendText(res, 403, 'Forbidden');
      return serveFile(req, res, target);
    }

    if (pathname.startsWith('/core/') || pathname.startsWith('/node_modules/') || pathname.startsWith('/styles/')) {
      const target = safeResolve(ROOT, pathname);
      if (!target) return sendText(res, 403, 'Forbidden');
      if (pathname.startsWith('/styles/') && !fs.existsSync(target)) {
        const ext = path.extname(target).toLowerCase();
        if (ext === '.ttf' || ext === '.otf') {
          const winFallback = /mono|code|consol/i.test(target)
            ? 'C:\\Windows\\Fonts\\consola.ttf'
            : 'C:\\Windows\\Fonts\\arial.ttf';
          if (fs.existsSync(winFallback)) return serveFile(req, res, winFallback);
        } else if (ext === '.woff2' || ext === '.woff') {
          const woffFallback = path.join(ROOT, 'core', 'fonts', 'f1.woff2');
          if (fs.existsSync(woffFallback)) return serveFile(req, res, woffFallback);
        }
      }
      return serveFile(req, res, target);
    }

    const rel = pathname === '/' ? 'index.html' : pathname;
    const webFile = safeResolve(HERE, rel);
    if (!webFile) return sendText(res, 403, 'Forbidden');
    return serveFile(req, res, webFile);
  } catch (e) {
    sendText(res, 500, `Server error: ${e.message}`);
  }
});

server.listen(PORT, BIND, () => {
  console.log(`Opuscar Studio (Trạm AI Edition) running at http://${BIND}:${PORT}/`);
});
