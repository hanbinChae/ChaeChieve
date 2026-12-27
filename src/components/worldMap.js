// World Literary Atlas — Antique Cartography Map Component (예시 이미지 기반 항해도)
// Google Sheets + GitHub Pages 연동

import { openLibraryCard } from './modals.js';
import { state } from '../state.js';
import { escHtml, parseBookDate } from '../utils.js';

// TopoJSON 캐시 및 인터랙션 상태
let _topoData = null;
let _selectedCountry = null;

// ── 국가별 본토 중심 좌표 (Mainland Coordinates) 매핑 사전 ────────────────────
export const MAINLAND_COORDS = {
  '410': [127.7669, 35.9078], // 대한민국
  '840': [-98.5795, 39.8283], // 미국
  '392': [138.2529, 36.2048], // 일본
  '826': [-3.4360, 55.3781],  // 영국
  '250': [2.2137, 46.2276],   // 프랑스 (본토)
  '276': [10.4515, 51.1657],  // 독일
  '752': [18.6435, 60.1282],  // 스웨덴
  '203': [15.4730, 49.8175],  // 체코
  '300': [21.8243, 39.0742],  // 그리스
  '380': [12.5674, 41.8719],  // 이탈리아
  '724': [-3.7492, 40.4637],  // 스페인
  '643': [37.6173, 55.7558],  // 러시아
  '156': [104.1954, 35.8617], // 중국
  '124': [-106.3468, 56.1304],// 캐나다
  '036': [133.7751, -25.2744],// 호주
  '040': [14.5501, 47.5162],  // 오스트리아
  '756': [8.2275, 46.8182],   // 스위스
  '578': [8.4689, 60.4720],   // 노르웨이
  '356': [78.9629, 20.5937],  // 인도
  '076': [-51.9253, -14.2350],// 브라질
  '528': [5.2913, 52.1326],   // 네덜란드
  '056': [4.4699, 50.5039],   // 벨기에
  '246': [25.7482, 61.9241],  // 핀란드
  '208': [9.5018, 56.2639],   // 덴마크
  '616': [19.1451, 51.9194],  // 폴란드
  '372': [-8.2439, 53.4129],  // 아일랜드
  '620': [-8.2245, 39.3999],  // 포르투갈
  '792': [35.2433, 38.9637],  // 튀르키예
  '360': [113.9213, -0.7893], // 인도네시아
  '704': [108.2772, 14.0583], // 베트남
  '764': [100.9925, 15.8700], // 태국
  '158': [120.9605, 23.6978], // 대만
  '710': [22.9375, -30.5595], // 남아프리카
  '818': [30.8025, 26.8206],  // 이집트
  '032': [-63.6167, -38.4161],// 아르헨티나
  '152': [-71.5430, -35.6751],// 칠레
  '170': [-74.2973, 4.5709],  // 콜롬비아
  '484': [-102.5528, 23.6345],// 멕시코
  '554': [174.8860, -40.9006],// 뉴질랜드
  '376': [34.8516, 31.0461]   // 이스라엘
};

// ── 주요 국가 명칭 및 대륙(Continent: AS, EU, NA, SA, AF, OC) 사전 ─────────────
export const COUNTRY_DICT = {
  '410': { name: '대한민국', en: 'KOREA', continent: 'AS', aliases: ['한국', '대한민국', 'korea', 'south korea'] },
  '840': { name: '미국', en: 'UNITED STATES', continent: 'NA', aliases: ['미국', 'usa', 'united states', 'us', 'america'] },
  '392': { name: '일본', en: 'JAPAN', continent: 'AS', aliases: ['일본', 'japan'] },
  '826': { name: '영국', en: 'UNITED KINGDOM', continent: 'EU', aliases: ['영국', 'uk', 'united kingdom', 'england', 'britain', 'great britain'] },
  '250': { name: '프랑스', en: 'FRANCE', continent: 'EU', aliases: ['프랑스', 'france'] },
  '276': { name: '독일', en: 'GERMANY', continent: 'EU', aliases: ['독일', 'germany'] },
  '752': { name: '스웨덴', en: 'SWEDEN', continent: 'EU', aliases: ['스웨덴', 'sweden'] },
  '203': { name: '체코', en: 'CZECHIA', continent: 'EU', aliases: ['체코', 'czechia', 'czech republic', 'czech'] },
  '300': { name: '그리스', en: 'GREECE', continent: 'EU', aliases: ['그리스', 'greece'] },
  '380': { name: '이탈리아', en: 'ITALY', continent: 'EU', aliases: ['이탈리아', 'italy'] },
  '724': { name: '스페인', en: 'SPAIN', continent: 'EU', aliases: ['스페인', 'spain'] },
  '643': { name: '러시아', en: 'RUSSIA', continent: 'EU', aliases: ['러시아', 'russia', 'russian federation'] },
  '156': { name: '중국', en: 'CHINA', continent: 'AS', aliases: ['중국', 'china'] },
  '124': { name: '캐나다', en: 'CANADA', continent: 'NA', aliases: ['캐나다', 'canada'] },
  '036': { name: '호주', en: 'AUSTRALIA', continent: 'OC', aliases: ['호주', '오스트레일리아', 'australia'] },
  '040': { name: '오스트리아', en: 'AUSTRIA', continent: 'EU', aliases: ['오스트리아', 'austria'] },
  '756': { name: '스위스', en: 'SWITZERLAND', continent: 'EU', aliases: ['스위스', 'switzerland'] },
  '578': { name: '노르웨이', en: 'NORWAY', continent: 'EU', aliases: ['노르웨이', 'norway'] },
  '356': { name: '인도', en: 'INDIA', continent: 'AS', aliases: ['인도', 'india'] },
  '076': { name: '브라질', en: 'BRAZIL', continent: 'SA', aliases: ['브라질', 'brazil'] },
  '528': { name: '네덜란드', en: 'NETHERLANDS', continent: 'EU', aliases: ['네덜란드', 'netherlands'] },
  '056': { name: '벨기에', en: 'BELGIUM', continent: 'EU', aliases: ['벨기에', 'belgium'] },
  '246': { name: '핀란드', en: 'FINLAND', continent: 'EU', aliases: ['핀란드', 'finland'] },
  '208': { name: '덴마크', en: 'DENMARK', continent: 'EU', aliases: ['덴마크', 'denmark'] },
  '616': { name: '폴란드', en: 'POLAND', continent: 'EU', aliases: ['폴란드', 'poland'] },
  '372': { name: '아일랜드', en: 'IRELAND', continent: 'EU', aliases: ['아일랜드', 'ireland'] },
  '620': { name: '포르투갈', en: 'PORTUGAL', continent: 'EU', aliases: ['포르투갈', 'portugal'] },
  '792': { name: '튀르키예', en: 'TURKEY', continent: 'AS', aliases: ['튀르키예', '터키', 'turkey'] },
  '360': { name: '인도네시아', en: 'INDONESIA', continent: 'AS', aliases: ['인도네시아', 'indonesia'] },
  '704': { name: '베트남', en: 'VIETNAM', continent: 'AS', aliases: ['베트남', 'vietnam'] },
  '764': { name: '태국', en: 'THAILAND', continent: 'AS', aliases: ['태국', 'thailand'] },
  '158': { name: '대만', en: 'TAIWAN', continent: 'AS', aliases: ['대만', '타이완', 'taiwan'] },
  '710': { name: '남아프리카', en: 'SOUTH AFRICA', continent: 'AF', aliases: ['남아프리카', '남아공', 'south africa'] },
  '818': { name: '이집트', en: 'EGYPT', continent: 'AF', aliases: ['이집트', 'egypt'] },
  '032': { name: '아르헨티나', en: 'ARGENTINA', continent: 'SA', aliases: ['아르헨티나', 'argentina'] },
  '152': { name: '칠레', en: 'CHILE', continent: 'SA', aliases: ['칠레', 'chile'] },
  '170': { name: '콜롬비아', en: 'COLOMBIA', continent: 'SA', aliases: ['콜롬비아', 'colombia'] },
  '484': { name: '멕시코', en: 'MEXICO', continent: 'NA', aliases: ['멕시코', 'mexico'] },
  '554': { name: '뉴질랜드', en: 'NEW ZEALAND', continent: 'OC', aliases: ['뉴질랜드', 'new zealand'] },
  '376': { name: '이스라엘', en: 'ISRAEL', continent: 'AS', aliases: ['이스라엘', 'israel'] }
};

