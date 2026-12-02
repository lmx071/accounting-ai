/* 纸间账本 · 前端（对接小组后端）
   1) WebGL 海面 + 滚动下潜
   2) 查账：GET /query?question=…  → 直接显示后端返回的回答
   3) 记账：POST /parse/text?text=… → 用户核对/修改 → POST /record/commit 入库
   任何请求失败都在顶部显示红色提示条，绝不假装成功。 */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

/* ---------------- 背景 ---------------- */
const canvas = document.getElementById('ocean');
let ocean = null;
try {
  ocean = window.createOcean(canvas, { dive: 0, sun: [0.705, 0.515], warm: 1.0, quality: 'medium' });
} catch (error) {
  console.error('[ocean] init failed:', error);
}

const hero = document.querySelector('.o-hero');
let raf = 0;
function syncDive() {
  raf = 0;
  const span = Math.max(hero.offsetHeight * 1.05, 1);
  const dive = Math.min(1, Math.max(0, window.scrollY / span));
  if (ocean) ocean.setDive(dive);
  $('#topnav').classList.toggle('is-stuck', window.scrollY > 24);
}
window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(syncDive); }, { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(syncDive));
syncDive();

/* ---------------- 顶部提示条 ---------------- */
const banner = $('#banner');
function showError(message) {
  banner.textContent = message;
  banner.hidden = false;
}
function hideError() {
  banner.hidden = true;
}

/* ---------------- 查账 ---------------- */
const answerBox = $('#answer');
const questionInput = $('#question');
let lastQuestion = '本月消费';

function renderAnswer(text) {
  answerBox.innerHTML = `<pre class="o-answer-text">${String(text).replace(/[<>&]/g, (c) => (
    { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]
  ))}</pre>`;
}

function renderAnswerHint(message) {
  answerBox.innerHTML = `<p class="o-answer-empty">${message}</p>`;
}

async function ask(question) {
  const q = (question || '').trim();
  if (!q) return;
  lastQuestion = q;
  questionInput.value = q;
  renderAnswerHint('查询中…');
  try {
    const result = await API.query(q);
    hideError();
    renderAnswer(result.answer || '后端没有返回内容');
  } catch (error) {
    renderAnswerHint('查询失败，看看顶部的红色提示。');
    showError(error.message);
  }
}

$('#asker').addEventListener('submit', (event) => {
  event.preventDefault();
  ask(questionInput.value);
});

$$('#ask-chips .o-chip').forEach((chip) => {
  chip.addEventListener('click', () => ask(chip.dataset.q));
});

/* ---------------- 记账：解析 → 核对 → 入库 ---------------- */
// 分类白名单与后端 CATEGORY_WHITELIST 保持一致
const CATS = ['餐饮', '交通', '购物', '娱乐', '居住', '医疗', '教育', '其他'];

const draftsBox = $('#drafts');
const emptyHint = $('#empty');
const input = $('#say');
const sendBtn = $('#send');
let pending = [];

const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => (
  { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]
));

function normalizeRecord(raw) {
  const amount = Number(raw.amount ?? raw.money ?? 0);
  const category = CATS.includes(raw.category) ? raw.category : '其他';
  const tradeTime = raw.trade_time || raw.tradeTime || '';
  return {
    amount: Number.isFinite(amount) ? amount : 0,
    category,
    merchant: raw.merchant || '',
    remark: raw.remark || raw.note || '',
    trade_time: tradeTime,
    _done: false,
  };
}

function renderDrafts(records) {
  pending = records.map(normalizeRecord);
  draftsBox.innerHTML = '';
  draftsBox.hidden = pending.length === 0;
  emptyHint.hidden = pending.length > 0;

  pending.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'o-draft';
    row.innerHTML = `
      <input class="o-draft-amount" type="number" step="0.01" min="0" value="${item.amount}">
      <select class="o-draft-cat">
        ${CATS.map((c) => `<option ${c === item.category ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
      <input class="o-draft-merchant" type="text" value="${esc(item.merchant)}" placeholder="商户">
      <input class="o-draft-note" type="text" value="${esc(item.remark)}" placeholder="备注">
      <span class="o-draft-date">${esc((item.trade_time || '').slice(0, 16)) || '现在'}</span>
      <button type="button" class="primary" data-act="commit">确认入账</button>
      <button type="button" data-act="drop">丢弃</button>`;

    row.querySelector('[data-act="commit"]').addEventListener('click', () => commitRow(row, index));
    row.querySelector('[data-act="drop"]').addEventListener('click', () => {
      pending[index]._done = true;
      row.remove();
      if (pending.every((p) => p._done)) {
        draftsBox.hidden = true;
        emptyHint.hidden = false;
      }
    });
    draftsBox.appendChild(row);
  });
}

async function commitRow(row, index) {
  const item = pending[index];
  const amount = parseFloat(row.querySelector('.o-draft-amount').value);
  if (!amount || amount <= 0) {
    showError('金额要大于 0');
    return;
  }

  const payload = {
    amount,
    category: row.querySelector('.o-draft-cat').value,
    merchant: row.querySelector('.o-draft-merchant').value.trim(),
    remark: row.querySelector('.o-draft-note').value.trim(),
    trade_time: item.trade_time || '',
  };

  const button = row.querySelector('[data-act="commit"]');
  button.disabled = true;
  button.textContent = '写入中…';

  try {
    await API.commit(payload);
    item._done = true;
    row.classList.add('done');
    button.textContent = '已入账';
    row.querySelector('[data-act="drop"]').disabled = true;
    hideError();
    ask(lastQuestion);   // 立刻用后端的最新数据刷新那句回答
  } catch (error) {
    button.disabled = false;
    button.textContent = '确认入账';
    showError(error.message);   // 失败就明确报错，绝不假装成功
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  sendBtn.disabled = true;
  renderAnswerHint('正在让后端解析…');
  try {
    const result = await API.parseText(text);
    const records = (result && result.data && result.data.records) || [];
    if (!records.length) {
      draftsBox.hidden = true;
      emptyHint.hidden = false;
      emptyHint.textContent = '没看出金额，换个说法试试，例如「午餐花了 35 元」';
      renderAnswerHint('解析完成，但没有识别出账目。');
      return;
    }
    hideError();
    emptyHint.textContent = '核对下面的卡片，改了也能提交；点「确认入账」才会写进数据库。';
    renderDrafts(records);
    renderAnswerHint(`解析出 ${records.length} 笔，确认后写库。`);
  } catch (error) {
    showError(error.message);
    renderAnswerHint('解析失败，看看顶部的红色提示。');
  } finally {
    sendBtn.disabled = false;
  }
}

$('#composer').addEventListener('submit', handleSubmit);

$$('#chips .o-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    input.value = chip.dataset.text;
    input.focus();
  });
});

/* ---------------- 启动 ---------------- */
ask(lastQuestion);
