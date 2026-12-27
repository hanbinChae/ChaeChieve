// 장르별 선버스트(도넛) 차트 — 드릴다운 Canvas
// 호버 · 매체 필터(안쪽 링) · 드릴다운 · 강목 고정을 이 파일 안에서 처리한다.

import { MAJOR_COLORS, MUTED, ORANGE, TEAL } from '../constants.js';

const SIZE = 600;
const REDUCE_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const SERIF = '"Noto Serif KR", "Playfair Display", serif';

// ── 모던 에디토리얼 팔레트 ───────────────────────────────────────────────────
const CREAM = '#fffaf0', TEXT_DARK = '#2c2416', MUTED_TEXT = '#7a6e5f', ACCENT_GOLD = '#d4a346';
const _tone = c => c; // 본연의 맑고 우아한 에디토리얼 컬러 유지

// ── 상태 ──────────────────────────────────────────────────────────────────────
let _allBooks = [];      // 연도 필터만 적용된 도서
let _books    = [];      // + 매체 필터까지 적용된 도서
let _medium   = 'all';   // 'all' | '전자책' | '종이책' ...
let _drilled  = null;    // 드릴다운 중인 주류
let _pinned   = null;    // 드릴다운 상태에서 고정된 강목
let _hovered  = null;    // 현재 호버 중인 슬라이스 객체
let _slices   = [];      // 히트 테스트용
let _hoverT   = {};      // key → 0..1 (호버 보간값)
let _hoverFrame = null;
let _introFrame = null;
let _introP = 1;

// ── 공개 API ──────────────────────────────────────────────────────────────────
export function renderArc(books, animate = true) {
  _allBooks = books;
  _applyMedium();
  if (_drilled && !_books.some(b => (b.major || '기타') === _drilled)) _drilled = null;
  if (animate) { _pinned = null; _hovered = null; }
  _syncHoverT();
  _bindEvents();
  if (animate) _playIntro(); else _draw();
  _updateHint();
  _loadSerif(books);
}

// 라벨용 명조 웹폰트가 늦게 도착하면 로드 직후 한 번 더 그린다
function _loadSerif(books) {
  if (!document.fonts || !document.fonts.load) return;
  const text = 'TOTAL전자책종이책' + [...new Set(books.flatMap(b => [b.major, b.subMajor]))].join('');
  Promise.all([600, 700].map(w => document.fonts.load(`${w} 20px "Noto Serif KR"`, text)))
    .then(() => { if (!_introFrame) _draw(); }).catch(() => {});
}

function setArcMedium(m) {
  _medium = m || 'all';
  _applyMedium();
  if (_drilled && !_books.some(b => (b.major || '기타') === _drilled)) _drilled = null;
  _resetInteraction();
  _playIntro();
  _updateHint();
}
function drillArc(label) {
  _drilled = label;
  _resetInteraction();
  _playIntro();
  _updateHint();
}
function backArc() {
  if (!_drilled) return;
  _drilled = null;
  _resetInteraction();
  _playIntro();
  _updateHint();
}
function pinArcSub(label) {
  if (!_drilled) return;
  _pinned = label;
  _animateHover();
}

