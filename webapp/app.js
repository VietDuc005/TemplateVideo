const FEATURED_SLUGS = ['impasto', 'brick-toy', 'blueprint', 'hologram-hud', 'ink-wash'];

const state = {
  catalog: null,
  selectedCategory: 'all',
  needFilter: 'all',
  search: '',
  activeStyle: null,
  modalTab: 'video',
};

const el = (id) => document.getElementById(id);

function mmss(sec) {
  if (!sec) return '—';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function escapeHtml(s) {
  return String(s || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function videoSrcFor(style) {
  return style.localVideoUrl || style.remoteVideoUrl || '';
}

function startNavbarTicker(styles) {
  const target = el('navCliText');
  if (!target || !styles.length) return;
  const picks = ['impasto', 'brick-toy', 'blueprint', 'hologram-hud', 'ink-wash', 'dataviz', 'pixel-rpg'];
  let idx = 0;
  setInterval(() => {
    idx = (idx + 1) % picks.length;
    const slug = picks[idx];
    target.textContent = `/tao-video --style "${slug}" --voice "hoaimy"`;
  }, 3200);
}

function renderFeatured(styles) {
  const grid = el('featuredGrid');
  const map = new Map(styles.map((s) => [s.slug, s]));
  const items = FEATURED_SLUGS.map((slug) => map.get(slug)).filter(Boolean);

  grid.innerHTML = items.map((s) => `
    <div class="demo-card" data-slug="${s.slug}">
      <img src="${s.posterUrl}" alt="${escapeHtml(s.en)}" loading="lazy">
      <div class="demo-card-veil"></div>
      <span class="demo-card-pill">${escapeHtml(s.cat_vi)}</span>
      <button type="button" class="play-circle" aria-label="Phát thử ${escapeHtml(s.en)}">▶</button>
      <div class="demo-card-foot">
        <strong>${escapeHtml(s.en)}</strong>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.demo-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (card.dataset.playing === '1') return;
      const slug = card.dataset.slug;
      const style = map.get(slug);
      const src = videoSrcFor(style);
      if (!src) {
        openModal(style);
        return;
      }
      card.dataset.playing = '1';
      card.innerHTML = `
        <video src="${src}" poster="${style.posterUrl}" controls autoplay playsinline style="width:100%;height:100%;object-fit:cover;"></video>
      `;
    });
  });
}

function renderDropdown(categories, total) {
  const panel = el('catPanel');
  const trigger = el('catTrigger');
  const label = el('catTriggerLabel');

  const opts = [
    { key: 'all', label: `Tất cả 15 chủ đề (${total})` },
    ...categories.map((c) => ({ key: c.en, label: `${c.vi} (${c.count})` })),
  ];

  panel.innerHTML = opts.map((o) => `
    <button type="button" class="dropdown-option ${state.selectedCategory === o.key ? 'active' : ''}" data-cat="${escapeHtml(o.key)}">
      <span>${escapeHtml(o.label)}</span>
    </button>
  `).join('');

  panel.querySelectorAll('.dropdown-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.cat;
      label.textContent = btn.textContent.trim();
      panel.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
      renderDropdown(categories, total);
      renderGallery();
    });
  });
}

function getFilteredStyles() {
  if (!state.catalog) return [];
  const q = state.search.trim().toLowerCase();
  return state.catalog.styles.filter((s) => {
    if (state.selectedCategory !== 'all' && s.cat_en !== state.selectedCategory) return false;
    if (state.needFilter === 'nokey' && s.needs && s.needs.length > 0) return false;
    if (state.needFilter === 'image' && !(s.needs || []).includes('image-generation')) return false;
    if (state.needFilter === 'html' && !s.hasHtmlDemo) return false;
    if (q) {
      const hay = `${s.slug} ${s.en} ${s.cn} ${s.cat_vi} ${s.cat_en} ${s.line} ${(s.uses || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function cardHtml(s) {
  const needsImg = (s.needs || []).includes('image-generation');
  const tierBadge = needsImg
    ? '<span class="badge badge-orange-solid">✦ CẦN TẠO ẢNH</span>'
    : '<span class="badge badge-free">0 API KEY</span>';
  const liveBadge = s.hasHtmlDemo
    ? '<span class="badge badge-orange">LIVE CODE</span>'
    : '<span class="badge badge-orange">PYTHON</span>';
  return `
    <button type="button" class="tpl-card" data-slug="${s.slug}">
      <img class="tpl-card-img" src="${s.posterUrl}" alt="${escapeHtml(s.en)}" loading="lazy">
      <div class="tpl-card-scrim"></div>
      <span class="tpl-card-num">#${escapeHtml(s.num)} · ${mmss(s.dur)}</span>
      <div class="tpl-card-body">
        <div class="tpl-card-badges">
          ${tierBadge}
          ${liveBadge}
        </div>
        <h3 class="tpl-card-title">${escapeHtml(s.en)}</h3>
        <p class="tpl-card-desc">${escapeHtml(s.line)}</p>
      </div>
    </button>
  `;
}

function renderGallery() {
  if (!state.catalog) return;
  const filtered = getFilteredStyles();
  const container = el('galleryContainer');
  el('galleryCountPill').textContent = `${filtered.length} / 99 TEMPLATES`;

  if (!filtered.length) {
    container.innerHTML = `
      <div class="modal-info-box" style="text-align:center; padding:40px;">
        <strong>Không tìm thấy template phù hợp.</strong>
        <p style="color:var(--muted); margin:8px 0 0;">Thử xóa từ khóa hoặc chuyển về "Tất cả 15 chủ đề".</p>
      </div>
    `;
    return;
  }

  if (state.selectedCategory === 'all' && !state.search.trim() && state.needFilter === 'all') {
    const groupsHtml = state.catalog.categories.map((cat) => {
      const items = filtered.filter((s) => s.cat_en === cat.en);
      if (!items.length) return '';
      return `
        <div class="category-group">
          <div class="category-group-head">
            <div>
              <h3 class="category-group-title">${escapeHtml(cat.vi)} <span style="color:var(--muted); font-weight:600; font-size:0.72em;">(${items.length})</span></h3>
              <div style="font-size:14px; color:var(--muted); margin-top:4px;">${escapeHtml(cat.desc_vi)}</div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary cat-focus-btn" data-cat="${escapeHtml(cat.en)}">Lọc nhóm này</button>
          </div>
          <div class="cards-grid">
            ${items.map(cardHtml).join('')}
          </div>
        </div>
      `;
    }).join('');
    container.innerHTML = groupsHtml;
  } else {
    container.innerHTML = `<div class="cards-grid">${filtered.map(cardHtml).join('')}</div>`;
  }

  const bySlug = new Map(state.catalog.styles.map((s) => [s.slug, s]));
  container.querySelectorAll('.tpl-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = bySlug.get(btn.dataset.slug);
      if (st) openModal(st);
    });
  });

  container.querySelectorAll('.cat-focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.cat;
      const cat = state.catalog.categories.find((c) => c.en === btn.dataset.cat);
      el('catTriggerLabel').textContent = cat ? `${cat.vi} (${cat.count})` : btn.dataset.cat;
      renderDropdown(state.catalog.categories, state.catalog.total);
      renderGallery();
      el('templates').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function updatePromptText() {
  const s = state.activeStyle;
  if (!s) return;
  const topic = el('promptTopic').value.trim() || 'Giới thiệu sản phẩm mới';
  const voice = el('promptVoice').value;
  const aspect = el('promptAspect').value;
  const voiceLine = voice === 'vieneu'
    ? 'Giọng đọc tiếng Việt: VieNeu-TTS v3 Turbo 48 kHz (`tools/tts_vi.py --engine vieneu --preset explainer --verify-asr`).'
    : `Giọng đọc tiếng Việt: Edge-TTS preset "${voice}" (\`tools/tts_vi.py --preset ${voice} --verify-asr\`).`;
  const imgNote = (s.needs || []).includes('image-generation')
    ? '\n- Style ✦: dùng subagent `image-generator` của Antigravity tạo asset trước khi dựng.'
    : '';

  el('generatedPrompt').textContent =
`Hãy làm một video ngắn tiếng Việt (~55-65s) theo phong cách "${s.en}" (folder: styles/${s.slug}/).
- Chủ đề: ${topic}
- Cấu trúc kịch bản 4 chặng: Hook giữ chân 0–4s → Nội dung đủ chiều sâu nhân–quả → Điểm nhấn đối chiếu → Kết đọng trả lời Hook & End Card.
- Khung hình: ${aspect}, 24fps, chuẩn -14 LUFS
- ${voiceLine}
- Tuân thủ đúng bảng màu, typography và grammar trong styles/${s.slug}/STYLE.md, tự kiểm tra contact sheet bằng vision trước khi mux.${imgNote}`;
}

function renderModalStage() {
  const s = state.activeStyle;
  if (!s) return;
  const stage = el('modalStage');
  el('tabVideo').classList.toggle('active', state.modalTab === 'video');
  el('tabCanvas').classList.toggle('active', state.modalTab === 'canvas');

  if (state.modalTab === 'video') {
    const src = videoSrcFor(s);
    if (src) {
      stage.innerHTML = `<video src="${src}" poster="${s.posterUrl}" controls autoplay playsinline></video>`;
    } else {
      stage.innerHTML = `<img src="${s.posterUrl}" style="width:100%;height:100%;object-fit:cover;">`;
    }
  } else {
    stage.innerHTML = `<iframe src="/live-player.html?slug=${encodeURIComponent(s.slug)}" title="Live Canvas ${escapeHtml(s.en)}"></iframe>`;
  }
}

async function openModal(style) {
  state.activeStyle = style;
  state.modalTab = 'video';
  const needsImg = (style.needs || []).includes('image-generation');
  el('modalBadges').innerHTML = `
    <span class="badge ${needsImg ? 'badge-orange-solid' : 'badge-free-solid'}">
      ${needsImg ? '✦ Cần tạo ảnh (image-generator)' : '0 API Key · Chạy Local'}
    </span>
    <span class="badge badge-cat">${escapeHtml(style.cat_vi)}</span>
    <span class="badge badge-cat">#${escapeHtml(style.num)}</span>
  `;
  el('modalTitle').textContent = `${style.en} (${style.cn})`;
  el('modalDesc').textContent = style.line;
  el('modalDuration').textContent = `Demo ${mmss(style.dur)} · ${style.hasLocalMp4 ? 'Offline MP4' : 'Stream 720p'}`;
  el('modalFilmName').textContent = `Demo gốc: ${style.film}`;
  el('modalSlugText').textContent = `styles/${style.slug}/`;
  el('modalUses').innerHTML = (style.uses || []).map((u) => `<span class="badge badge-cat">${escapeHtml(u)}</span>`).join('');
  el('switchLiveBtn').textContent = style.hasHtmlDemo ? 'Mở Live Canvas' : 'Canvas (Python only)';
  el('switchLiveBtn').disabled = !style.hasHtmlDemo;

  updatePromptText();
  renderModalStage();

  el('modalStyleMd').textContent = 'Đang tải STYLE.md...';
  el('tplModal').classList.add('open');
  el('tplModal').setAttribute('aria-hidden', 'false');

  try {
    const res = await fetch(`/api/style/${encodeURIComponent(style.slug)}`);
    if (res.ok) {
      const data = await res.json();
      el('modalStyleMd').textContent = data.styleMd || 'Không có STYLE.md';
    }
  } catch {
    el('modalStyleMd').textContent = 'Không thể tải STYLE.md.';
  }
}

function closeModal() {
  el('tplModal').classList.remove('open');
  el('tplModal').setAttribute('aria-hidden', 'true');
  el('modalStage').innerHTML = '';
  state.activeStyle = null;
}

async function loadStatus() {
  try {
    const res = await fetch('/api/status');
    const st = await res.json();
    const ok = (b, label) => `<li><span class="sq-bullet gold"></span><span><strong>${b ? '✓' : '✗'}</strong> ${label}</span></li>`;
    el('machineStatusList').innerHTML = [
      ok(st.ffmpegReady, 'FFmpeg 7+ & FFprobe (.tools/ffmpeg/bin)'),
      ok(st.chromiumReady, `Playwright Chromium & Node ${st.nodeVersion}`),
      ok(st.vieneuReady, 'VieNeu-TTS v3 Turbo (48 kHz Local ONNX)'),
      ok(st.venvReady && st.edgeTtsReady, 'Python .venv + Edge-TTS + Faster-Whisper'),
      ok(st.viShowcaseReady && st.vnMapReady, '2 video mẫu tiếng Việt render tại máy (-14 LUFS)'),
      `<li><span class="sq-bullet gold"></span><span>Cache offline: <strong>${st.localDemoCount}/99</strong> MP4 trên ổ đĩa</span></li>`,
    ].join('');
  } catch {}
}

function setupHeroSwitcher() {
  const tabs = document.querySelectorAll('#heroTabs .modal-tab');
  const video = el('heroVideo');
  const meta = el('heroCaptionMeta');
  const pathEl = el('heroCaptionPath');
  if (!tabs.length || !video) return;

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabs.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const wasPlaying = !video.paused;
      video.pause();
      video.poster = btn.dataset.poster || '';
      video.src = btn.dataset.src;
      video.load();
      if (wasPlaying) video.play().catch(() => {});
      if (meta) meta.textContent = btn.dataset.meta || '';
      if (pathEl) pathEl.textContent = btn.dataset.path || '';
    });
  });
}

function setupVoiceSamples() {
  const audio = el('voiceSampleAudio');
  const btns = document.querySelectorAll('.voice-sample-btn');
  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      btns.forEach((b) => b.classList.remove('playing'));
      btn.classList.add('playing');
      audio.src = btn.dataset.src;
      audio.play().catch(() => {});
    });
  });
  audio.addEventListener('ended', () => btns.forEach((b) => b.classList.remove('playing')));
}

