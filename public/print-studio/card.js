'use strict';
// 명함·쿠폰 모드: state.card = {bg, texts[]} 가 있으면 상품 칸 대신 자유 글자·이미지로 그린다.
// app.js 의 전역 함수를 감싸서 동작하므로 web.js 다음에 불러온다.
const CARD_BLEED = 3, A4 = [210, 297], A4_MARGIN = 5;
const CARD_PAPERS = ['card90', 'card86', 'coupon'];
let activeCardText = null;

const cardText = () => state.card?.texts.find(t => t.id === activeCardText);
const newCardText = (text, x, y, size, extra = {}) => ({ id: uid(), text, x, y, size, weight: 400, color: '#151915', align: 'left', ...extra });

// 150×70 쿠폰: 로고 · 제목 · 혜택 · 유효기간/안내 · 매장 정보
function couponForm({ headline, benefit, note, bg = '#ffffff', accent = '#f5522b', sub = '#5c6457' }) {
  const center = extra => ({ align: 'center', ...extra });
  return { paper: 'coupon', width: 150, height: 70, bg, logo: { x: 36, y: 9, width: 28 }, texts: () => [
    newCardText(headline, 50, 25, 13, center({ weight: 700 })),
    newCardText(benefit, 50, 37, 30, center({ weight: 900, color: accent })),
    newCardText(`유효기간 0000.00.00까지\n${note}`, 50, 61, 9, center()),
    newCardText('매장명 · 주소 · 전화번호를 입력하세요', 50, 85, 8, center({ color: sub })),
  ] };
}

const CARD_FORMS = {
  business: { paper: 'card90', width: 90, height: 50, logo: { x: 8, y: 10, width: 42 }, texts: () => [
    newCardText('홍길동', 8, 36, 14, { weight: 900 }),
    newCardText('점장', 8, 50, 8, { color: '#f5522b', weight: 700 }),
    newCardText('M 010-0000-0000\nT 070-8877-3088\nworkupkorea.com', 8, 61, 7),
    newCardText('매장 주소를 입력하세요', 8, 85, 6.5, { color: '#5c6457' }),
  ] },
  percent: couponForm({ headline: '매장 방문 쿠폰', benefit: '○○% 할인', note: '본 쿠폰을 매장에서 제시해 주세요' }),
  amount: couponForm({ headline: '매장 전용 할인권', benefit: '○,○○○원 할인', note: '○만원 이상 구매 시 매장에서 사용', bg: '#f5522b', accent: '#ffffff', sub: '#151915' }),
  gift: couponForm({ headline: '방문 고객 감사 쿠폰', benefit: '방문 사은품 증정', note: '○○ 증정 · 준비 수량 소진 시 종료', bg: '#f6efe2' }),
  open: couponForm({ headline: '오픈 기념 초대권', benefit: 'GRAND OPEN', note: '오픈 기념 ○○ 혜택 · 매장에서 제시', bg: '#f5522b', accent: '#ffffff', sub: '#151915' }),
  uniform: couponForm({ headline: '단체복 방문 상담권', benefit: '단체복 상담 혜택', note: '방문 상담 시 ○○ 제공', bg: '#eef0f2' }),
  blank: { paper: 'card90', width: 90, height: 50, logo: null, texts: () => [] },
};

function buildCard(kind) {
  const form = CARD_FORMS[kind];
  const next = clone(DEFAULT_STATE);
  Object.assign(next, { title: '', paper: form.paper, width: form.width, height: form.height, cols: 1, rows: 1, rowSizes: [1], templateId: '', showFooter: false });
  next.cells = [{ id: uid(), x: 0, y: 0, w: 1, h: 1, product: product(0, true) }];
  next.header.enabled = false;
  next.card = { bg: form.bg || '#ffffff', texts: form.texts() };
  next.overlays = form.logo ? [{ id: uid(), image: clone(DEFAULT_LOGO), ...form.logo, height: form.logo.width * form.width / form.height * DEFAULT_LOGO.height / DEFAULT_LOGO.width }] : [];
  return next;
}

