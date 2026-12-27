// 진입점: 데이터 로드 → 컴포넌트 렌더 → 이벤트 바인딩

import { populateFilters, renderTable, sortTable } from './components/bookTable.js';
import { renderArc } from './components/donutChart.js';
import { renderYearBar } from './components/lineChart.js';
import { renderGenreRadar } from './components/radarChart.js';
import { renderRatingDonut } from './components/ratingChart.js';
import { buildRankingYearFilter } from './components/ratingCompare.js';
import { renderKPI } from './components/summaryCards.js';
import { bindTimelineToggle, renderTimeline, updateTimelineLegend } from './components/timelineChart.js';
import { fetchBookData, setStatus } from './data/dataFetcher.js';
import { getCompleted } from './data/statsCalculator.js';
import { state } from './state.js';
import { debounce } from './utils.js';
import { initAurora } from './components/auroraHeader.js';
import { renderOnThisDay } from './components/onThisDay.js';
import { renderWorldMap } from './components/worldMap.js';

// ── 데이터 로드 (data.json — GitHub Actions 자동 갱신) ───────────────────────
export async function loadData() {
  const overlay = document.getElementById('loading-overlay');
  try {
    setStatus('loading', '데이터를 불러오는 중…');
    const json = await fetchBookData();

    state.allBooks = Array.isArray(json.books) ? json.books : [];
    const updatedAt = json.updated_at || '';
    const completedCount = state.allBooks.filter(b => b.status === 'O').length;

    setStatus('ok', `${completedCount}권 · 최종 갱신 ${updatedAt} · <a href="#" onclick="event.preventDefault();loadData()" style="color:var(--teal)">새로고침</a>`);
    
    // 오버레이 즉시 해제
    if (overlay) {
      overlay.style.transition = 'opacity 0.3s ease';
      overlay.style.opacity = '0';
      setTimeout(() => { overlay.style.display = 'none'; }, 300);
    }

    try { bindTimelineToggle(); } catch(err) { console.warn('bindTimelineToggle:', err); }
    try { updateTimelineLegend(); } catch(err) { console.warn('updateTimelineLegend:', err); }
    try { buildYearFilters(); } catch(err) { console.warn('buildYearFilters:', err); }
    try { renderAll(); } catch(err) { console.warn('renderAll:', err); }
    try { renderOnThisDay(); } catch(err) { console.warn('renderOnThisDay:', err); }
    try { switchTab(_activeTab, false); } catch(err) { console.warn('switchTab:', err); }
  } catch(e) {
    console.error('Data Load Error:', e);
    setStatus('error', '로드 실패: ' + (e.message || e));
    if (overlay) overlay.style.display = 'none';
  } finally {
    if (overlay) overlay.style.display = 'none';
  }
}

// ── 연도 필터 ─────────────────────────────────────────────────────────────────
function buildYearFilters() {
  const row = document.querySelector('.year-filter');
  row.querySelectorAll('.ybtn:not([data-year="all"])').forEach(b => b.remove());
  const years = [...new Set(state.allBooks.filter(b=>b.status==='O').map(b=>b.year))].filter(Boolean).sort();
  years.forEach(y => {
    const btn = document.createElement('button');
    btn.className = 'ybtn'; btn.dataset.year = y; btn.textContent = y;
    btn.onclick = () => setYear(y);
    row.appendChild(btn);
  });
}
function setYear(y) {
  state.activeYear = y;
  document.querySelectorAll('.year-filter .ybtn').forEach(b => b.classList.toggle('active', b.dataset.year === y));
  state.currentPage = 1;
  renderAll();
}
const allYearBtn = document.querySelector('.year-filter .ybtn[data-year="all"]');
if (allYearBtn) allYearBtn.onclick = () => setYear('all');

// ── 4개 탭 네비게이션 & 라우팅 (Hash Link) ──────────────────────────────────
let _activeTab = 'library';