// 원본 텍스트로부터 매칭되는 ISO 코드 찾기
function resolveIsoCode(rawName) {
  if (!rawName) return null;
  const clean = rawName.toString().trim().toLowerCase();
  for (const [code, info] of Object.entries(COUNTRY_DICT)) {
    if (info.aliases.some(a => clean.includes(a.toLowerCase()))) {
      return code;
    }
  }
  return null;
}

// World TopoJSON 로드
async function loadTopoJSON() {
  if (_topoData) return _topoData;
  try {
    const res = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
    _topoData = await res.json();
    return _topoData;
  } catch (err) {
    console.error('World TopoJSON 로드 실패:', err);
    return null;
  }
}

// ── 컬러 팔레트 (옵션 B: Indigo Navy & Old Gold) 색상 계산 ──────────────────
function getInkColor(count, maxBooks, iso) {
  if (!count) return '#ded2bc'; // 미완독: 옅은 모래색 양피지 톤
  // 오직 최다 완독 국가(TOP REALM)만 빛바랜 올드 골드로 강조
  if (count === maxBooks) return '#c89b3c';
  
  // 그 외 완독 국가: 인디고 네이비 계열 (#3B5B6E ~ #2E4A5C, 독서량에 따라 점진적 농도)
  const ratio = Math.min(count / maxBooks, 1);
  if (ratio < 0.1) return '#3b5b6e';  // 1~2권: 바랜 인디고 네이비
  if (ratio < 0.3) return '#345265';  // 3~10권: 중간 인디고
  return '#2e4a5c';                    // 그 이상: 깊은 잉크 네이비
}

