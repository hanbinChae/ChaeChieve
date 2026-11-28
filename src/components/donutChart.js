// 장르별 선버스트(도넛) 차트 — 드릴다운 Canvas
// 호버 · 매체 필터(안쪽 링) · 드릴다운 · 강목 고정을 이 파일 안에서 처리한다.

import { MAJOR_COLORS, MUTED, ORANGE, TEAL } from '../constants.js';

const SIZE = 600;
const REDUCE_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const SERIF = '"Noto Serif KR", "Playfair Display", serif';

// ── 월넛 도서관 팔레트 (bookshelf.css 의 호두나무 판자 · 황동 배지 톤) ─────────
const WALNUT = '#2a1a10', CREAM = '#fffaf0', BRASS = '#c9a25a', BRASS_LT = '#f0d58f', LABEL = '#f6e7b9';
const _rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const _mix = (a, b, t) => {
  const A = _rgb(a), B = _rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const _tone = c => _mix(c, WALNUT, 0.3);    // 원색을 호두나무 쪽으로 눌러 깊고 차분하게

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

  _drawBezel(ctx);

  if (total === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.font = '18px Noto Sans KR, sans-serif';
    ctx.fillText('해당 조건의 도서가 없습니다', 0, 6);
    ctx.restore();
    return;
  }

  if (!_drilled) {
    // ── 전체 보기 (바깥: 주류 · 안쪽 가는 링: 매체) ──────────────────
    const R_MAJ_IN = 114, R_MAJ_OUT = 242, R_CENTER = 102, R_MED_MID = 108.5;
    const tree = _buildData(_books);

    let angle = -Math.PI / 2;
    Object.entries(tree).forEach(([med, majObj]) => {
      const medTotal = Object.values(majObj).reduce((s, v) => s + Object.values(v).reduce((a, b) => a + b, 0), 0);
      const medColor = _tone(med === '전자책' ? TEAL : ORANGE);
      const medStart = angle;
      const medEnd   = angle + (medTotal / total) * Math.PI * 2;
      const medKey   = 'm:' + med;
      const mht      = _hoverT[medKey] || 0;

      // 매체 링
      ctx.save();
      ctx.globalAlpha = alphaOf(0.95, mht);
      ctx.beginPath();
      ctx.arc(0, 0, R_MED_MID, medStart, medEnd);
      ctx.lineWidth = 5 + 3 * mht;
      ctx.strokeStyle = medColor;
      ctx.stroke();
      ctx.restore();
      _slices.push({ type: 'medium', key: medKey, label: med, color: medColor,
                     start: medStart, end: medEnd, rin: 103, rout: 113 });

      Object.entries(majObj).forEach(([maj, subObj]) => {
        const majTotal = Object.values(subObj).reduce((a, b) => a + b, 0);
        const majStart = angle;
        const majEnd   = angle + (majTotal / total) * Math.PI * 2;
        const col = _tone(MAJOR_COLORS[maj] || MUTED);
        const ht  = _hoverT[maj] || 0;                 // 팝아웃(라벨 기준)
        const hl  = Math.max(ht, mht);                 // 강조(매체 호버 시 해당 매체 전체)
        _drawSlice(ctx, R_MAJ_IN, R_MAJ_OUT, majStart, majEnd, col, alphaOf(0.96, hl), ht);
        const span = majEnd - majStart;
        const mid  = (majStart + majEnd) / 2;
        ctx.save();
        ctx.globalAlpha = alphaOf(1, hl);
        _drawSliceLabel(ctx, Math.cos(mid) * 14 * ht, Math.sin(mid) * 14 * ht, (R_MAJ_IN + R_MAJ_OUT) / 2, mid,
          maj, span > 0.5 ? 27 : 21, span > 0.2, span, R_MAJ_OUT - R_MAJ_IN);
        ctx.restore();
        _slices.push({ type: 'major', key: maj, label: maj, color: col,
                       start: majStart, end: majEnd, rin: R_MAJ_IN, rout: R_MAJ_OUT });
        angle = majEnd;
      });
    });

    // 중심 — 호두나무 원판. 평소엔 Total, 호버 시 해당 슬라이스 요약
    _drawCenterDisc(ctx, R_CENTER);
    ctx.textAlign = 'center';
    if (_hovered && _hovered.type !== 'sub') {
      const n = getSliceBooks(_hovered.type, _hovered.label).length;
      ctx.fillStyle = BRASS_LT;
      ctx.font = `bold ${_fitFont(ctx, _hovered.label, 23, 150)}px Noto Sans KR, sans-serif`;
      ctx.fillText(_hovered.label, 0, -24);
      ctx.fillStyle = CREAM;
      ctx.font = 'bold 46px Playfair Display, Georgia, serif';
      ctx.fillText(n, 0, 24);
      ctx.fillStyle = 'rgba(255,250,240,.8)';
      ctx.font = '16px Noto Sans KR, sans-serif';
      ctx.fillText(`전체의 ${Math.round(n / total * 100)}%`, 0, 48);
    } else {
      ctx.save();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
      ctx.fillStyle = BRASS_LT;
      ctx.font = `600 17px ${SERIF}`;
      ctx.fillText(_medium === 'all' ? 'TOTAL' : _medium, 0, -16);
      ctx.restore();
      ctx.fillStyle = BRASS_LT;
      ctx.font = 'bold 46px Playfair Display, Georgia, serif';
      ctx.fillText(total, 0, 28);
    }

  } else {
    // ── 드릴다운: 선택된 주류 → 강목 ─────────────────────────────────
    const R_MAJ_OUT = 130, R_SUB_IN = 140, R_SUB_OUT = 242;
    const majColor = _tone(MAJOR_COLORS[_drilled] || MUTED);
    const subBooks = _books.filter(b => (b.major || '기타') === _drilled);
    const subTotal = subBooks.length;

    _drawCenterDisc(ctx, R_MAJ_OUT);
    // 주류 색 인레이 링
    ctx.beginPath();
    ctx.arc(0, 0, R_MAJ_OUT - 15, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = majColor;
    ctx.stroke();

    ctx.textAlign = 'center';
    const act = _hovered && _hovered.type === 'sub' ? _hovered
              : _pinned ? { label: _pinned } : null;
    if (act) {
      const n = getSliceBooks('sub', act.label).length;
      ctx.fillStyle = 'rgba(255,250,240,.72)';
      ctx.font = '14px Noto Sans KR, sans-serif';
      ctx.fillText(_drilled, 0, -36);
      ctx.fillStyle = CREAM;
      ctx.font = `bold ${_fitFont(ctx, act.label, 25, 190)}px Noto Sans KR, sans-serif`;
      ctx.fillText(act.label, 0, -6);
      ctx.font = '18px Noto Sans KR, sans-serif';
      ctx.fillStyle = BRASS_LT;
      ctx.fillText(`${n}권 · ${Math.round(n / subTotal * 100)}%`, 0, 24);
      ctx.font = '13px Noto Sans KR, sans-serif';
      ctx.fillStyle = 'rgba(255,250,240,.62)';
      ctx.fillText('중앙 클릭 · 돌아가기', 0, 48);
    } else {
      ctx.fillStyle = CREAM;
      ctx.font = `bold ${_fitFont(ctx, _drilled, 25, 190)}px Noto Sans KR, sans-serif`;
      ctx.fillText(_drilled, 0, -10);
      ctx.font = '19px Noto Sans KR, sans-serif';
      ctx.fillStyle = BRASS_LT;
      ctx.fillText(subTotal + '권', 0, 20);
      ctx.font = '13px Noto Sans KR, sans-serif';
      ctx.fillStyle = 'rgba(255,250,240,.65)';
      ctx.fillText('← 클릭하여 돌아가기', 0, 46);
    }

    let angle = -Math.PI / 2;
    getArcGroups().forEach(g => {
      const subStart = angle;
      const subEnd   = angle + (g.cnt / subTotal) * Math.PI * 2;
      const ht = _hoverT[g.key] || 0;
      _drawSlice(ctx, R_SUB_IN, R_SUB_OUT, subStart, subEnd, g.color, alphaOf(0.96, ht), ht);
      const span = subEnd - subStart;
      const mid  = (subStart + subEnd) / 2;
      ctx.save();
      ctx.globalAlpha = alphaOf(1, ht);
      _drawSliceLabel(ctx, Math.cos(mid) * 14 * ht, Math.sin(mid) * 14 * ht, (R_SUB_IN + R_SUB_OUT) / 2, mid,
        g.label, span > 0.5 ? 23 : 18, span > 0.18, span, R_SUB_OUT - R_SUB_IN);
      ctx.restore();
      _slices.push({ type: 'sub', key: g.key, label: g.label, color: g.color, cnt: g.cnt,
                     start: subStart, end: subEnd, rin: R_SUB_IN, rout: R_SUB_OUT });
      angle = subEnd;
    });

    _slices.push({ type: 'back', key: 'back', label: 'back', start: 0, end: Math.PI * 2, rin: 0, rout: R_MAJ_OUT });
  }

  ctx.restore();
}

// 호두나무 결 — 살짝 휘어진 가는 줄을 현재 클립 영역에 깐다 (시드 고정이라 매 프레임 같은 무늬)
function _grain(ctx, R, seed, alpha) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.save();
  ctx.lineCap = 'round';
  for (let y = -R; y < R; y += 2.4) {
    const a = rnd();
    ctx.strokeStyle = a > 0.55 ? `rgba(255,222,170,${(alpha * a * 0.2).toFixed(3)})` : `rgba(0,0,0,${(alpha * (1 - a) * 0.9).toFixed(3)})`;
    ctx.lineWidth = 1 + rnd() * 2;
    const amp = 2 + rnd() * 6, ph = rnd() * 6.28, fq = 0.006 + rnd() * 0.012;
    ctx.beginPath();
    for (let x = -R; x <= R; x += 14) {
      const yy = y + Math.sin(x * fq + ph) * amp;
      if (x === -R) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 바깥 호두나무 베젤(나뭇결) + 겹겹의 황동 링, 조각 뒤의 어두운 바탕
function _drawBezel(ctx) {
  const RI = 252, RO = 290;
  const ring = (r, w, c) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };

  const g = ctx.createLinearGradient(-RO, -RO, RO, RO);
  g.addColorStop(0, '#6a4630');
  g.addColorStop(0.5, '#3b2314');
  g.addColorStop(1, '#1f1209');

  ctx.save();
  ctx.shadowColor = 'rgba(20,12,8,.4)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(0, 0, RO, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.save();                                           // 나뭇결
  ctx.beginPath(); ctx.arc(0, 0, RO, 0, Math.PI * 2); ctx.clip();
  _grain(ctx, RO, 7, 0.34);
  ctx.restore();

  ctx.beginPath();                                      // 조각 뒤 어두운 바탕
  ctx.arc(0, 0, RI, 0, Math.PI * 2);
  ctx.fillStyle = '#20120a';
  ctx.fill();

  ring(RO - 1.5, 1.2, 'rgba(250,225,185,.4)');          // 바깥 모서리 하이라이트
  ring(RO - 8, 1.4, 'rgba(201,162,90,.75)');            // 바깥쪽 황동 가는 링
  ring(RI + 12, 1, 'rgba(201,162,90,.5)');              // 안쪽 가는 링
  ring(RI + 5, 1.6, BRASS_LT);                          // 안쪽 두 겹 황동
  ring(RI + 1, 2.6, BRASS);
}

// 중앙 호두나무 원판(나뭇결) + 겹 황동 테두리
function _drawCenterDisc(ctx, r) {
  const g = ctx.createRadialGradient(0, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#4d3422');
  g.addColorStop(1, '#27160a');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  _grain(ctx, r, 23, 0.4);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.6; ctx.strokeStyle = BRASS; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(240,213,143,.5)'; ctx.stroke();
}

function _fitFont(ctx, text, size, maxW) {
  ctx.font = `bold ${size}px Noto Sans KR, sans-serif`;
  const w = ctx.measureText(text).width;
  return w > maxW ? Math.max(11, size * maxW / w) : size;
}

function _drawSlice(ctx, rin, rout, a1, a2, color, alpha = 1, hoverT = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // 호버 시 바깥 방향으로 튀어나오며 부드러운 그림자
  if (hoverT > 0) {
    const midA = (a1 + a2) / 2;
    ctx.translate(Math.cos(midA) * 14 * hoverT, Math.sin(midA) * 14 * hoverT);
    ctx.shadowColor = `rgba(20,12,8,${(0.38 * hoverT).toFixed(3)})`;
    ctx.shadowBlur = 16 * hoverT;
    ctx.shadowOffsetY = 4 * hoverT;
  }

  // 안쪽은 살짝 밝게, 바깥은 호두나무 쪽으로 깊게
  const g = ctx.createRadialGradient(0, 0, rin, 0, 0, rout);
  g.addColorStop(0, _mix(color, CREAM, 0.08));
  g.addColorStop(1, _mix(color, WALNUT, 0.22));

  ctx.beginPath();
  ctx.arc(0, 0, rout, a1, a2);
  ctx.arc(0, 0, rin, a2, a1, true);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = hoverT > 0 ? _mix(BRASS, BRASS_LT, hoverT) : BRASS;   // 황동 구분선 (호버 시 밝게)
  ctx.lineWidth = 1.5 + 1.2 * hoverT;
  ctx.stroke();
  ctx.restore();
}

// 조각 라벨 — 크림색 글자 + 얇은 어두운 외곽선으로 어떤 색 위에서도 읽히게 한다.
// 접선(호를 따라) / 반경(바깥으로 뻗는) 두 방향 후보 중, 글자가 충분히 크면서 가장 수평에 가까운 쪽을 고른다.
function _drawSliceLabel(ctx, cx, cy, r, mid, text, size, show, span, ringW) {
  if (!show) return;
  ctx.save();
  ctx.font = `600 ${size}px ${SERIF}`;
  const w0  = ctx.measureText(text).width;
  const arc = span * r;
  // 글자가 거꾸로 서지 않도록 회전각을 (-90°, 90°] 로 정규화
  const flat = a => { while (a > Math.PI / 2) a -= Math.PI; while (a <= -Math.PI / 2) a += Math.PI; return a; };
  const cands = [
    { rot: flat(mid + Math.PI / 2), fs: Math.min(size, size * arc * 0.9 / w0, ringW * 0.6) },   // 접선
    { rot: flat(mid),               fs: Math.min(size, size * ringW * 0.82 / w0, arc * 0.78) }, // 반경
  ];
  const best = Math.max(cands[0].fs, cands[1].fs);
  const pick = cands.filter(c => c.fs >= best * 0.9).sort((a, b) => Math.abs(a.rot) - Math.abs(b.rot))[0];
  const fs = Math.max(9, pick.fs);

  ctx.translate(cx + r * Math.cos(mid), cy + r * Math.sin(mid));
  ctx.rotate(pick.rot);
  ctx.font = `600 ${fs}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(20,10,4,.65)';       // 외곽선 대신 얇은 그림자로 가독성 확보
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = LABEL;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
// 강목 색: 주류색을 크림/호두나무 쪽으로 번갈아 섞어 불투명한 변주를 만든다
function _variant(base, idx) {
  const steps = [[null, 0], [CREAM, .1], [WALNUT, .22], [CREAM, .18], [WALNUT, .4], [CREAM, .26], [WALNUT, .55], [CREAM, .32]];
  const [c, t] = steps[idx % steps.length];
  return c ? _mix(base, c, t) : base;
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