// 전단과 명함·쿠폰은 작업·실행 취소·서버 저장 대상을 따로 보관한다.
const modeStash = {};
const currentMode = () => state.card ? 'card' : 'flyer';
function setMode(mode) {
  if (mode === currentMode()) return;
  flushSave();
  modeStash[currentMode()] = { state, history, future, selected, cloudProjectId, cloudRevision, status: $('cloudStatus').textContent };
  const saved = modeStash[mode] || { state: mode === 'card' ? clone(cardDraft || buildCard('percent')) : clone(DEFAULT_STATE), history: [], future: [], cloudProjectId: null, cloudRevision: null, status: '서버 미저장' };
  ({ state, history, future, cloudProjectId, cloudRevision } = saved);
  selected = saved.selected || [state.cells[0].id];
  lastSnapshot = JSON.stringify(state);
  $('cloudStatus').textContent = saved.status;
  activeCardText = activeOverlayId = activeHeaderKey = null;
  autoFit = true;
  switchPanel('layout');
  render();
}
// 파일·서버에서 다른 종류의 작업을 불러올 때 지금 작업이 덮이지 않도록 먼저 전환한다.
function prepareMode(model) { setMode(model.card ? 'card' : 'flyer'); }

function startCard(kind) {
  const hasWork = state.card || state.overlays?.length || state.cells.some(c => hasCustomContent(c.product));
  if (hasWork && !confirm('현재 작업 대신 새 양식을 시작할까요? 필요한 작업은 먼저 저장해 주세요.')) return;
  // 불러온 서버 작업을 덮어쓰지 않도록 새 작업으로 취급
  cloudProjectId = cloudRevision = null;
  $('cloudStatus').textContent = '서버 미저장';
  activeCardText = activeOverlayId = activeHeaderKey = null;
  mutate(() => {
    state = buildCard(kind);
    selected = [state.cells[0].id];
    autoFit = true;
  });
}

function cardContent(l, editing) {
  const unit = l.W / state.width; // 1mm
  let out = `<rect width="${l.W}" height="${l.H}" fill="${esc(state.card.bg)}"/>`;
  for (const t of state.card.texts) {
    const size = t.size * 25.4 / 72 * unit, x = t.x / 100 * l.W, y = t.y / 100 * l.H;
    const anchor = { left: 'start', center: 'middle', right: 'end' }[t.align];
    const lines = t.text.split('\n').map((line, i) => svgText(line, x, y + size * (0.85 + i * 1.3), size, t.color, `text-anchor="${anchor}" font-weight="${t.weight}" xml:space="preserve"`)).join('');
    out += editing ? `<g class="card-text" data-card-text="${t.id}" tabindex="0" role="button" aria-label="글자 편집">${lines}</g>` : lines;
  }
  return out;
}

// A4 한 장에 가장 많이 들어가는 방향을 고른다. 안 들어가면 null.
function a4Layout() {
  const cw = state.width + CARD_BLEED * 2, ch = state.height + CARD_BLEED * 2;
  const options = [A4, [A4[1], A4[0]]].map(([w, h]) => ({ w, h, cw, ch, cols: Math.floor((w - A4_MARGIN * 2) / cw), rows: Math.floor((h - A4_MARGIN * 2) / ch) }));
  const best = options.sort((a, b) => b.cols * b.rows - a.cols * a.rows)[0];
  return best.cols * best.rows > 0 ? best : null;
}