// ── 메인 렌더 함수 ────────────────────────────────────────────────────────────
export async function renderWorldMap(books) {
  const container = document.getElementById('world-map-container');
  if (!container) return;

  if (typeof d3 === 'undefined' || typeof topojson === 'undefined') {
    return;
  }

  const topo = await loadTopoJSON();
  if (!topo) return;

  // 1. 도서 데이터 국가별 집계
  const countryStats = {};
  let totalWithNat = 0;
  let domesticCount = 0;
  let latestCompletedBook = null;

  const validBooks = (books || []).filter(b => b && b.status === 'O');
  // 완독 날짜 기준 최신순 (내림차순) 정렬
  const sortedDesc = [...validBooks].sort((a, b) => parseBookDate(b.date) - parseBookDate(a.date));

  sortedDesc.forEach(b => {
    const rawNat = b.nationality || '';
    const iso = resolveIsoCode(rawNat);
    if (!iso) return;

    totalWithNat++;
    if (iso === '410') domesticCount++;

    if (!countryStats[iso]) {
      const info = COUNTRY_DICT[iso] || { name: rawNat, en: 'TERRITORY' };
      countryStats[iso] = {
        iso,
        name: info.name,
        en: info.en,
        count: 0,
        authors: new Set(),
        ratings: [],
        books: []
      };
    }

    countryStats[iso].count++;
    if (b.author) countryStats[iso].authors.add(b.author);
    if (b.rating) countryStats[iso].ratings.push(b.rating);
    countryStats[iso].books.push(b);

    if (!latestCompletedBook) {
      latestCompletedBook = b;
    }
  });

  // 현재 읽고 있는 가장 최신 책 (status !== 'O' 및 국적 유효 도서) 탐색
  const readingCandidates = (state.allBooks || []).filter(b => b && b.status !== 'O' && b.nationality && resolveIsoCode(b.nationality));
  const currentReadingBook = readingCandidates.length > 0 ? readingCandidates[readingCandidates.length - 1] : null;

  // 상단 지표 3개 업데이트
  const exploredCount = Object.keys(countryStats).length;
  const TOTAL_WORLD_COUNTRIES = 195;
  const worldReachRatio = ((exploredCount / TOTAL_WORLD_COUNTRIES) * 100).toFixed(1);

  let topCountryName = '—';
  let topCountryCount = 0;
  let topCountryIso = '410';
  Object.values(countryStats).forEach(c => {
    if (c.count > topCountryCount) {
      topCountryCount = c.count;
      topCountryName = `${c.name} (${c.count}권)`;
      topCountryIso = c.iso;
    }
  });

  const elExplored = document.getElementById('map-metric-explored');
  const elTop = document.getElementById('map-metric-top');
  const elForeign = document.getElementById('map-metric-foreign');
  const elSubForeign = document.getElementById('map-sub-foreign');

  if (elExplored) elExplored.textContent = `${exploredCount}개국`;
  if (elTop) elTop.textContent = topCountryName;
  if (elForeign) elForeign.textContent = `${worldReachRatio}%`;
  if (elSubForeign) elSubForeign.textContent = `${exploredCount} / ${TOTAL_WORLD_COUNTRIES} Nations`;

  // 2. SVG 캔버스 구성 (가로폭 100% 확대)
  const svg = d3.select('#world-map-svg');
  svg.selectAll('*').remove();

  const wrapEl = document.querySelector('.rdr-canvas-wrap');
  const width = wrapEl ? Math.max(wrapEl.clientWidth, 600) : 920;
  const height = width * 0.49;
  svg.attr('viewBox', `0 0 ${width} ${height}`);

  // Natural Earth 투영법
  const projection = d3.geoNaturalEarth1()
    .scale(width / 5.5)
    .translate([width / 2, height / 1.8]);

  const pathGenerator = d3.geoPath().projection(projection);

  // 바다 (Sphere)
  svg.append('path')
    .datum({ type: 'Sphere' })
    .attr('class', 'map-sphere')
    .attr('d', pathGenerator);

  // 위경도선 (Graticule)
  const graticule = d3.geoGraticule10();
  svg.append('path')
    .datum(graticule)
    .attr('class', 'map-graticule')
    .attr('d', pathGenerator);

  // TopoJSON GeoJSON feature 추출
  const countriesGeo = topojson.feature(topo, topo.objects.countries).features;
  const maxBooks = Math.max(...Object.values(countryStats).map(c => c.count), 1);

  // 3. 툴팁 엘리먼트
  let tooltip = d3.select('#rdr-map-tooltip');
  if (tooltip.empty()) {
    tooltip = d3.select(container)
      .append('div')
      .attr('id', 'rdr-map-tooltip')
      .attr('class', 'map-tooltip');
  }

  // 4. 국가 패스 렌더링
  const gCountries = svg.append('g').attr('class', 'rdr-countries-layer');

  gCountries.selectAll('path')
    .data(countriesGeo)
    .enter()
    .append('path')
    .attr('class', d => {
      const code = String(d.id).padStart(3, '0');
      const has = countryStats[code] && countryStats[code].count > 0;
      const isSel = _selectedCountry === code;
      return `rdr-country-path ${has ? 'explored' : 'unexplored'} ${isSel ? 'selected-country' : ''}`;
    })
    .attr('d', pathGenerator)
    .attr('fill', d => {
      const code = String(d.id).padStart(3, '0');
      const stats = countryStats[code];
      return getInkColor(stats ? stats.count : 0, maxBooks, code);
    })
    .on('mouseenter', function(event, d) {
      const code = String(d.id).padStart(3, '0');
      const stats = countryStats[code];
      const info = COUNTRY_DICT[code];
      const cName = info ? info.name : (d.properties?.name || '미탐험 지역');

      if (stats && stats.count > 0) {
        const recentBook = stats.books[0];
        const recentTitle = recentBook ? recentBook.title : '—';
        const recentAuthor = recentBook ? recentBook.author : '—';

        tooltip.html(`
          <div class="map-tooltip-header">
            <span class="map-tooltip-name">${escHtml(cName)}</span>
            <span class="map-tooltip-count">${stats.count}권</span>
          </div>
          <div class="map-tooltip-recent">
            <strong>최근 완독:</strong> 『${escHtml(recentTitle)}』<br>
            <span style="color:#7a6350;">저자: ${escHtml(recentAuthor)}</span>
          </div>
        `);
      } else {
        tooltip.html(`
          <div class="map-tooltip-header">
            <span class="map-tooltip-name">${escHtml(cName)}</span>
            <span style="font-size:0.68rem;color:#7a6350;">미탐험</span>
          </div>
        `);
      }

      tooltip.classed('visible', true);
      updateTooltipPos(event, container, tooltip);
    })
    .on('mousemove', function(event) {
      updateTooltipPos(event, container, tooltip);
    })
    .on('mouseleave', function() {
      tooltip.classed('visible', false);
    })
    .on('click', function(event, d) {
      const code = String(d.id).padStart(3, '0');
      const stats = countryStats[code];
      if (!stats || stats.count === 0) return;

      if (_selectedCountry === code) {
        _selectedCountry = null;
      } else {
        _selectedCountry = code;
      }
      renderWorldMap(books);
    });

  // 5. 단일 활성 항해 경로 렌더링 (마지막 완독 국가 ⟶ 현재 읽고 있는 책의 국가)
  renderActiveVoyageRoute(svg, projection, latestCompletedBook, currentReadingBook, tooltip, container);

  // 6. 앤틱 장식 요소 (포커스 국가 리본 배너)
  renderCartographicDecorations(svg, projection, countryStats, topCountryIso);

  // 7. 하단 가로형 탐험 일지 패널 갱신
  updateJournalShelf(countryStats, latestCompletedBook, currentReadingBook, totalWithNat, books);

  // 8. 지도 좌측 하단 앤틱 독서 항해표 인셋 카드 갱신
  updateVoyageManifestCorner(latestCompletedBook, currentReadingBook);
}

