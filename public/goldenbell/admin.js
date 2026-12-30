function mountReview(root) {
  const $ = selector => root.querySelector(selector);
  const adminApi = root.dataset.adminApi || '/goldenbell/api/admin';
  const eventParams = root.dataset.event ? {event: root.dataset.event} : {};
  const search = $('#search');
  const filter = $('#filter');
  const storeFilter = $('#store-filter');
  const fromDate = $('#from');
  const toDate = $('#to');
  const rows = $('#rows');
  const split = $('#review-split');
  const detail = $('#detail');
  const adminMessage = $('#admin-message');
  const loadMore = $('#load-more');
  const bulkBar = $('#bulk-bar');
  const bulkReason = $('#bulk-reason');
  const selectAll = $('#select-all');
  const lightbox = $('#lightbox');
  const storeStats = $('#store-stats');
  const winnerRows = $('#coupon-winners-rows');
  const winnerPrevious = $('#coupon-winners-prev');
  const winnerNext = $('#coupon-winners-next');
  const labels = {pending:'검수 대기',approved:'승인',rejected:'반려'};
  const dateFormat = new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'});
  const phoneLabel = value => value.replace(/^(010)(\d{4})(\d{4})$/, '$1-$2-$3');
  let page = 0;
  let loadVersion = 0;
  let winnerPage = 1;
  let winnerLoadVersion = 0;
  let timer;
  let reasons = [];
  const selected = new Set();
  let records = [];      // 화면에 펼친 응모 (같은 번호끼리 붙어 있다)
  let activeId = null;   // 옆 패널에 보고 있는 응모
  let closed = false;    // 패널을 닫으면 다시 고를 때까지 열지 않는다
  const WIDE = 900;      // admin.css 의 옆 패널 기준 폭과 같다
  const columns = {dateStyle:'short',timeStyle:'short',timeZone:'Asia/Seoul'};
  const shortDate = new Intl.DateTimeFormat('ko-KR', columns);

  const storeToggle = $('[aria-controls="store-stats"]');
  storeToggle?.addEventListener('click', () => {
    storeStats.hidden = !storeStats.hidden;
    storeToggle.setAttribute('aria-expanded', String(!storeStats.hidden));
  });

  function element(tag, value, className) {
    const result = document.createElement(tag);
    if (value) result.textContent = value;
    if (className) result.className = className;
    return result;
  }
  function filterParams() {
    return new URLSearchParams({...eventParams,q:search.value.trim(),status:filter.value,store:storeFilter.value,from:fromDate.value,to:toDate.value});
  }
  function say(text) { adminMessage.textContent = text; }
  async function request(url, options) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || 'failed');
    return data;
  }
  function reasonSelect(label) {
    const select = element('select');
    select.setAttribute('aria-label', label);
    select.append(new Option('반려 사유', ''));
    for (const reason of reasons) select.append(new Option(reason, reason));
    return select;
  }

  /* ---------- 상단 요약 ---------- */
  function statBox(title, value, className) {
    const box = element('div', null, 'stat ' + (className || ''));
    box.append(element('small', title), element('strong', String(value)));
    return box;
  }
  function summaryTable(headers, rows, totalLabel = '합계') {
    const table = element('table', null, 'summary-table');
    const head = table.createTHead().insertRow();
    for (const header of headers) {
      const cell = element('th', header);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) { const tr = body.insertRow(); row.forEach(cell => tr.insertCell().textContent = cell); }
    // 합계 행
    const foot = table.createTFoot().insertRow();
    foot.insertCell().textContent = totalLabel;
    for (let i = 1; i < headers.length; i++) foot.insertCell().textContent = rows.reduce((sum, row) => sum + Number(row[i]), 0);
    return table;
  }
  // 지점명 앞에 전체 건수 순위를 붙인다. 건수가 같으면 같은 순위다.
  function addRanks(table, list, all) {
    list.forEach((row, index) => table.tBodies[0].rows[index].cells[0].prepend(
      element('span', String(all.findIndex(other => other[1] === row[1]) + 1), 'rank')));
    return table;
  }
  function renderStoreStats(source) {
    const rows = [...source].sort((a, b) => b[1] - a[1]);
    const headings = ['지점', '전체', '대기', '승인', '반려'];
    if (!storeStats.classList.contains('store-stats-grid')) {
      storeStats.replaceChildren(addRanks(summaryTable(headings, rows), rows, rows));
      return;
    }
    if (!rows.length) {
      storeStats.replaceChildren(element('p', '응모 내역이 있는 지점이 없습니다.', 'hint'));
      return;
    }
    const split = Math.ceil(rows.length / 2);
    const lists = rows.length > 1 ? [rows.slice(0, split), rows.slice(split)] : [rows];
    storeStats.replaceChildren(...lists.map((list, index) => {
      const pane = element('div', null, 'store-stats-pane');
      pane.tabIndex = 0;
      pane.setAttribute('role', 'region');
      pane.setAttribute('aria-label', lists.length === 1 ? '지점별 응모 현황 표' : `지점별 응모 현황 표 ${index + 1}`);
      pane.append(addRanks(summaryTable(headings, list, lists.length === 1 ? '합계' : '소계'), list, rows));
      return pane;
    }));
  }
  async function loadSummary() {
    try {
      const data = await request(adminApi + '/summary?' + new URLSearchParams(eventParams));
      reasons = data.reasons;
      if (bulkReason.options.length === 1) for (const reason of reasons) bulkReason.append(new Option(reason, reason));
      $('#stats').replaceChildren(statBox('전체', data.total), statBox('검수 대기', data.pending, 'pending'), statBox('승인', data.approved, 'approved'),
        statBox('반려', data.rejected), statBox('중복 의심', data.duplicate, data.duplicate ? 'warn' : ''));
      const current = storeFilter.value;
      storeFilter.replaceChildren(new Option('전체 지점', ''), ...data.stores.map(row => new Option(row.store + ' (' + row.total + ')', row.store)));
      storeFilter.value = current;
      const rows = data.stores.map(row => [row.store, row.total, row.pending, row.approved, row.rejected]);
      renderStoreStats(rows);
    } catch { say('요약을 불러오지 못했어요.'); }
  }

  /* ---------- 선택·일괄 처리 ---------- */
  function updateBulkBar() {
    bulkBar.hidden = selected.size === 0;
    $('#bulk-count').textContent = selected.size + '건 선택';
    const boxes = [...rows.querySelectorAll('.pick')];
    selectAll.checked = boxes.length > 0 && boxes.every(box => box.checked);
  }
  async function review(ids, status, reason) {
    try {
      await request(adminApi + '/entries/bulk', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids,status,reason})});
      ids.forEach(id => selected.delete(id));
      await Promise.all([loadGroups(), loadSummary(), loadCouponWinners()]);
    } catch (error) { say(error.message === 'failed' ? '검수 상태를 변경하지 못했어요. 다시 시도해 주세요.' : error.message); }
  }
  $('#bulk-approve').addEventListener('click', () => review([...selected], 'approved'));
  $('#bulk-reject').addEventListener('click', () => {
    if (!bulkReason.value) { say('일괄 반려는 사유를 먼저 선택해 주세요.'); bulkReason.focus(); return; }
    review([...selected], 'rejected', bulkReason.value);
  });
  $('#bulk-clear').addEventListener('click', () => { selected.clear(); rows.querySelectorAll('.pick').forEach(box => box.checked = false); updateBulkBar(); });
  selectAll.addEventListener('change', () => {
    rows.querySelectorAll('.pick').forEach(box => { box.checked = selectAll.checked; selected[selectAll.checked ? 'add' : 'delete'](box.value); });
    updateBulkBar();
  });

  async function removeEntry(record, phone) {
    if (!confirm(`${record.name} ${phoneLabel(phone)} 응모를 취소(삭제)할까요?\n응모 내역과 영수증 사진이 지워지며 되돌릴 수 없어요. 취소하면 다시 응모할 수 있어요.`)) return;
    try {
      await request(adminApi + '/entries/' + record.id, {method: 'DELETE'});
      selected.delete(record.id);
      updateBulkBar();
      await Promise.all([loadGroups(), loadSummary()]);
      say('응모를 취소했어요.');
    } catch (error) { say(error.message === 'failed' ? '응모를 취소하지 못했어요. 다시 시도해 주세요.' : error.message); }
  }

  /* ---------- 목록 ---------- */
  function chip(text, kind) { return element('span', text, 'chip ' + kind); }
  function button(text, onClick, className) {
    const result = element('button', text, className);
    result.type = 'button';
    result.addEventListener('click', onClick);
    return result;
  }
  function renderRow(record) {
    const row = element('tr');
    row.dataset.id = record.id;
    const pick = element('input', null, 'pick');
    pick.type = 'checkbox';
    pick.value = record.id;
    pick.checked = selected.has(record.id);
    pick.setAttribute('aria-label', record.name + ' 선택');
    pick.addEventListener('change', () => { selected[pick.checked ? 'add' : 'delete'](record.id); updateBulkBar(); });
    row.insertCell().append(pick);
    const name = row.insertCell();
    name.append(button(record.name, () => {}, 'row-name')); // 키보드 선택용, 클릭은 행이 받는다
    if (record.dupes.length) name.append(chip('사진 중복', 'rejected'));
    row.append(element('td', phoneLabel(record.phone), 'num'), element('td', record.store),
      element('td', shortDate.format(new Date(record.created_at)), 'num'));
    row.insertCell().append(chip(labels[record.status], record.status));
    row.addEventListener('click', event => { if (!event.target.closest('input')) show(record.id); });
    return row;
  }
  function show(id) {
    activeId = id;
    closed = false;
    renderDetail();
  }
  function closeDetail() {
    const row = rows.querySelector(`tr[data-id="${activeId}"] .row-name`);
    activeId = null;
    closed = true;
    renderDetail();
    row?.focus();
  }
  function renderDetail() {
    const index = records.findIndex(record => record.id === activeId);
    const record = records[index];
    for (const row of rows.children) row.classList.toggle('active', row.dataset.id === activeId);
    detail.hidden = !record;
    split.classList.toggle('has-detail', Boolean(record));
    if (!record) { detail.replaceChildren(); return; }

    const head = element('div', null, 'detail-head');
    head.append(element('strong', record.name), chip(labels[record.status], record.status), Object.assign(button('×', closeDetail, 'detail-close'), {ariaLabel: '닫기'}));

    const thumb = button(null, () => { $('#lightbox-img').src = image.src; lightbox.showModal(); }, 'thumb');
    thumb.setAttribute('aria-label', '영수증 크게 보기');
    const image = element('img');
    image.alt = '영수증 사진';
    image.src = adminApi + '/receipts/' + record.id;
    thumb.append(image, element('span', '눌러서 확대'));

    const info = element('dl');
    const outcome = record.outcome === 'won' ? (record.status === 'approved' ? '당첨 · 쿠폰 발송 대상' : '당첨') : '미당첨';
    for (const [term, value] of [['휴대폰 번호', phoneLabel(record.phone)], ['응모 지점', record.store],
      ['응모 일시', dateFormat.format(new Date(record.created_at))], ['접수번호', record.id.slice(0, 8).toUpperCase()],
      ['같은 번호 응모', `${record.counts.total}건 · 대기 ${record.counts.pending} · 승인 ${record.counts.approved} · 반려 ${record.counts.rejected}`],
      ...(record.outcome ? [['아메리카노', outcome]] : []),
      ...(record.reject_reason ? [['반려 사유', record.reject_reason]] : [])]) {
      const line = element('div');
      line.append(element('dt', term), element('dd', value));
      info.append(line);
    }
    detail.replaceChildren(head, thumb, info);

    if (record.dupes.length) {
      const warn = element('div', null, 'duplicate');
      warn.append(element('p', '다른 번호로 같은 사진이 접수됐어요.'));
      for (const dupe of record.dupes) {
        warn.append(button(dupe.name + ' ' + phoneLabel(dupe.phone), () => {
          search.value = dupe.phone;
          filter.value = storeFilter.value = fromDate.value = toDate.value = '';
          activeId = null;
          reload();
          search.focus();
          search.scrollIntoView({block:'center'});
        }, 'link-button'));
      }
      detail.append(warn);
    }

    const reason = reasonSelect('반려 사유');
    reason.value = record.reject_reason || '';
    // 이미 반려한 건은 사유를 고르면 바로 바꾼다.
    if (record.status === 'rejected') reason.addEventListener('change', () => { if (reason.value) review([record.id], 'rejected', reason.value); });
    const actions = element('div', null, 'detail-actions');
    // 현재 상태는 머리글 뱃지로 보여주고, 바꿀 수 있는 상태만 버튼으로 둔다.
    if (record.status !== 'approved') actions.append(button('승인', () => review([record.id], 'approved'), 'approve'));
    if (record.status !== 'rejected') actions.append(button('반려', () => {
      if (!reason.value) { say('반려 사유를 먼저 선택해 주세요.'); reason.focus(); return; }
      review([record.id], 'rejected', reason.value);
    }, 'reject'));
    if (record.status !== 'pending') actions.append(button('검수 대기', () => review([record.id], 'pending'), ''));
    if (!adminApi.includes('/v2/')) actions.append(button('응모 취소', () => removeEntry(record, record.phone), 'cancel-entry')); // 2차 테스트 화면에는 삭제 기능이 없다

    const move = element('div', null, 'detail-move');
    const previous = button('이전', () => show(records[index - 1].id));
    const next = button('다음', () => show(records[index + 1].id));
    previous.disabled = index === 0;
    next.disabled = index === records.length - 1;
    move.append(previous, next);
    detail.append(reason, actions, move);
  }
  // page 는 지금까지 펼친 마지막 쪽. append 는 다음 쪽만 이어 붙이고, 아니면 펼친 만큼 다시 읽는다.
  async function loadGroups(append = false) {
    const version = ++loadVersion;
    const query = filterParams();
    const indexes = append ? [page + 1] : Array.from({length: page + 1}, (_, index) => index);
    loadMore.disabled = true;
    try {
      const loaded = [];
      let data;
      let last = page;
      for (const index of indexes) {
        query.set('page', index);
        data = await request(adminApi + '/groups?' + query);
        if (version !== loadVersion) return;
        loaded.push(...data.groups);
        last = index;
        if (!data.more) break;
      }
      page = last;
      // 그사이 새 응모가 들어와 순서가 밀려도 같은 번호를 두 번 보여주지 않는다.
      const shown = new Set(append ? records.map(record => record.phone) : []);
      const fresh = loaded.filter(group => !shown.has(group.phone) && shown.add(group.phone))
        .flatMap(group => group.records.map(record => ({...record, name: group.name, phone: group.phone,
          counts: {total: group.total, pending: group.pending, approved: group.approved, rejected: group.rejected}})));
      // 검수해서 보던 건이 필터에서 빠지면 같은 자리의 다음 건을 보여준다.
      const position = records.findIndex(record => record.id === activeId);
      records = append ? records.concat(fresh) : fresh;
      rows.replaceChildren(...records.map(renderRow));
      if (!records.some(record => record.id === activeId)) {
        const open = !closed && root.getBoundingClientRect().width >= WIDE;
        activeId = open ? records[Math.min(Math.max(position, 0), records.length - 1)]?.id ?? null : null;
      }
      renderDetail();
      $('#entry-table').hidden = records.length === 0;
      say(records.length ? '' : '조건에 맞는 응모가 없어요.');
      loadMore.hidden = !data.more;
      $('#page-label').textContent = records.length ? `${new Set(records.map(record => record.phone)).size.toLocaleString('ko-KR')}명 · ${records.length.toLocaleString('ko-KR')}건 표시` : '';
      updateBulkBar();
    } catch {
      if (version === loadVersion) say('응모 내역을 불러오지 못했어요.');
    } finally {
      if (version === loadVersion) loadMore.disabled = false;
    }
  }
  async function loadCouponWinners() {
    if (!winnerRows) return;
    const version = ++winnerLoadVersion;
    const query = filterParams();
    query.set('page', winnerPage);
    const message = $('#coupon-winners-message');
    const table = $('#coupon-winners-table');
    const pager = $('#coupon-winners-pager');
    try {
      const data = await request(adminApi + '/coupon-winners?' + query);
      if (version !== winnerLoadVersion) return;
      winnerPage = data.page;
      winnerRows.replaceChildren(...data.entries.map(entry => {
        const row = element('tr');
        for (const text of [entry.name, phoneLabel(entry.phone), entry.store, dateFormat.format(new Date(entry.created_at))]) {
          row.append(element('td', text));
        }
        row.insertCell().append(chip(labels[entry.status], entry.status));
        row.insertCell().textContent = entry.status === 'approved' ? '발송 대상' : '—';
        return row;
      }));
      message.textContent = data.total ? `당첨 ${data.total}건 · 발송 대상 ${data.eligible}건` : '조건에 맞는 당첨 내역이 없어요.';
      table.hidden = data.total === 0;
      pager.hidden = data.pages <= 1;
      winnerPrevious.disabled = winnerPage === 1;
      winnerNext.disabled = winnerPage === data.pages;
      $('#coupon-winners-page').textContent = `${winnerPage} / ${data.pages}`;
    } catch {
      if (version !== winnerLoadVersion) return;
      message.textContent = '당첨자 목록을 불러오지 못했어요.';
      table.hidden = true;
      pager.hidden = true;
    }
  }
  function reload() {
    page = 0;
    winnerPage = 1;
    loadGroups();
    loadCouponWinners();
  }
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(reload, 200); });
  for (const control of [filter, storeFilter, fromDate, toDate]) control.addEventListener('change', reload);
  loadMore.addEventListener('click', () => loadGroups(true));
  winnerPrevious?.addEventListener('click', () => { if (winnerPage > 1) { winnerPage--; loadCouponWinners(); } });
  winnerNext?.addEventListener('click', () => { winnerPage++; loadCouponWinners(); });
  // 엑셀 다운로드 — 현재 검색·필터 조건 그대로
  $('#export').addEventListener('click', () => { location.href = adminApi + '/export?' + filterParams(); });
  $('#coupon-export')?.addEventListener('click', () => { location.href = adminApi + '/coupon-export?' + filterParams(); });
  $('#lightbox-close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', event => { if (event.target === lightbox) lightbox.close(); });
  loadSummary().then(() => Promise.all([loadGroups(), loadCouponWinners()]));
}

if (!customElements.get('goldenbell-review')) {
  customElements.define('goldenbell-review', class extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;
      mountReview(this);
    }
  });
}