function initTabNavigation() {
  const tabBtns = document.querySelectorAll('.dash-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      if (targetTab) switchTab(targetTab);
    });
  });

  // URL 해시(#atlas, #stats, #ranking 등) 기반 초기 탭 복원
  const initialHash = (window.location.hash || '').replace('#', '').trim().toLowerCase();
  const validTabs = ['library', 'atlas', 'stats', 'ranking'];
  if (validTabs.includes(initialHash)) {
    switchTab(initialHash, false);
  } else {
    switchTab('library', false);
  }

  // 브라우저 뒤로가기/앞으로가기 지원
  window.addEventListener('hashchange', () => {
    const hash = (window.location.hash || '').replace('#', '').trim().toLowerCase();
    if (validTabs.includes(hash) && hash !== _activeTab) {
      switchTab(hash, false);
    }
  });
}

function switchTab(tabId, updateHash = true) {
  _activeTab = tabId;

  // 1. 탭 버튼 상태 갱신
  document.querySelectorAll('.dash-tab-btn').forEach(btn => {
    const isTarget = btn.dataset.tab === tabId;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
  });

  // 2. 탭 패널 가시성 갱신
  document.querySelectorAll('.tab-pane').forEach(pane => {
    const isTarget = pane.id === `tab-pane-${tabId}`;
    pane.classList.toggle('active', isTarget);
  });

  if (updateHash && window.location.hash !== `#${tabId}`) {
    history.replaceState(null, '', `#${tabId}`);
  }

  // 3. 탭 전환 시 display:none으로 깨질 수 있는 D3/Chart.js 지도 및 차트 리렌더링
  requestAnimationFrame(() => {
    renderTabContent(tabId);
  });
}

function renderTabContent(tabId) {
  const books = getCompleted(state.activeYear);
  try {
    if (tabId === 'library') {
      renderKPI(books);
      renderTable();
    } else if (tabId === 'atlas') {
      renderWorldMap(books);
    } else if (tabId === 'stats') {
      renderTimeline(books);
      renderArc(books);
      renderGenreRadar(books);
      renderRatingDonut(books);
      renderYearBar();
    } else if (tabId === 'ranking') {
      buildRankingYearFilter();
    }
  } catch(err) {
    console.error(`Tab Render Error [${tabId}]:`, err);
  }
}

// ── 전체 렌더 ─────────────────────────────────────────────────────────────────
function renderAll() {
  const books = getCompleted(state.activeYear);
  try { renderKPI(books); } catch(e) { console.warn('renderKPI:', e); }
  try { renderTable(); } catch(e) { console.warn('renderTable:', e); }
  try { populateFilters(); } catch(e) { console.warn('populateFilters:', e); }
  try { renderTimeline(books); } catch(e) { console.warn('renderTimeline:', e); }
  try { renderArc(books); } catch(e) { console.warn('renderArc:', e); }
  try { renderGenreRadar(books); } catch(e) { console.warn('renderGenreRadar:', e); }
  try { renderRatingDonut(books); } catch(e) { console.warn('renderRatingDonut:', e); }
  try { renderYearBar(); } catch(e) { console.warn('renderYearBar:', e); }
  try { renderWorldMap(books); } catch(e) { console.warn('renderWorldMap:', e); }
  try { buildRankingYearFilter(); } catch(e) { console.warn('buildRankingYearFilter:', e); }
}

// ── 이벤트 ────────────────────────────────────────────────────────────────────

document.getElementById('search-input')?.addEventListener('input', debounce(()=>{state.currentPage=1;renderTable();}, 150));
document.getElementById('filter-major')?.addEventListener('change', ()=>{state.currentPage=1;renderTable();});
document.getElementById('filter-medium')?.addEventListener('change',()=>{state.currentPage=1;renderTable();});
document.getElementById('filter-status')?.addEventListener('change',()=>{state.currentPage=1;renderAll();});

window.addEventListener('resize', debounce(()=>{
  const b = getCompleted(state.activeYear);
  if (_activeTab === 'atlas') {
    renderWorldMap(b);
  } else if (_activeTab === 'stats') {
    renderTimeline(b);
    renderArc(b);
  }
}, 200));

// ── 시작 ──────────────────────────────────────────────────────────────────────
window.sortTable = sortTable;
window.loadData = loadData;
window.switchTab = switchTab;

try {
  initTabNavigation();
} catch (e) {
  console.error('initTabNavigation error:', e);
}

try {
  loadData();
} catch (e) {
  console.error('loadData error:', e);
}

// Aurora 헤더 배경
try {
  initAurora();
} catch (e) {
  console.warn('initAurora error:', e);
}