// ── 지도 좌측 하단 앤틱 독서 항해표 (Voyage Manifest Corner Inset) ───────────
function updateVoyageManifestCorner(lastBook, currentBook) {
  const manifestEl = document.getElementById('rdr-voyage-manifest');
  if (!manifestEl) return;

  if (!lastBook) {
    manifestEl.style.display = 'none';
    return;
  }
  manifestEl.style.display = 'block';

  const startIso = resolveIsoCode(lastBook.nationality);
  const startCountryInfo = (startIso && COUNTRY_DICT[startIso]) || { name: lastBook.nationality || '대한민국', continent: 'AS' };

  let destIso = null;
  let destCountryInfo = null;
  if (currentBook) {
    destIso = resolveIsoCode(currentBook.nationality);
    destCountryInfo = (destIso && COUNTRY_DICT[destIso]) || { name: currentBook.nationality || '목적지', continent: 'AS' };
  }

  const startContinent = startCountryInfo.continent || 'AS';
  const destContinent = destCountryInfo ? (destCountryInfo.continent || 'AS') : startContinent;
  const isLand = (startContinent === destContinent);

  // 모드별 SVG 미니 아이콘 및 라벨
  const trainIconSvg = `
    <svg viewBox="0 0 28 14" width="18" height="9" aria-hidden="true" style="display:inline-block;vertical-align:middle;">
      <path d="M 3 11 L 3 6 L 16 6 L 16 3 L 23 3 L 23 11 Z" fill="#3b2f26"/>
      <rect x="18" y="4.5" width="3" height="3" fill="#f5eedc"/>
      <rect x="6.5" y="1" width="3.5" height="1.5" fill="#d4a346"/>
      <path d="M 7 6 L 7 2 L 9.5 2 L 9.5 6 Z" fill="#3b2f26"/>
      <circle cx="5" cy="11.5" r="2" fill="#d4a346" stroke="#2b221b" stroke-width="0.7"/>
      <circle cx="11" cy="11.5" r="2" fill="#d4a346" stroke="#2b221b" stroke-width="0.7"/>
      <circle cx="17" cy="11.5" r="2" fill="#d4a346" stroke="#2b221b" stroke-width="0.7"/>
    </svg>
  `;

  const steamerIconSvg = `
    <svg viewBox="0 0 28 14" width="18" height="9" aria-hidden="true" style="display:inline-block;vertical-align:middle;">
      <path d="M 2 11 C 5 14 21 14 25 11 L 23 8 L 4 8 Z" fill="#3b2f26"/>
      <rect x="6" y="5.5" width="15" height="2.5" fill="#f5eedc" stroke="#3b2f26" stroke-width="0.6"/>
      <rect x="9.5" y="0.5" width="1.8" height="3.5" fill="#3b2f26"/>
      <rect x="14.5" y="0.5" width="1.8" height="3.5" fill="#3b2f26"/>
      <rect x="9" y="0" width="2.8" height="0.8" fill="#d4a346"/>
      <rect x="14" y="0" width="2.8" height="0.8" fill="#d4a346"/>
      <circle cx="13.5" cy="10" r="3.2" fill="#d4a346" stroke="#2b221b" stroke-width="0.8"/>
    </svg>
  `;

  const anchorIconSvg = `
    <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true" style="display:inline-block;vertical-align:middle;">
      <circle cx="7" cy="7" r="6" fill="none" stroke="#d4a346" stroke-width="1.2"/>
      <circle cx="7" cy="7" r="2.5" fill="#3b2f26"/>
    </svg>
  `;

  let modeBadgeHtml = '';
  let toRowHtml = '';

  if (currentBook && destCountryInfo) {
    if (startIso && destIso && startIso === destIso) {
      modeBadgeHtml = `<span class="rdr-manifest-mode-badge">${anchorIconSvg} 정박 중</span>`;
      toRowHtml = `
        <div class="rdr-manifest-row">
          <span class="rdr-manifest-tag">READ</span>
          <div class="rdr-manifest-content">
            <span class="rdr-manifest-country">[${escHtml(destCountryInfo.name)}]</span>
            <span class="rdr-manifest-book">『${escHtml(currentBook.title)}』</span>
            <span class="rdr-manifest-sub">(독서 진행 중)</span>
          </div>
        </div>
      `;
    } else {
      const modeIcon = isLand ? trainIconSvg : steamerIconSvg;
      const modeName = isLand ? '대륙 철도' : '대양 항해';
      modeBadgeHtml = `<span class="rdr-manifest-mode-badge">${modeIcon} ${modeName}</span>`;
      toRowHtml = `
        <div class="rdr-manifest-row">
          <span class="rdr-manifest-tag">TO</span>
          <div class="rdr-manifest-content">
            <span class="rdr-manifest-country">[${escHtml(destCountryInfo.name)}]</span>
            <span class="rdr-manifest-book">『${escHtml(currentBook.title)}』</span>
            <span class="rdr-manifest-sub">(독서 진행 중)</span>
          </div>
        </div>
      `;
    }
  } else {
    modeBadgeHtml = `<span class="rdr-manifest-mode-badge">${anchorIconSvg} 최종 기항지</span>`;
  }

  manifestEl.innerHTML = `
    <div class="rdr-manifest-header">
      <span class="rdr-manifest-title">VOYAGE MANIFEST</span>
      ${modeBadgeHtml}
    </div>
    <div class="rdr-manifest-list">
      <div class="rdr-manifest-row">
        <span class="rdr-manifest-tag">FROM</span>
        <div class="rdr-manifest-content">
          <span class="rdr-manifest-country">[${escHtml(startCountryInfo.name)}]</span>
          <span class="rdr-manifest-book">『${escHtml(lastBook.title)}』</span>
          <span class="rdr-manifest-sub">(${lastBook.date ? lastBook.date.split('.')[0].trim() + '년 완독' : '완독'})</span>
        </div>
      </div>
      ${toRowHtml}
    </div>
  `;
}

