js


/* 纸间账本 · 前端演示页的交互
   1) 起 WebGL 海面，滚动决定「下沉」进度
   2) 顶部导航滚动后加深
   3) 一句话记账的前端演示（不写库，纯本地数组） */

const canvas = document.getElementById('ocean');
let ocean = null;
try {
  ocean = window.createOcean(canvas, {
    dive: 0,
    sun: [0.705, 0.515],
    warm: 1.0,
    quality: 'medium',
  });
} catch (error) {
  // WebGL 不可用时就退回纯色背景，页面其余部分照常可用
  console.error('[ocean] init failed:', error);
  document.body.classList.add('no-webgl');
}

/* ---------- 滚动 → 下潜 ---------- */
const hero = document.querySelector('.o-hero');
let raf = 0;

function syncDive() {
  raf = 0;
  const span = Math.max(hero.offsetHeight * 1.05, 1);
  const dive = Math.min(1, Math.max(0, window.scrollY / span));
  if (ocean) ocean.setDive(dive);
  document.getElementById('topnav').classList.toggle('is-stuck', window.scrollY > 24);
}

function onScroll() {
  if (!raf) raf = requestAnimationFrame(syncDive);
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => { requestAnimationFrame(syncDive); });
syncDive();

/* ---------- 一句话记账：极简前端解析 ---------- */
const CATS = [
  ['餐饮', ['早', '午', '晚', '饭', '咖啡', '奶茶', '外卖', '餐', '星巴克', '瑞幸']],
  ['交通', ['打车', '地铁', '公交', '高铁', '加油', '停车', '机票']],
  ['购物', ['淘宝', '京东', '买', '衣服', '鞋', '超市']],
  ['居住', ['房租', '水电', '物业', '燃气']],
  ['娱乐', ['电影', '游戏', '会员', '演出', '演唱会']],
  ['医疗', ['药', '医院', '体检', '挂号']],
  ['教育', ['课', '书', '学费', '培训']],
];

const NUM = /(\d+(?:\.\d+)?)\s*(k|千|w|万)?/gi;

function classify(text) {
  for (const [cat, words] of CATS) {
    if (words.some((w) => text.includes(w))) return cat;
  }
  return '其他';
}

function parse(input) {
  const text = input.trim();
  if (!text) return [];
  const hits = [...text.matchAll(NUM)];
  if (!hits.length) return [];

  const out = [];
  hits.forEach((hit, i) => {
    const from = i === 0 ? 0 : hits[i - 1].index + hits[i - 1][0].length;
    const seg = text.slice(from, hit.index + hit[0].length);
    let amount = parseFloat(hit[1]);
    const unit = (hit[2] || '').toLowerCase();
    if (unit === 'k' || unit === '千') amount *= 1000;
    if (unit === 'w' || unit === '万') amount *= 10000;
    if (!amount) return;
    out.push({
      amount,
      category: classify(seg),
      note: seg.replace(hit[0], '').replace(/[，,。\s]/g, '') || '记一笔',
      income: /到账|工资|收入|退款/.test(seg),
    });
  });
  return out.slice(0, 10);
}

const drafts = document.getElementById('drafts');
const empty = document.getElementById('empty');
const composer = document.getElementById('composer');
const input = document.getElementById('say');

function render(list) {
  drafts.innerHTML = '';
  if (!list.length) {
    drafts.hidden = true;
    empty.hidden = false;
    empty.textContent = '没看出金额（试一句「午饭 32」）。';
    return;
  }
  empty.hidden = true;
  drafts.hidden = false;

  list.forEach((d, i) => {
    const row = document.createElement('div');
    row.className = 'o-draft';
    row.innerHTML = `
      <span class="amount">${d.income ? '+' : '−'}¥${d.amount.toFixed(2)}</span>
      <span class="cat">${d.category}</span>
      <span class="meta">${d.note}</span>
      <button type="button" class="primary">确认入账</button>
      <button type="button">丢弃</button>`;
    const [ok, drop] = row.querySelectorAll('button');
    ok.addEventListener('click', () => {
      row.style.opacity = '0.45';
      ok.textContent = '已入账';
      ok.disabled = true;
      drop.disabled = true;
    });
    drop.addEventListener('click', () => row.remove());
    drafts.appendChild(row);
  });
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  render(parse(input.value));
});

document.querySelectorAll('.o-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    input.value = chip.dataset.text;
    render(parse(input.value));
    input.focus();
  });
});