function outputSheet() {
  if (!state.card || $('cardOutput').value !== 'a4') return null;
  const a = a4Layout();
  if (!a) return null;
  const l = layout(), u = l.W / state.width, bleed = CARD_BLEED * u;
  const art = cardContent(l, false) + renderOverlays(l, false);
  const ox = (a.w - a.cols * a.cw) / 2, oy = (a.h - a.rows * a.ch) / 2;
  let body = '', marks = '';
  for (let r = 0; r < a.rows; r++) for (let c = 0; c < a.cols; c++) {
    body += `<svg x="${ox + c * a.cw}" y="${oy + r * a.ch}" width="${a.cw}" height="${a.ch}" viewBox="${-bleed} ${-bleed} ${l.W + bleed * 2} ${l.H + bleed * 2}" preserveAspectRatio="none"><rect x="${-bleed}" y="${-bleed}" width="${l.W + bleed * 2}" height="${l.H + bleed * 2}" fill="${esc(state.card.bg)}"/>${art}</svg>`;
  }
  // 재단선은 바깥 여백에만 그린다.
  const len = 4, right = a.w - ox, bottom = a.h - oy;
  for (let c = 0; c < a.cols; c++) for (const x of [ox + c * a.cw + CARD_BLEED, ox + c * a.cw + CARD_BLEED + state.width]) marks += `M${x} ${oy - len}V${oy - 0.5}M${x} ${bottom + 0.5}V${bottom + len}`;
  for (let r = 0; r < a.rows; r++) for (const y of [oy + r * a.ch + CARD_BLEED, oy + r * a.ch + CARD_BLEED + state.height]) marks += `M${ox - len} ${y}H${ox - 0.5}M${right + 0.5} ${y}H${right + len}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${a.w} ${a.h}" width="${a.w}mm" height="${a.h}mm" font-family="Pretendard,sans-serif"><rect width="${a.w}" height="${a.h}" fill="white"/>${body}<path d="${marks}" stroke="#151915" stroke-width=".15" fill="none"/></svg>`;
  return { svg, w: a.w, h: a.h, count: a.cols * a.rows };
}

function renderCardExport() {
  if (!state.card) return;
  const a = a4Layout(), select = $('cardOutput');
  select.options[1].disabled = !a;
  if (!a) select.value = 'single';
  const sheet = outputSheet();
  if (sheet) $('exportInfo').textContent = `완성 ${state.width} × ${state.height}mm · A4 ${sheet.w > sheet.h ? '가로' : '세로'} 한 장에 ${sheet.count}장 · 재단선 포함`;
  else updateExportInfo();
  $('exportWarnings').textContent = state.card.texts.some(t => /○|0000|입력하세요|홍길동/.test(t.text)) ? '• 예시 문구가 남아 있어요. 출력 전에 바꿔 주세요.' : '출력할 준비가 되었어요.';
}

function bindCardCanvas() {
  $$('.card-text').forEach(el => {
    const t = state.card.texts.find(v => v.id === el.dataset.cardText);
    if (t.id === activeCardText) {
      const b = el.getBBox();
      el.insertAdjacentHTML('beforeend', `<rect x="${b.x - 4}" y="${b.y - 4}" width="${b.width + 8}" height="${b.height + 8}" fill="none" stroke="${esc(state.accent)}" stroke-width="2" stroke-dasharray="7 4" vector-effect="non-scaling-stroke"/>`);
    }
    el.addEventListener('keydown', e => { if (e.key === 'Enter') { activeCardText = t.id; renderCanvas(); renderInspector(); } });
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      document.activeElement?.blur();
      activeCardText = t.id;
      activeOverlayId = null;
      const sx = e.clientX, sy = e.clientY, ox = t.x, oy = t.y, l = layout();
      let moved = false;
      const move = ev => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
        moved = true;
        t.x = Math.round(clamp(ox + (ev.clientX - sx) / (l.W * zoom) * 100, 0, 100) * 10) / 10;
        t.y = Math.round(clamp(oy + (ev.clientY - sy) / (l.H * zoom) * 100, 0, 100) * 10) / 10;
        renderCanvas();
        renderInspector();
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        if (moved) checkpoint();
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      renderCanvas();
      renderInspector();
    });
  });
}