// ── 단일 활성 항해/철도 경로 (Single Active Route) 렌더링 ────────────────────
function renderActiveVoyageRoute(svg, projection, lastBook, currentBook, tooltip, container) {
  if (!lastBook) return;

  const startIso = resolveIsoCode(lastBook.nationality);
  if (!startIso) return;

  const startCoords = MAINLAND_COORDS[startIso];
  if (!startCoords) return;

  const startPos = projection(startCoords);
  if (!startPos) return;

  const [x1, y1] = startPos;
  const startCountryInfo = COUNTRY_DICT[startIso] || { name: lastBook.nationality || '출발지', continent: 'AS' };

  const gRoute = svg.append('g').attr('class', 'rdr-active-voyage-layer');

  // 도착지(현재 읽는 도서) 파악
  let destIso = null;
  let destCoords = null;
  let destPos = null;
  let destCountryInfo = null;

  if (currentBook) {
    destIso = resolveIsoCode(currentBook.nationality);
    if (destIso && MAINLAND_COORDS[destIso]) {
      destCoords = MAINLAND_COORDS[destIso];
      destPos = projection(destCoords);
      destCountryInfo = COUNTRY_DICT[destIso] || { name: currentBook.nationality || '도착지', continent: 'AS' };
    }
  }

  // ── 예외 1: 현재 읽고 있는 책이 없거나 국적이 확인되지 않을 때 ─────────────
  if (!currentBook || !destPos) {
    const gAnchor = gRoute.append('g')
      .attr('class', 'rdr-anchor-marker')
      .attr('transform', `translate(${x1}, ${y1})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (event) => {
        tooltip.html(`
          <div class="map-tooltip-header">
            <span class="map-tooltip-name">LAST VOYAGE · 마지막 정박지</span>
          </div>
          <div class="map-tooltip-recent">
            <strong>정박 국가:</strong> ${escHtml(startCountryInfo.name)}<br>
            <strong>마지막 완독:</strong> 『${escHtml(lastBook.title)}』<br>
            <span style="color:#7a6350;">완독일: ${escHtml(lastBook.date || '—')}</span>
          </div>
        `);
        tooltip.classed('visible', true);
        updateTooltipPos(event, container, tooltip);
      })
      .on('mousemove', (event) => updateTooltipPos(event, container, tooltip))
      .on('mouseleave', () => tooltip.classed('visible', false));

    gAnchor.append('circle').attr('r', 3.5).attr('class', 'rdr-anchor-pin');
    gAnchor.append('path')
      .attr('d', 'M 0 -8 L 0 4 M -5 0 C -5 6 5 6 5 0 M -3 -5 L 3 -5 M -1 -8 A 1.5 1.5 0 1 1 1 -8 A 1.5 1.5 0 1 1 -1 -8')
      .attr('stroke', '#3b2f26')
      .attr('stroke-width', 1.2)
      .attr('fill', 'none');
    return;
  }

  const [x2, y2] = destPos;

  // ── 예외 2: 출발지와 도착지가 동일한 국가일 때 ─────────────────────────────
  if (startIso === destIso) {
    const gDocked = gRoute.append('g')
      .attr('class', 'rdr-docked-marker')
      .attr('transform', `translate(${x1}, ${y1})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (event) => {
        tooltip.html(`
          <div class="map-tooltip-header">
            <span class="map-tooltip-name">CURRENT VOYAGE · 정박 중</span>
          </div>
          <div class="map-tooltip-recent">
            <strong>현재 독서 국가:</strong> ${escHtml(startCountryInfo.name)}<br>
            <strong style="color:#a88338;">진행 도서:</strong> 『${escHtml(currentBook.title)}』 <span style="font-size:0.68rem;color:#7a6350;">(독서 진행 중)</span><br>
            <span style="color:#7a6350;">저자: ${escHtml(currentBook.author || '작자 미상')}</span>
          </div>
        `);
        tooltip.classed('visible', true);
        updateTooltipPos(event, container, tooltip);
      })
      .on('mousemove', (event) => updateTooltipPos(event, container, tooltip))
      .on('mouseleave', () => tooltip.classed('visible', false));

    gDocked.append('circle').attr('class', 'rdr-ripple-ring').attr('r', 6);
    gDocked.append('circle').attr('class', 'rdr-ripple-ring delay').attr('r', 6);
    gDocked.append('circle').attr('class', 'rdr-dest-dot').attr('r', 3.5);
    return;
  }

  // ── 대륙 기준 분기: 같은 대륙 = 육로(기차) / 다른 대륙 = 해로(퀸즈호 증기선) ───
  const startContinent = startCountryInfo.continent || 'AS';
  const destContinent = destCountryInfo.continent || 'AS';
  const isLandRoute = (startContinent === destContinent);

  // 2차 베지어 곡선 제어점 계산 (육로는 완만한 레일 곡선, 해로는 큰 호)
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);

  const curvature = isLandRoute
    ? Math.min(Math.max(dist * 0.08, 8), 24)
    : Math.min(Math.max(dist * 0.22, 25), 85);

  let nx = -dy / dist;
  let ny = dx / dist;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const cx = mx + nx * curvature;
  const cy = my + ny * curvature;

  const pathD = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;

  // 1. 경로 패스 렌더링 (육로: 레일 침목 + 레일선 / 해로: 점선 항로)
  if (isLandRoute) {
    gRoute.append('path')
      .attr('class', 'rdr-railway-track-bg')
      .attr('d', pathD);

    gRoute.append('path')
      .attr('id', 'rdr-active-voyage-path')
      .attr('class', 'rdr-railway-route-path')
      .attr('d', pathD)
      .on('mouseenter', (event) => showTravelTooltip(event))
      .on('mousemove', (event) => updateTooltipPos(event, container, tooltip))
      .on('mouseleave', () => tooltip.classed('visible', false));
  } else {
    gRoute.append('path')
      .attr('id', 'rdr-active-voyage-path')
      .attr('class', 'rdr-active-route-path')
      .attr('d', pathD)
      .on('mouseenter', (event) => showTravelTooltip(event))
      .on('mousemove', (event) => updateTooltipPos(event, container, tooltip))
      .on('mouseleave', () => tooltip.classed('visible', false));
  }

  // 2. 출발지 마커
  const gStart = gRoute.append('g')
    .attr('class', 'rdr-start-marker')
    .attr('transform', `translate(${x1}, ${y1})`);

  gStart.append('circle').attr('r', 3.2).attr('class', 'rdr-anchor-pin');
  gStart.append('path')
    .attr('d', isLandRoute ? 'M -3 0 L 3 0 M 0 -3 L 0 3' : 'M 0 -6 L 0 2 M -4 -1 C -4 4 4 4 4 -1 M -2 -3 L 2 -3')
    .attr('stroke', '#3b2f26')
    .attr('stroke-width', 1.1)
    .attr('fill', 'none');

  // 3. 도착지 마커 (올드 골드 링 펄스 애니메이션)
  const gDest = gRoute.append('g')
    .attr('class', 'rdr-dest-marker')
    .attr('transform', `translate(${x2}, ${y2})`);

  gDest.append('circle').attr('class', 'rdr-ripple-ring').attr('r', 6);
  gDest.append('circle').attr('class', 'rdr-ripple-ring delay').attr('r', 6);
  gDest.append('circle').attr('class', 'rdr-dest-dot').attr('r', 3.5);

  // 4. 이동 아이콘 (기차 or 퀸즈호 외륜 증기선) + 수평 유지(rotate="0") + 크림색 Halo
  const gVehicle = gRoute.append('g')
    .attr('class', 'rdr-travel-vehicle')
    .on('mouseenter', (event) => showTravelTooltip(event))
    .on('mousemove', (event) => updateTooltipPos(event, container, tooltip))
    .on('mouseleave', () => tooltip.classed('visible', false));

  if (isLandRoute) {
    // ── 증기 기관차 (Steam Locomotive) SVG ──
    const trainG = gVehicle.append('g').attr('transform', 'scale(1.2) translate(-14, -10)');

    // 크림색 외곽 Halo 레이어 (가시성 확보)
    trainG.append('path')
      .attr('d', 'M 2 12 L 2 6 L 8 6 L 8 2 L 11 2 L 11 6 L 18 6 L 18 3 L 25 3 L 25 12 Z')
      .attr('stroke', '#f4ede0')
      .attr('stroke-width', 2.8)
      .attr('stroke-linejoin', 'round')
      .attr('fill', 'none');

    // 보일러 & 운전실 본체 (세피아 차콜)
    trainG.append('path')
      .attr('d', 'M 3 11 L 3 7 L 18 7 L 18 4 L 24 4 L 24 11 Z')
      .attr('fill', '#2b221b');

    // 운전실 창문 (양피지 톤)
    trainG.append('rect')
      .attr('x', 19.5).attr('y', 5.5).attr('width', 3).attr('height', 3)
      .attr('fill', '#f5eedc');

    // 연통 및 전조등 림 (올드 골드)
    trainG.append('path')
      .attr('d', 'M 7 7 L 7 2.5 L 10 2.5 L 10 7 Z')
      .attr('fill', '#2b221b');
    trainG.append('rect')
      .attr('x', 6.5).attr('y', 1.8).attr('width', 4).attr('height', 1)
      .attr('fill', '#d4a346');
    trainG.append('circle')
      .attr('cx', 2).attr('cy', 8).attr('r', 1.2)
      .attr('fill', '#d4a346');

    // 증기 연기 퍼프 (세피아 크림)
    trainG.append('circle').attr('cx', 8.5).attr('cy', -0.5).attr('r', 1.8).attr('fill', '#e6dcce').attr('opacity', 0.85);
    trainG.append('circle').attr('cx', 12.5).attr('cy', -2).attr('r', 2.2).attr('fill', '#ded2bc').attr('opacity', 0.7);

    // 올드 골드 바퀴 3쌍
    trainG.append('circle').attr('cx', 6).attr('cy', 12).attr('r', 2.2).attr('fill', '#d4a346').attr('stroke', '#2b221b').attr('stroke-width', 0.8);
    trainG.append('circle').attr('cx', 12).attr('cy', 12).attr('r', 2.2).attr('fill', '#d4a346').attr('stroke', '#2b221b').attr('stroke-width', 0.8);
    trainG.append('circle').attr('cx', 18).attr('cy', 12).attr('r', 2.2).attr('fill', '#d4a346').attr('stroke', '#2b221b').attr('stroke-width', 0.8);

    // 피스톤 연결봉
    trainG.append('line').attr('x1', 6).attr('y1', 12).attr('x2', 18).attr('y2', 12).attr('stroke', '#2b221b').attr('stroke-width', 0.8);
  } else {
    // ── 퀸즈호 스타일 외륜 증기선 (Queen Paddle Steamer) SVG ──
    const shipG = gVehicle.append('g').attr('transform', 'scale(1.2) translate(-15, -11)');

    // 크림색 외곽 Halo 레이어
    shipG.append('path')
      .attr('d', 'M 2 12 C 5 16 23 16 28 12 L 26 8 L 4 8 Z')
      .attr('stroke', '#f4ede0')
      .attr('stroke-width', 2.8)
      .attr('stroke-linejoin', 'round')
      .attr('fill', 'none');

    // 선체 (세피아 차콜)
    shipG.append('path')
      .attr('d', 'M 3 11 C 6 15 22 15 27 11 L 25 8 L 5 8 Z')
      .attr('fill', '#2b221b');

    // 다층 갑판 / 선실 (크림 화이트)
    shipG.append('rect')
      .attr('x', 7).attr('y', 5).attr('width', 16).attr('height', 3)
      .attr('fill', '#f5eedc')
      .attr('stroke', '#2b221b')
      .attr('stroke-width', 0.7);

    shipG.append('rect')
      .attr('x', 10).attr('y', 2.5).attr('width', 10).attr('height', 2.5)
      .attr('fill', '#f5eedc')
      .attr('stroke', '#2b221b')
      .attr('stroke-width', 0.7);

    // 쌍굴뚝 (Twin Smokestacks)
    shipG.append('rect').attr('x', 11.5).attr('y', -1.5).attr('width', 2).attr('height', 4).attr('fill', '#2b221b');
    shipG.append('rect').attr('x', 16.5).attr('y', -1.5).attr('width', 2).attr('height', 4).attr('fill', '#2b221b');
    // 굴뚝 올드 골드 림
    shipG.append('rect').attr('x', 11).attr('y', -2.2).attr('width', 3).attr('height', 0.8).attr('fill', '#d4a346');
    shipG.append('rect').attr('x', 16).attr('y', -2.2).attr('width', 3).attr('height', 0.8).attr('fill', '#d4a346');

    // 증기 연기 구름
    shipG.append('circle').attr('cx', 12.5).attr('cy', -4.2).attr('r', 1.8).attr('fill', '#ded2bc').attr('opacity', 0.75);
    shipG.append('circle').attr('cx', 17.5).attr('cy', -4.2).attr('r', 1.8).attr('fill', '#ded2bc').attr('opacity', 0.75);

    // 중앙 대형 올드 골드 외륜 바퀴 (Paddle Wheel)
    shipG.append('circle')
      .attr('cx', 15).attr('cy', 10).attr('r', 3.8)
      .attr('fill', '#d4a346')
      .attr('stroke', '#2b221b')
      .attr('stroke-width', 0.9);
    shipG.append('circle')
      .attr('cx', 15).attr('cy', 10).attr('r', 1.5)
      .attr('fill', '#2b221b');
    // 바퀴 살
    shipG.append('line').attr('x1', 11.5).attr('y1', 10).attr('x2', 18.5).attr('y2', 10).attr('stroke', '#2b221b').attr('stroke-width', 0.7);
    shipG.append('line').attr('x1', 15).attr('y1', 6.5).attr('x2', 15).attr('y2', 13.5).attr('stroke', '#2b221b').attr('stroke-width', 0.7);
  }

  // 항상 수평 유지: rotate="0"
  gVehicle.append('animateMotion')
    .attr('dur', isLandRoute ? '20s' : '22s')
    .attr('repeatCount', 'indefinite')
    .attr('rotate', '0')
    .append('mpath')
    .attr('href', '#rdr-active-voyage-path');

  function showTravelTooltip(event) {
    const modeTitle = isLandRoute ? '대륙 철도 이동' : '대양 횡단 항해';
    const actionLabel = isLandRoute ? '철도 이동 중' : '항해 중';

    tooltip.html(`
      <div class="map-tooltip-header">
        <span class="map-tooltip-name">CURRENT VOYAGE · ${modeTitle}</span>
      </div>
      <div class="map-tooltip-recent">
        <strong>${actionLabel}:</strong> ${escHtml(startCountryInfo.name)} ⟶ ${escHtml(destCountryInfo.name)}<br>
        <strong style="color:#a88338;">목적지 도서:</strong> 『${escHtml(currentBook.title)}』 <span style="font-size:0.68rem;color:#7a6350;">(독서 진행 중)</span><br>
        <span style="color:#7a6350;">저자: ${escHtml(currentBook.author || '작자 미상')}</span>
      </div>
    `);
    tooltip.classed('visible', true);
    updateTooltipPos(event, container, tooltip);
  }
}

