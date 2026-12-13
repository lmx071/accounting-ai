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
    loadBudgetReport();   // 记账成功后刷新预算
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
/* ---------------- 图片 OCR 记账 ---------------- */

const receiptInput = $('#receipt-image');
const imageUploadBtn = $('#image-upload-btn');
const imageStatus = $('#image-status');

imageUploadBtn.addEventListener('click', async () => {
  const file = receiptInput.files[0];

  if (!file) {
    imageStatus.textContent = '请先选择一张小票或支付截图。';
    return;
  }

  if (!file.type.startsWith('image/')) {
    imageStatus.textContent = '请选择有效的图片文件。';
    return;
  }

  imageUploadBtn.disabled = true;
  imageUploadBtn.textContent = '识别中…';
  imageStatus.textContent = '正在上传图片并进行 AI 识别，请稍候…';

  try {
    const result = await API.parseImage(file);
    const record = result?.data?.record;

    if (!record) {
      throw new Error('图片识别完成，但没有返回有效账单。');
    }

    hideError();
    renderDrafts([record]);

    emptyHint.textContent =
      '图片识别完成！请核对金额、分类、商户和备注，确认后才会写入数据库。';

    imageStatus.textContent = '识别成功，请核对下方账单。';
    renderAnswerHint('图片 OCR 识别完成，等待你确认入账。');

  } catch (error) {
    imageStatus.textContent = '图片识别失败。';
    showError(error.message);

  } finally {
    imageUploadBtn.disabled = false;
    imageUploadBtn.textContent = '识别图片';
  }
});
$$('#chips .o-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    input.value = chip.dataset.text;
    input.focus();
  });
});


/* ---------------- 预算管理 ---------------- */
const budgetMonth = $('#budget-month');
const budgetMessage = $('#budget-message');
const budgetAlerts = $('#budget-alerts');
const budgetSummary = $('#budget-summary');
const budgetCategories = $('#budget-categories');

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

budgetMonth.value = getCurrentMonth();

function money(value) {
  return '¥' + Number(value || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function statusLabel(status) {
  return {
    safe: '正常',
    warning: '接近预算上限',
    over: '预算已用满或超支',
  }[status] || '未设置';
}

function renderBudgetReport(result) {
  const data = result.data || {};
  const total = data.total || {};

  budgetSummary.innerHTML = `
    <div class="budget-stat">
      <div class="budget-stat-label">本月总预算</div>
      <div class="budget-stat-value">${money(total.budget)}</div>
    </div>
    <div class="budget-stat">
      <div class="budget-stat-label">本月累计支出</div>
      <div class="budget-stat-value">${money(total.spent)}</div>
    </div>
    <div class="budget-stat">
      <div class="budget-stat-label">剩余预算</div>
      <div class="budget-stat-value">${money(total.remain)}</div>
    </div>`;

  const alerts = Array.isArray(data.alerts) ? data.alerts : [];
  budgetAlerts.innerHTML = alerts
    .map(message => `<div class="budget-alert">${esc(message)}</div>`)
    .join('');

  const categories = Array.isArray(data.categories) ? data.categories : [];

  if (!categories.length) {
    budgetCategories.innerHTML =
      '<p class="o-empty">本月还没有设置分类预算。</p>';
    return;
  }

  budgetCategories.innerHTML = categories.map(item => {
    const ratio = Math.max(0, Number(item.ratio) || 0);
    const percent = (ratio * 100).toFixed(0);
    const width = Math.min(100, ratio * 100);
    const status = ['safe', 'warning', 'over'].includes(item.status)
      ? item.status : 'safe';

    return `
      <div class="budget-category-card">
        <div class="budget-category-head">
          <strong>${esc(item.category)}</strong>
          <span class="budget-status ${status}">${statusLabel(status)}</span>
        </div>
        <div class="budget-progress">
          <div class="budget-progress-fill ${status}"
               style="width:${width}%"></div>
        </div>
        <div class="budget-category-meta">
          已使用 ${percent}% · 预算 ${money(item.budget)}<br>
          已支出 ${money(item.spent)} · 剩余 ${money(item.remain)}
        </div>
      </div>`;
  }).join('');
}

async function loadBudgetReport() {
  const month = budgetMonth.value;
  if (!month) return;

  budgetMessage.textContent = '正在加载预算报告……';

  try {
    const result = await API.getBudgetReport(month);
    if (!result || result.success !== true) {
      throw new Error('后端没有成功返回预算报告');
    }

    renderBudgetReport(result);
    budgetMessage.textContent = `${month} 预算报告已更新`;
    hideError();
  } catch (error) {
    budgetMessage.textContent = '预算报告加载失败';
    showError(error.message);
  }
}

$('#budget-refresh').addEventListener('click', loadBudgetReport);
budgetMonth.addEventListener('change', loadBudgetReport);

$('#budget-total-form').addEventListener('submit', async event => {
  event.preventDefault();
  const amount = Number($('#budget-total-amount').value);

  if (!Number.isFinite(amount) || amount <= 0) {
    budgetMessage.textContent = '请输入大于 0 的总预算金额';
    return;
  }

  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    const result = await API.setBudget({
      month: budgetMonth.value,
      category: '__TOTAL__',
      amount,
    });

    if (!result || result.success !== true) {
      throw new Error('总预算保存失败');
    }

    $('#budget-total-amount').value = '';
    hideError();
    await loadBudgetReport();
  } catch (error) {
    budgetMessage.textContent = '总预算保存失败';
    showError(error.message);
  } finally {
    button.disabled = false;
  }
});

$('#budget-category-form').addEventListener('submit', async event => {
  event.preventDefault();
  const amount = Number($('#budget-category-amount').value);

  if (!Number.isFinite(amount) || amount <= 0) {
    budgetMessage.textContent = '请输入大于 0 的分类预算金额';
    return;
  }

  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    const result = await API.setBudget({
      month: budgetMonth.value,
      category: $('#budget-category').value,
      amount,
    });

    if (!result || result.success !== true) {
      throw new Error('分类预算保存失败');
    }

    $('#budget-category-amount').value = '';
    hideError();
    await loadBudgetReport();
  } catch (error) {
    budgetMessage.textContent = '分类预算保存失败';
    showError(error.message);
  } finally {
    button.disabled = false;
  }
});

/* ---------------- 启动 ---------------- */
ask(lastQuestion);
loadBudgetReport();