const flyerCanvas = renderCanvas, flyerInspector = renderInspector;
const flyerHeading = document.querySelector('#panel-layout h1').textContent;

renderCanvas = function () {
  const on = !!state.card;
  document.body.classList.toggle('card-mode', on);
  document.querySelector('#panel-layout h1').textContent = on ? '명함·쿠폰을 만들어요' : flyerHeading;
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'card') === on)));
  $$('#paper option').forEach(o => { o.hidden = o.disabled = o.value !== 'custom' && CARD_PAPERS.includes(o.value) !== on; });
  document.querySelector('.inspector-heading .eyebrow').textContent = on ? 'CARD DETAILS' : 'PRODUCT DETAILS';
  flyerCanvas();
  if (!on) { $('paperMeta').textContent = '전단 편집 영역 · ' + $('paperMeta').textContent; return; }
  setValue('cardBg', state.card.bg);
  bindCardCanvas();
  $('paperMeta').textContent = `명함·쿠폰 편집 영역 · ${state.width} × ${state.height} mm`;
  $('selectionMeta').textContent = activeOverlayId ? '이미지 선택 · 끌어서 이동' : '글자와 이미지는 끌어서 이동합니다';
};

renderInspector = function () {
  const on = !!state.card;
  $('cardForm').classList.toggle('hidden', !on);
  if (!on) { flyerInspector(); return; }
  for (const id of ['productForm', 'headerRegionForm', 'selectionSummary']) $(id).classList.add('hidden');
  $('inspectorTitle').textContent = '글자 편집';
  const t = cardText();
  $('cellTag').textContent = t ? t.text.split('\n')[0].slice(0, 8) : '';
  $('cardEmpty').classList.toggle('hidden', !!t);
  $('cardFields').classList.toggle('hidden', !t);
  if (t) for (const [id, key] of Object.entries(CARD_INPUTS)) setValue(id, t[key]);
  syncAllCmyk();
};

const CARD_INPUTS = { cardText: 'text', cardSize: 'size', cardWeight: 'weight', cardColor: 'color', cardAlign: 'align', cardX: 'x', cardY: 'y' };
for (const [id, key] of Object.entries(CARD_INPUTS)) $(id).addEventListener('input', e => {
  const t = cardText(), el = e.target;
  if (!t) return;
  t[key] = el.type === 'number' ? clamp(el.value, Number(el.min), Number(el.max)) : key === 'weight' ? Number(el.value) : el.value;
  renderCanvas();
  queueSave();
});
$('cardBg').addEventListener('input', e => { if (state.card) { state.card.bg = e.target.value; renderCanvas(); queueSave(); } });
$$('[data-card-start]').forEach(b => b.onclick = () => startCard(b.dataset.cardStart));
$('cardAddText').onclick = () => {
  if (state.card.texts.length >= 40) { toast('글자는 최대 40개까지 넣을 수 있어요.'); return; }
  const t = newCardText('새 글자', 10, 45, 10);
  activeCardText = t.id;
  mutate(() => state.card.texts.push(t));
  $('cardText').select();
};
$('cardRemove').onclick = () => mutate(() => { state.card.texts = state.card.texts.filter(t => t.id !== activeCardText); activeCardText = null; });
$$('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
renderCanvas();

const flyerExport = $('exportBtn').onclick;
$('exportBtn').onclick = () => { flyerExport(); renderCardExport(); };
$('cardOutput').onchange = renderCardExport;
$('bleed').addEventListener('change', renderCardExport);

document.addEventListener('keydown', e => {
  const t = cardText(), move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!t || !move || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  e.preventDefault();
  const step = e.shiftKey ? 5 : 0.5;
  t.x = clamp(t.x + move[0] * step, 0, 100);
  t.y = clamp(t.y + move[1] * step, 0, 100);
  checkpoint();
  renderCanvas();
  renderInspector();
});