// ── 앤틱 장식 요소 렌더링 (포커스 국가 리본 라벨) ──────────────────────────
function renderCartographicDecorations(svg, projection, countryStats, topIso) {
  const gDeco = svg.append('g').attr('class', 'rdr-deco-layer');

  // 1. 대서양 범선 일러스트 (Tall Ship / Caravel) — 좌표: [-32, 28]
  const shipPos = projection([-32, 28]);
  if (shipPos) {
    const [sx, sy] = shipPos;
    const gShip = gDeco.append('g')
      .attr('transform', `translate(${sx}, ${sy}) scale(0.65)`)
      .attr('opacity', 0.85);

    // 돛단배 실루엣 SVG
    gShip.append('path')
      .attr('d', 'M -12 6 C -8 11 8 11 14 6 L 11 3 L -10 3 Z')
      .attr('fill', '#4a3b31');
    gShip.append('path')
      .attr('d', 'M 0 3 L 0 -14 M 0 -14 L 8 -10 L 0 -5 M 0 -14 L -7 -9 L 0 -3 M 8 3 L 8 -10 L 14 -7 L 8 -3')
      .attr('stroke', '#4a3b31')
      .attr('stroke-width', 1.2)
      .attr('fill', '#f5eedc')
      .attr('fill-opacity', 0.8);
    gShip.append('path')
      .attr('d', 'M -14 7 C -6 8 8 8 16 7')
      .attr('stroke', '#c2b39c')
      .attr('stroke-width', 0.8)
      .attr('fill', 'none');
  }

  // 2. 포커스/최다 완독국 앤틱 리본 라벨 배너 (대한민국 등)
  const targetIso = _selectedCountry || topIso;
  const targetStats = countryStats[targetIso];
  const targetCoords = MAINLAND_COORDS[targetIso];

  if (targetStats && targetCoords) {
    const pos = projection(targetCoords);
    if (pos) {
      const [tx, ty] = pos;
      // 동아시아(한국 등)의 경우 우측 하단에 자연스럽게 배치
      const offsetX = targetIso === '410' ? 22 : 18;
      const offsetY = targetIso === '410' ? 8 : -14;

      const gRibbon = gDeco.append('g')
        .attr('class', 'rdr-map-ribbon-label')
        .attr('transform', `translate(${tx + offsetX}, ${ty + offsetY})`);

      // 리본 배경 패스
      gRibbon.append('path')
        .attr('d', 'M -2 -14 L 68 -14 L 62 -2 L 68 10 L -2 10 L 4 -2 Z')
        .attr('fill', '#f7f1e3')
        .attr('stroke', '#5c4a3d')
        .attr('stroke-width', 1);

      // 리본 꼬리 음영
      gRibbon.append('path')
        .attr('d', 'M -2 10 L -6 14 L -2 14 Z')
        .attr('fill', '#8c735a');

      // 국가명 영문 (KOREA 등)
      gRibbon.append('text')
        .attr('x', 31)
        .attr('y', -3)
        .attr('text-anchor', 'middle')
        .attr('font-family', "'Cinzel', serif")
        .attr('font-size', '7.5px')
        .attr('font-weight', '800')
        .attr('fill', '#2b221b')
        .attr('letter-spacing', '0.08em')
        .text(targetStats.en || targetStats.name);

      // 한글명 + 권수 (대한민국 (69권))
      gRibbon.append('text')
        .attr('x', 31)
        .attr('y', 6.5)
        .attr('text-anchor', 'middle')
        .attr('font-family', "'Noto Serif KR', serif")
        .attr('font-size', '6.2px')
        .attr('font-weight', '700')
        .attr('fill', '#5c4a3d')
        .text(`${targetStats.name} (${targetStats.count}권)`);
    }
  }
}