// 하단 안내 문구 — 현재 단계에 맞게 갱신
function _updateHint() {
  const el = document.getElementById('arc-hint');
  if (!el) return;
  el.textContent = _drilled
    ? '강목을 클릭하면 고정 · 중앙(또는 Esc)을 누르면 전체 보기로 돌아갑니다'
    : '주류 조각을 클릭하면 강목으로 확대 · 안쪽 링을 클릭하면 매체로 필터링합니다';
}
// 현재 보기(주류 / 강목) 구성 — 범례와 차트 색상이 같은 순서·색을 쓰도록 공유
function getArcGroups() {
  const counts = {};
  if (!_drilled) {
    _books.forEach(b => { const k = b.major || '기타'; counts[k] = (counts[k] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([label, cnt]) => (
      { type: 'major', key: label, label, cnt, color: _tone(MAJOR_COLORS[label] || MUTED) }));
  }
  const base = _tone(MAJOR_COLORS[_drilled] || MUTED);
  _books.filter(b => (b.major || '기타') === _drilled)
    .forEach(b => { const k = b.subMajor || '기타'; counts[k] = (counts[k] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([label, cnt], i) => (
    { type: 'sub', key: label, label, cnt, color: _variant(base, i) }));
}

function getSliceBooks(type, label) {
  if (type === 'medium') return _books.filter(b => (b.medium || '기타') === label);
  if (type === 'sub')    return _books.filter(b => (b.major || '기타') === _drilled && (b.subMajor || '기타') === label);
  return _books.filter(b => (b.major || '기타') === label);
}

// ── 내부 상태 헬퍼 ────────────────────────────────────────────────────────────
function _applyMedium() {
  _books = _medium === 'all' ? _allBooks : _allBooks.filter(b => (b.medium || '기타') === _medium);
}
function _resetInteraction() {
  _pinned = null; _hovered = null; _hoverT = {}; _slices = [];
  if (_hoverFrame) { cancelAnimationFrame(_hoverFrame); _hoverFrame = null; }
  _hideTip();
}
function _syncHoverT() {
  _hoverT = {};
  if (_pinned) _hoverT[_pinned] = 1;
  if (_hovered) _hoverT[_hovered.key] = 1;
}

// 호버 애니메이션이 매 프레임 _draw를 부르므로, 같은 입력이면 트리를 재사용
let _treeSrc = null, _treeCache = null;
function _buildData(books) {
  if (books === _treeSrc && _treeCache) return _treeCache;
  const tree = {};
  books.forEach(b => {
    const med = b.medium || '기타';
    const maj = b.major  || '기타';
    const sub = b.subMajor || b.major || '기타';
    if (!tree[med]) tree[med] = {};
    if (!tree[med][maj]) tree[med][maj] = {};
    tree[med][maj][sub] = (tree[med][maj][sub] || 0) + 1;
  });
  _treeSrc = books; _treeCache = tree;
  return tree;
}

const _ease = p => (p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p);
const _avg = books => {
  const r = books.map(b => b.rating).filter(v => v > 0);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
};

// ── 애니메이션 ────────────────────────────────────────────────────────────────
// 시계 방향 스윕 인트로 (최초 · 연도/매체 필터 · 드릴다운 전환 시)
function _playIntro(dur = 560) {
  if (_introFrame) cancelAnimationFrame(_introFrame);
  if (REDUCE_MOTION) { _introP = 1; _draw(); return; }
  const t0 = performance.now();
  _introP = 0;
  const step = now => {
    const p = Math.min((now - t0) / dur, 1);
    _introP = 1 - Math.pow(1 - p, 3);   // easeOutCubic
    _draw();
    _introFrame = p < 1 ? requestAnimationFrame(step) : null;
  };
  _introFrame = requestAnimationFrame(step);
}

function _setHover(h) {
  if ((_hovered ? _hovered.key : null) === (h ? h.key : null)) return;
  _hovered = h;
  _animateHover();
}

function _animateHover() {
  if (_hoverFrame) cancelAnimationFrame(_hoverFrame);
  const keys = new Set([_hovered && _hovered.key, _pinned].filter(Boolean));
  const from = Object.assign({}, _hoverT);
  const t0 = performance.now();
  const DUR = REDUCE_MOTION ? 1 : 180;
  const step = now => {
    const p = _ease(Math.min((now - t0) / DUR, 1));
    new Set([...Object.keys(from), ...keys]).forEach(k => {
      const target = keys.has(k) ? 1 : 0;
      const f = from[k] || 0;
      const v = f + (target - f) * p;
      if (v < 0.001 && target === 0) delete _hoverT[k]; else _hoverT[k] = v;
    });
    _draw();
    _hoverFrame = p < 1 ? requestAnimationFrame(step) : null;
  };
  _hoverFrame = requestAnimationFrame(step);
}

// ── 그리기 ────────────────────────────────────────────────────────────────────
function _draw() {
  const canvas = document.getElementById('arc-canvas');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;

  // 레티나 대응: 물리 픽셀은 dpr 배, 표시 크기는 CSS가 결정
  if (canvas.width !== SIZE * dpr || canvas.height !== SIZE * dpr) {
    canvas.width  = SIZE * dpr;
    canvas.height = SIZE * dpr;
  }

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.translate(SIZE / 2, SIZE / 2);

  if (_introP < 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, SIZE, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * _introP);
    ctx.closePath();
    ctx.clip();
  }

  const total = _books.length;
  _slices = [];

  // 호버 중인 슬라이스가 있으면 나머지를 흐리게
  const anyHov = Math.max(0, ...Object.values(_hoverT));
  const alphaOf = (base, ht) => (base + (1 - base) * ht) * (1 - 0.55 * anyHov * (1 - ht));

  if (total === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED_TEXT;
    ctx.font = '16px Noto Sans KR, sans-serif';
    ctx.fillText('해당 조건의 도서가 없습니다', 0, 6);
    ctx.restore();
    return;
  }

  if (!_drilled) {
    // ── 전체 보기 (바깥: 주류 · 안쪽 가는 링: 매체) ──────────────────
    const R_MAJ_IN = 135, R_MAJ_OUT = 270, R_CENTER = 120, R_MED_MID = 128;
    const tree = _buildData(_books);

    let angle = -Math.PI / 2;
    Object.entries(tree).forEach(([med, majObj]) => {
      const medTotal = Object.values(majObj).reduce((s, v) => s + Object.values(v).reduce((a, b) => a + b, 0), 0);
      const medColor = med === '전자책' ? TEAL : ORANGE;
      const medStart = angle;
      const medEnd   = angle + (medTotal / total) * Math.PI * 2;
      const medKey   = 'm:' + med;
      const mht      = _hoverT[medKey] || 0;

      // 매체 링 (안쪽 얇고 세련된 구분선)
      ctx.save();
      ctx.globalAlpha = alphaOf(0.9, mht);
      ctx.beginPath();
      ctx.arc(0, 0, R_MED_MID, medStart, medEnd);
      ctx.lineWidth = 4 + 2 * mht;
      ctx.strokeStyle = medColor;
      ctx.stroke();
      ctx.restore();
      _slices.push({ type: 'medium', key: medKey, label: med, color: medColor,
                     start: medStart, end: medEnd, rin: 122, rout: 134 });

      Object.entries(majObj).forEach(([maj, subObj]) => {
        const majTotal = Object.values(subObj).reduce((a, b) => a + b, 0);
        const majStart = angle;
        const majEnd   = angle + (majTotal / total) * Math.PI * 2;
        const col = MAJOR_COLORS[maj] || MUTED;
        const ht  = _hoverT[maj] || 0;
        const hl  = Math.max(ht, mht);
        _drawSlice(ctx, R_MAJ_IN, R_MAJ_OUT, majStart, majEnd, col, alphaOf(0.95, hl), ht);
        const span = majEnd - majStart;
        const mid  = (majStart + majEnd) / 2;
        ctx.save();
        ctx.globalAlpha = alphaOf(1, hl);
        _drawSliceLabel(ctx, Math.cos(mid) * 8 * ht, Math.sin(mid) * 8 * ht, (R_MAJ_IN + R_MAJ_OUT) / 2, mid,
          maj, span > 0.5 ? 24 : 18, span > 0.16, span, R_MAJ_OUT - R_MAJ_IN);
        ctx.restore();
        _slices.push({ type: 'major', key: maj, label: maj, color: col,
                       start: majStart, end: majEnd, rin: R_MAJ_IN, rout: R_MAJ_OUT });
        angle = majEnd;
      });
    });

    // 중심 — 부드러운 크림 화이트 원판
    _drawCenterDisc(ctx, R_CENTER);
    ctx.textAlign = 'center';
    if (_hovered && _hovered.type !== 'sub') {
      const n = getSliceBooks(_hovered.type, _hovered.label).length;
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = `600 ${_fitFont(ctx, _hovered.label, 17, 160)}px Noto Sans KR, sans-serif`;
      ctx.fillText(_hovered.label, 0, -22);
      ctx.fillStyle = TEXT_DARK;
      ctx.font = 'bold 42px Playfair Display, Georgia, serif';
      ctx.fillText(n, 0, 18);
      ctx.fillStyle = TEAL;
      ctx.font = '600 14px Noto Sans KR, sans-serif';
      ctx.fillText(`전체의 ${Math.round(n / total * 100)}%`, 0, 42);
    } else {
      ctx.save();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = `700 13px Cinzel, ${SERIF}`;
      ctx.fillText(_medium === 'all' ? 'TOTAL BOOKS' : _medium.toUpperCase(), 0, -18);
      ctx.restore();
      ctx.fillStyle = TEXT_DARK;
      ctx.font = 'bold 44px Playfair Display, Georgia, serif';
      ctx.fillText(total, 0, 22);
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = '500 12px Noto Sans KR, sans-serif';
      ctx.fillText('완독 도서', 0, 44);
    }

  } else {
    // ── 드릴다운: 선택된 주류 → 강목 ─────────────────────────────────
    const R_MAJ_OUT = 140, R_SUB_IN = 148, R_SUB_OUT = 270;
    const majColor = MAJOR_COLORS[_drilled] || MUTED;
    const subBooks = _books.filter(b => (b.major || '기타') === _drilled);
    const subTotal = subBooks.length;

    _drawCenterDisc(ctx, R_MAJ_OUT);

    ctx.textAlign = 'center';
    const act = _hovered && _hovered.type === 'sub' ? _hovered
              : _pinned ? { label: _pinned } : null;
    if (act) {
      const n = getSliceBooks('sub', act.label).length;
      ctx.fillStyle = MUTED_TEXT;
      ctx.font = '13px Noto Sans KR, sans-serif';
      ctx.fillText(_drilled, 0, -32);
      ctx.fillStyle = TEXT_DARK;
      ctx.font = `bold ${_fitFont(ctx, act.label, 20, 180)}px Noto Sans KR, sans-serif`;
      ctx.fillText(act.label, 0, -4);
      ctx.font = 'bold 22px Playfair Display, Noto Sans KR, sans-serif';
      ctx.fillStyle = TEAL;
      ctx.fillText(`${n}권`, 0, 22);
      ctx.font = '500 12px Noto Sans KR, sans-serif';
      ctx.fillStyle = MUTED_TEXT;
      ctx.fillText('중앙 클릭하여 복귀', 0, 42);
    } else {
      ctx.fillStyle = TEXT_DARK;
      ctx.font = `bold ${_fitFont(ctx, _drilled, 22, 180)}px Noto Sans KR, sans-serif`;
      ctx.fillText(_drilled, 0, -12);
      ctx.font = 'bold 28px Playfair Display, Noto Sans KR, sans-serif';
      ctx.fillStyle = TEAL;
      ctx.fillText(subTotal + '권', 0, 18);
      ctx.font = '500 12px Noto Sans KR, sans-serif';
      ctx.fillStyle = MUTED_TEXT;
      ctx.fillText('← 클릭하여 전체보기', 0, 42);
    }

    let angle = -Math.PI / 2;
    getArcGroups().forEach(g => {
      const subStart = angle;
      const subEnd   = angle + (g.cnt / subTotal) * Math.PI * 2;
      const ht = _hoverT[g.key] || 0;
      _drawSlice(ctx, R_SUB_IN, R_SUB_OUT, subStart, subEnd, g.color, alphaOf(0.95, ht), ht);
      const span = subEnd - subStart;
      const mid  = (subStart + subEnd) / 2;
      ctx.save();
      ctx.globalAlpha = alphaOf(1, ht);
      _drawSliceLabel(ctx, Math.cos(mid) * 8 * ht, Math.sin(mid) * 8 * ht, (R_SUB_IN + R_SUB_OUT) / 2, mid,
        g.label, span > 0.5 ? 20 : 15, span > 0.14, span, R_SUB_OUT - R_SUB_IN);
      ctx.restore();
      _slices.push({ type: 'sub', key: g.key, label: g.label, color: g.color, cnt: g.cnt,
                     start: subStart, end: subEnd, rin: R_SUB_IN, rout: R_SUB_OUT });
      angle = subEnd;
    });

    _slices.push({ type: 'back', key: 'back', label: 'back', start: 0, end: Math.PI * 2, rin: 0, rout: R_MAJ_OUT });
  }

  ctx.restore();
}

// 중앙 모던 에디토리얼 크림 원판 + 슬림 골드 림
function _drawCenterDisc(ctx, r) {
  ctx.save();
  ctx.shadowColor = 'rgba(44, 36, 22, 0.08)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fcfbf7';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(212, 163, 70, 0.45)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(221, 213, 192, 0.5)';
  ctx.stroke();
}

function _fitFont(ctx, text, size, maxW) {
  ctx.font = `bold ${size}px Noto Sans KR, sans-serif`;
  const w = ctx.measureText(text).width;
  return w > maxW ? Math.max(11, size * maxW / w) : size;
}

function _drawSlice(ctx, rin, rout, a1, a2, color, alpha = 1, hoverT = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (hoverT > 0) {
    const midA = (a1 + a2) / 2;
    ctx.translate(Math.cos(midA) * 8 * hoverT, Math.sin(midA) * 8 * hoverT);
    ctx.shadowColor = 'rgba(44, 36, 22, 0.22)';
    ctx.shadowBlur = 12 * hoverT;
    ctx.shadowOffsetY = 3 * hoverT;
  }

  ctx.beginPath();
  ctx.arc(0, 0, rout, a1, a2);
  ctx.arc(0, 0, rin, a2, a1, true);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#faf7f2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// 조각 라벨 — 깔끔하고 선명한 화이트 세리프 텍스트
function _drawSliceLabel(ctx, cx, cy, r, mid, text, size, show, span, ringW) {
  if (!show) return;
  ctx.save();
  ctx.font = `700 ${size}px ${SERIF}`;
  const w0  = ctx.measureText(text).width;
  const arc = span * r;
  const flat = a => { while (a > Math.PI / 2) a -= Math.PI; while (a <= -Math.PI / 2) a += Math.PI; return a; };
  const cands = [
    { rot: flat(mid + Math.PI / 2), fs: Math.min(size, size * arc * 0.9 / w0, ringW * 0.6) },
    { rot: flat(mid),               fs: Math.min(size, size * ringW * 0.82 / w0, arc * 0.78) },
  ];
  const best = Math.max(cands[0].fs, cands[1].fs);
  const pick = cands.filter(c => c.fs >= best * 0.9).sort((a, b) => Math.abs(a.rot) - Math.abs(b.rot))[0];
  const fs = Math.max(10, pick.fs);

  ctx.translate(cx + r * Math.cos(mid), cy + r * Math.sin(mid));
  ctx.rotate(pick.rot);
  ctx.font = `700 ${fs}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// 강목 색: 주류색의 우아한 밝기 변주
function _variant(base, idx) {
  const factors = [1.0, 0.88, 0.76, 0.65, 1.12, 1.24];
  const factor = factors[idx % factors.length];
  if (base.startsWith('#') && base.length === 7) {
    const num = parseInt(base.slice(1), 16);
    let r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
    let g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
    let b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  return base;
}
// ── 히트 테스트 / 툴팁 ────────────────────────────────────────────────────────
function _sliceAt(canvas, x, y) {
  const rect = canvas.getBoundingClientRect();
  const cx = (x - rect.left) / rect.width  * SIZE - SIZE / 2;
  const cy = (y - rect.top)  / rect.height * SIZE - SIZE / 2;
  const dist  = Math.sqrt(cx * cx + cy * cy);
  const angle = Math.atan2(cy, cx);

  return _slices.find(s => {
    if (dist < s.rin || dist > s.rout) return false;
    let a = angle;
    while (a < s.start) a += Math.PI * 2;
    return a >= s.start && a <= s.end;
  });
}

function _tipEl() {
  let tip = document.getElementById('arc-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'arc-tip';
    tip.className = 'arc-tip';
    document.body.appendChild(tip);
  }
  return tip;
}
function _hideTip() {
  const t = document.getElementById('arc-tip');
  if (t) { t.classList.remove('on'); t.dataset.key = ''; }
}

// 권수·비율은 가운데 원에 이미 나오므로, 툴팁은 거기 없는 정보(평균 평점)만 보여준다
function _tipHtml(s) {
  const books = getSliceBooks(s.type, s.label);
  const avg = _avg(books);
  const kicker = { major: '주류', sub: '강목', medium: '매체' }[s.type];
  const cta = s.type === 'major' ? '클릭하여 강목 보기'
            : s.type === 'medium' ? (_medium === 'all' ? '클릭하여 이 매체만 보기' : '클릭하여 필터 해제')
            : (_pinned === s.label ? '클릭하여 고정 해제' : '클릭하여 고정');
  return `<div class="arc-tip-kicker">${kicker}</div>` +
    `<div class="arc-tip-name"><i style="background:${s.color}"></i>${s.label}</div>` +
    `<div class="arc-tip-count"><b>${avg ? avg.toFixed(1) : '—'}</b>평균 평점</div>` +
    `<div class="arc-tip-cta">${cta}</div>`;
}

function _bindEvents() {
  const canvas = document.getElementById('arc-canvas');
  if (!canvas) return;
  const tip = _tipEl();

  canvas.onmousemove = e => {
    const s = _sliceAt(canvas, e.clientX, e.clientY);
    const hov = s && s.type !== 'back' ? s : null;
    _setHover(hov);

    if (hov) {
      if (tip.dataset.key !== hov.key) { tip.innerHTML = _tipHtml(hov); tip.dataset.key = hov.key; }
      tip.classList.add('on');
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.min(e.clientX + 18, window.innerWidth - w - 10) + 'px';
      tip.style.top  = Math.max(e.clientY - h - 14, 8) + 'px';
      canvas.style.cursor = 'pointer';
    } else {
      tip.classList.remove('on');
      tip.dataset.key = '';
      canvas.style.cursor = s && s.type === 'back' ? 'zoom-out' : 'default';
    }
  };

  canvas.onmouseleave = () => { _hideTip(); _setHover(null); };

  canvas.onclick = e => {
    const s = _sliceAt(canvas, e.clientX, e.clientY);
    if (!s) return;
    tip.dataset.key = '';          // 클릭 후 툴팁 문구(CTA) 갱신
    if (s.type === 'medium')                    setArcMedium(_medium === s.label ? 'all' : s.label);
    else if (!_drilled && s.type === 'major')   drillArc(s.label);
    else if (_drilled && s.type === 'back')     backArc();
    else if (_drilled && s.type === 'sub')      pinArcSub(_pinned === s.label ? null : s.label);
  };

  canvas.onkeydown = e => {
    if ((e.key === 'Escape' || e.key === 'Backspace') && _drilled) { e.preventDefault(); backArc(); }
  };
}