function setupLiveTts() {
  const genBtn = el('ttsGenBtn');
  const badge = el('ttsStatusBadge');
  const wrap = el('ttsAudioWrap');
  const audio = el('ttsLiveAudio');

  genBtn.addEventListener('click', async () => {
    const text = el('ttsInput').value.trim();
    const rawVal = el('ttsPreset').value;
    const [engine, preset] = rawVal.includes(':') ? rawVal.split(':') : ['edge', rawVal];
    if (!text) return;
    genBtn.disabled = true;
    badge.textContent = engine === 'vieneu' ? 'Đang tổng hợp VieNeu 48 kHz...' : 'Đang tổng hợp giọng...';
    try {
      const res = await fetch('/api/tts-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, engine, preset }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi TTS');
      wrap.style.display = 'block';
      audio.src = data.audioUrl;
      await audio.play().catch(() => {});
      const srTag = data.sr ? ` · ${Math.round(data.sr / 1000)} kHz` : '';
      badge.textContent = data.duration ? `Xong (${data.duration}s${srTag})` : 'Đã tạo xong';
    } catch (e) {
      badge.textContent = e.message;
    } finally {
      genBtn.disabled = false;
    }
  });
}

function setupFiltersAndModal() {
  const trigger = el('catTrigger');
  const panel = el('catPanel');

  trigger.addEventListener('click', () => {
    const open = panel.classList.toggle('open');
    trigger.setAttribute('aria-expanded', String(open));
  });

  document.addEventListener('click', (e) => {
    if (!el('catDropdown').contains(e.target)) {
      panel.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    }
  });

  el('searchInput').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderGallery();
  });

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.needFilter = chip.dataset.need;
      renderGallery();
    });
  });

  el('modalClose').addEventListener('click', closeModal);
  el('tplModal').addEventListener('click', (e) => {
    if (e.target === el('tplModal')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el('tplModal').classList.contains('open')) closeModal();
  });

  el('tabVideo').addEventListener('click', () => { state.modalTab = 'video'; renderModalStage(); });
  el('tabCanvas').addEventListener('click', () => { state.modalTab = 'canvas'; renderModalStage(); });
  el('switchLiveBtn').addEventListener('click', () => { state.modalTab = 'canvas'; renderModalStage(); });

  el('promptTopic').addEventListener('input', updatePromptText);
  el('promptVoice').addEventListener('change', updatePromptText);
  el('promptAspect').addEventListener('change', updatePromptText);

  el('copyPromptBtn').addEventListener('click', async () => {
    const txt = el('generatedPrompt').textContent;
    try { await navigator.clipboard.writeText(txt); } catch {}
    el('copyPromptBtn').textContent = '✓ Đã copy câu lệnh!';
    setTimeout(() => { el('copyPromptBtn').textContent = 'Copy lệnh tạo video'; }, 2200);
  });
}

async function init() {
  setupHeroSwitcher();
  setupVoiceSamples();
  setupLiveTts();
  setupFiltersAndModal();
  loadStatus();

  const res = await fetch('/api/catalog');
  state.catalog = await res.json();
  startNavbarTicker(state.catalog.styles);
  renderFeatured(state.catalog.styles);
  renderDropdown(state.catalog.categories, state.catalog.total);
  renderGallery();
}

init();