// ── 하단 가로형 독서 탐험 일지 (Expedition Journal Shelf) 갱신 ────────────────
function updateJournalShelf(countryStats, latestCompletedBook, currentReadingBook, totalLogged, books) {
  const heading = document.getElementById('journal-heading');
  const content = document.getElementById('journal-content');
  const resetBtn = document.getElementById('journal-close-btn');

  if (!content) return;

  if (resetBtn) {
    resetBtn.onclick = (e) => {
      e.stopPropagation();
      _selectedCountry = null;
      renderWorldMap(books);
    };
  }

  // 1. 특정 국가 선택 상태: 해당 국가의 완독 도서 목록 및 통계 표시
  if (_selectedCountry && countryStats[_selectedCountry]) {
    const stats = countryStats[_selectedCountry];
    if (heading) heading.textContent = `${stats.name} (${stats.en})`;
    if (resetBtn) resetBtn.style.display = 'inline-block';

    const avgRating = stats.ratings.length
      ? (stats.ratings.reduce((a, b) => a + b, 0) / stats.ratings.length).toFixed(1)
      : '—';
    const topAuthors = Array.from(stats.authors).slice(0, 3).join(', ');

    const bookCardsHtml = stats.books.map((b, idx) => `
      <div class="journal-shelf-book-card" data-bidx="${idx}">
        <span class="journal-shelf-book-title">『${escHtml(b.title)}』</span>
        <div class="journal-shelf-book-sub">
          <span>${escHtml(b.author || '작자 미상')}</span>
          <span>${b.date || ''}</span>
        </div>
      </div>
    `).join('');

    content.innerHTML = `
      <div class="journal-shelf-detail">
        <div class="journal-shelf-detail-meta">
          <div><strong style="color:#7a6350;">완독 도서:</strong> <span style="font-weight:800;color:#2b221b;">${stats.count}권</span></div>
          <div><strong style="color:#7a6350;">평균 별점:</strong> <span style="font-weight:800;color:#2b221b;">★ ${avgRating}</span></div>
          <div><strong style="color:#7a6350;">대표 작가:</strong> <span style="font-weight:700;color:#2b221b;">${escHtml(topAuthors)}</span></div>
        </div>
        <div class="journal-shelf-books-grid">
          ${bookCardsHtml}
        </div>
      </div>
    `;

    content.querySelectorAll('.journal-shelf-book-card').forEach(el => {
      el.addEventListener('click', () => {
        const bidx = parseInt(el.dataset.bidx, 10);
        const bookObj = stats.books[bidx];
        if (bookObj) openLibraryCard(bookObj);
      });
    });
  }
  // 2. 기본 상태: 전체 탐험 요약 및 CURRENT VOYAGE 항해 정보 1줄
  else {
    if (heading) heading.textContent = '독서 탐험 일지';
    if (resetBtn) resetBtn.style.display = 'none';

    // 출발 및 도착 국가 명칭 및 대륙 정리
    const startIso = latestCompletedBook ? resolveIsoCode(latestCompletedBook.nationality) : null;
    const startCountryName = (startIso && COUNTRY_DICT[startIso]?.name) || latestCompletedBook?.nationality || '대한민국';
    const startContinent = (startIso && COUNTRY_DICT[startIso]?.continent) || 'AS';

    const destIso = currentReadingBook ? resolveIsoCode(currentReadingBook.nationality) : null;
    const destCountryName = (destIso && COUNTRY_DICT[destIso]?.name) || currentReadingBook?.nationality || null;
    const destContinent = (destIso && COUNTRY_DICT[destIso]?.continent) || 'AS';

    const isLand = (startContinent === destContinent);
    const actionLabel = isLand ? '철도 이동 중' : '항해 중';
    const vTag = isLand ? 'RAILWAY EXPEDITION' : 'CURRENT VOYAGE';

    let voyageHtml = '';
    if (currentReadingBook && destCountryName) {
      if (startIso && destIso && startIso === destIso) {
        voyageHtml = `
          <div class="journal-shelf-voyage-row">
            <span class="vtag">CURRENT VOYAGE</span>
            <span class="vtext">
              정박 중 · <strong>(${escHtml(startCountryName)} · 『${escHtml(currentReadingBook.title)}』 독서 진행 중)</strong>
            </span>
          </div>
        `;
      } else {
        voyageHtml = `
          <div class="journal-shelf-voyage-row">
            <span class="vtag">${vTag}</span>
            <span class="vtext">
              마지막 완독 <strong>(${escHtml(startCountryName)})</strong> ⟶ ${actionLabel} <strong>(${escHtml(destCountryName)} · 『${escHtml(currentReadingBook.title)}』)</strong>
            </span>
          </div>
        `;
      }
    } else if (latestCompletedBook) {
      voyageHtml = `
        <div class="journal-shelf-voyage-row">
          <span class="vtag">LAST VOYAGE</span>
          <span class="vtext">
            마지막 완독 <strong>(${escHtml(startCountryName)} · 『${escHtml(latestCompletedBook.title)}』)</strong>
          </span>
        </div>
      `;
    }

    const latestText = latestCompletedBook
      ? `${latestCompletedBook.nationality || '한국'} · 『${latestCompletedBook.title}』 (${latestCompletedBook.author || '작자 미상'})`
      : '—';

    content.innerHTML = `
      <div class="journal-shelf-summary">
        ${voyageHtml}
        <div class="journal-shelf-kpi-row">
          <div class="journal-shelf-kpi">
            <span class="jlabel">LATEST DISCOVERY</span>
            <span class="jval">${escHtml(latestText)}</span>
          </div>
          <div class="journal-shelf-kpi">
            <span class="jlabel">TOTAL LOGGED</span>
            <span class="jval">${totalLogged} BOOKS</span>
          </div>
          <span class="journal-shelf-hint">지도의 완독 국가를 클릭하면 해당 국가의 상세 완독 도서 일지가 펼쳐집니다.</span>
        </div>
      </div>
    `;
  }
}

// 툴팁 위치 업데이트
function updateTooltipPos(event, container, tooltip) {
  const rect = container.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  tooltip
    .style('left', `${x}px`)
    .style('top', `${y}px`);
}

// 외부 리셋 함수
export function resetMapFilter() {
  _selectedCountry = null;
  const books = state.allBooks.filter(b => b.status === 'O' && (state.activeYear === 'all' || b.year === state.activeYear));
  renderWorldMap(books);
}
