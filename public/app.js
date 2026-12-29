'use strict';
/* ============================================================
   砚台 · 刷题台   前端
   单页 hash 路由 · 原生 JS · 数据全部走自有后端接口
   ============================================================ */

/* ---------------- 基础工具 ---------------- */
const LETTERS = 'ABCDEFGH';
const $ = (sel, root) => (root || document).querySelector(sel);

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(msg, bad) {
  const host = $('#toast-host');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 320);
  }, 2200);
}

const SG_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
const sgDate = (d) => SG_FMT.format(d instanceof Date ? d : new Date(d));
const sgToday = () => SG_FMT.format(new Date());
function shiftDay(day, n) {
  const t = new Date(day + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function weekStart(day) {
  const t = new Date(day + 'T00:00:00Z');
  const w = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - w);
  return t.toISOString().slice(0, 10);
}

function classNames(o) {
  return Object.keys(o).filter((k) => o[k]).join(' ');
}

/* ---------------- 图标 ---------------- */
const ICONS = {
  home: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10.5V20h12v-9.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M4 5.5v16"/><path d="M8 7h8M8 11h6"/>',
  test: '<path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16Z"/><path d="m13 6 5 5"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5.9 1.2.9 2.1h5.2c0-.9.3-1.6.9-2.1A6 6 0 0 0 12 3Z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3M12 13v4M9 21h6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 5h11l-1.5 3L16 11H5"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9Z"/>',
  chat: '<path d="M21 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6Z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6Z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
};
function icon(name, cls) {
  return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
}

/* ---------------- 接口 ---------------- */
class ApiError extends Error {
  constructor(msg, status) { super(msg); this.status = status; }
}
async function api(path, opts) {
  const o = Object.assign({ credentials: 'same-origin', headers: {} }, opts || {});
  if (o.body && typeof o.body !== 'string') {
    o.headers['Content-Type'] = 'application/json';
    o.body = JSON.stringify(o.body);
  }
  let res;
  try {
    res = await fetch(path, o);
  } catch (e) {
    throw new ApiError('连不上服务，确认一下服务是否在运行', 0);
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok || data.ok === false) throw new ApiError(data.error || '请求失败（' + res.status + '）', res.status);
  return data;
}

/* ---------------- 静态规则（与原题库一致） ---------------- */
const LEVELS = [
  { min: 0, name: '童生' }, { min: 200, name: '秀才' }, { min: 600, name: '举人' },
  { min: 1200, name: '贡士' }, { min: 2000, name: '进士' }, { min: 3200, name: '翰林' },
  { min: 5000, name: '大学士' },
];
const ACHS = [
  { id: 'first', name: '初出茅庐', desc: '完成第一道题', char: '初', tier: 'bronze' },
  { id: 'streak5', name: '五连击', desc: '连续答对 5 题', char: '连', tier: 'bronze' },
  { id: 'streak10', name: '十连击', desc: '连续答对 10 题', char: '十', tier: 'silver' },
  { id: 'streak20', name: '二十连击', desc: '连续答对 20 题', char: '廿', tier: 'gold' },
  { id: 'correct100', name: '百题斩', desc: '累计答对 100 题', char: '百', tier: 'silver' },
  { id: 'correctHalf', name: '半壁江山', desc: '答对过半题目', char: '半', tier: 'gold' },
  { id: 'allQuestions', name: '题库通关', desc: '答对全部题目', char: '全', tier: 'gold' },
  { id: 'sharp', name: '神射手', desc: '单章刷满 20 题且正确率 ≥ 90%', char: '准', tier: 'silver' },
  { id: 'sevenDays', name: '七日不辍', desc: '连续 7 天有答题', char: '勤', tier: 'silver' },
  { id: 'fullWeek', name: '全勤一周', desc: '一周 7 天都在刷题', char: '周', tier: 'gold' },
  { id: 'pk5', name: '沙场宿将', desc: '联机 PK 获胜 5 场', char: '将', tier: 'bronze' },
  { id: 'pk20', name: '常胜将军', desc: '联机 PK 获胜 20 场', char: '胜', tier: 'gold' },
];

/* ---------------- 全局状态 ---------------- */
const S = {
  bank: null, chapters: [], qmap: new Map(), qchapter: new Map(),
  me: null, attempts: [], starred: new Set(), pkWins: 0, points: 0,
  practice: null, test: null, pk: null, pkPoll: null,
  authTab: 'login', authError: '',
  homeMode: 'practice', testCount: 10,
  board: null, rank: null,
  search: '', openChapters: new Set(),
};

/* ---------------- 统计 ---------------- */
function latestMap() {
  const m = new Map();
  for (const a of S.attempts) {
    const p = m.get(a.questionId);
    if (!p || Date.parse(a.at) >= Date.parse(p.at)) m.set(a.questionId, a);
  }
  return m;
}

function computeStats() {
  const latest = latestMap();
  const done = latest.size;
  const correct = [...latest.values()].filter((a) => a.correct).length;
  const accuracy = done ? Math.round((correct / done) * 100) : 0;

  const sorted = S.attempts.slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let run = 0, maxRun = 0;
  for (const a of sorted) {
    if (a.correct) { run++; if (run > maxRun) maxRun = run; } else run = 0;
  }
  let combo = 0;
  for (let i = sorted.length - 1; i >= 0; i--) { if (sorted[i].correct) combo++; else break; }

  const daySet = new Set(sorted.map((a) => sgDate(a.at)));
  const days = [...daySet].sort();
  let maxDayStreak = 0, streak = 0, prev = '';
  for (const d of days) {
    streak = prev && shiftDay(prev, 1) === d ? streak + 1 : 1;
    if (streak > maxDayStreak) maxDayStreak = streak;
    prev = d;
  }
  const today = sgToday();
  let cursor = daySet.has(today) ? today : daySet.has(shiftDay(today, -1)) ? shiftDay(today, -1) : '';
  let dayStreak = 0;
  while (cursor && daySet.has(cursor)) { dayStreak++; cursor = shiftDay(cursor, -1); }

  const weekMap = new Map();
  for (const d of days) {
    const w = weekStart(d);
    if (!weekMap.has(w)) weekMap.set(w, new Set());
    weekMap.get(w).add(d);
  }
  const fullWeek = [...weekMap.values()].some((s) => s.size >= 7);

  const todayAttempts = sorted.filter((a) => sgDate(a.at) === today);
  const todayCount = todayAttempts.length;
  const todayCorrect = todayAttempts.filter((a) => a.correct).length;

  const points = correct * 10 + (S.pkWins || 0) * 80 + days.length * 20;

  let level = LEVELS[0], next = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (points >= LEVELS[i].min) { level = LEVELS[i]; next = LEVELS[i + 1] || null; }
  }
  const levelPercent = next ? Math.min(100, Math.round(((points - level.min) / (next.min - level.min)) * 100)) : 100;

  const total = S.bank ? S.bank.meta.total : 485;
  const chapterStats = S.chapters.map((c) => {
    let cd = 0, cc = 0;
    for (const q of c.questions) {
      const a = latest.get(q.id);
      if (a) { cd++; if (a.correct) cc++; }
    }
    return { id: c.id, title: c.title, short: c.short, total: c.questions.length, done: cd, correct: cc, accuracy: cd ? Math.round((cc / cd) * 100) : 0 };
  });

  const has = new Set();
  if (done >= 1) has.add('first');
  if (maxRun >= 5) has.add('streak5');
  if (maxRun >= 10) has.add('streak10');
  if (maxRun >= 20) has.add('streak20');
  if (correct >= 100) has.add('correct100');
  if (correct >= Math.ceil(total / 2)) has.add('correctHalf');
  if (correct >= total) has.add('allQuestions');
  if (chapterStats.some((c) => c.done >= 20 && c.accuracy >= 90)) has.add('sharp');
  if (maxDayStreak >= 7) has.add('sevenDays');
  if (fullWeek) has.add('fullWeek');
  if ((S.pkWins || 0) >= 5) has.add('pk5');
  if ((S.pkWins || 0) >= 20) has.add('pk20');

  const wrongList = [...latest.entries()].filter(([, a]) => !a.correct).map(([qid, a]) => ({ qid, at: a.at }));

  return {
    done, correct, accuracy, points, level, next, levelPercent, total,
    combo, maxRun, dayStreak, maxDayStreak, fullWeek, activeDays: days.length,
    todayCount, todayCorrect, percent: Math.round((done / total) * 100),
    chapterStats, achs: has, wrongList,
  };
}

/* ---------------- 题库索引 ---------------- */
function buildIndex(bank) {
  S.bank = bank;
  S.chapters = bank.chapters.slice().sort((a, b) => a.order - b.order);
  S.qmap.clear();
  S.qchapter.clear();
  for (const c of S.chapters) {
    for (const q of c.questions) {
      S.qmap.set(q.id, q);
      S.qchapter.set(q.id, c);
    }
  }
  for (const c of S.chapters) {
    const m = new Map();
    for (const q of c.questions) {
      if (!m.has(q.topic)) m.set(q.topic, []);
      m.get(q.topic).push(q);
    }
    c.topicMap = m;
  }
}
const chapterOf = (qid) => S.qchapter.get(qid);

function answerText(q) {
  return q.answer.map((L, i) => L + '．' + (q.options[LETTERS.indexOf(L)] || '')).join('　');
}
function answerLetters(q) { return q.answer.slice().sort().join(''); }

/* ---------------- 渲染骨架 ---------------- */
const NAV = [
  { hash: '#/', label: '题库', char: 'home' },
  { hash: '#/test', label: '随机测试', char: 'test' },
  { hash: '#/knowledge', label: '知识点', char: 'bulb' },
  { hash: '#/wrong', label: '错题本', char: 'flag' },
  { hash: '#/me', label: '我的', char: 'trophy' },
];
const NAV2 = [
  { hash: '#/star', label: '星标收藏', char: 'star' },
  { hash: '#/rank', label: '排行榜', char: 'bolt' },
  { hash: '#/board', label: '留言板', char: 'chat' },
  { hash: '#/pk', label: '联机对战', char: 'shield' },
];

function currentRoute() {
  return (location.hash || '#/').replace(/^#/, '') || '/';
}

function sidebar(active) {
  const st = computeStats();
  const items = NAV.concat(NAV2).map((n) => {
    const on = active === n.hash || (n.hash !== '#/' && active.startsWith(n.hash)) ? ' on' : '';
    return '<a class="nav-item' + on + '" href="' + n.hash + '">' + icon(n.char) + '<span>' + n.label + '</span></a>';
  }).join('');
  return (
    '<aside class="sidebar">' +
      '<div class="brand"><div class="brand-mark">砚</div><div class="brand-text"><b>砚台 · 刷题台</b><span>XISIXIANG QUIZ</span></div></div>' +
      items +
      '<div class="nav-gap"></div>' +
      '<div class="side-user">' +
        '<div class="avatar">' + esc((S.me.nick || '我').slice(0, 1)) + '</div>' +
        '<div class="who"><b>' + esc(S.me.nick) + '</b><span>' + st.level.name + ' · ' + st.points + ' 积分</span></div>' +
        '<button class="icon-btn" data-act="logout" title="退出登录">' + icon('out') + '</button>' +
      '</div>' +
    '</aside>'
  );
}

function topbar() {
  return '<div class="topbar"><div class="brand"><div class="brand-mark">砚</div><div class="brand-text"><b>砚台 · 刷题台</b></div></div>' +
    '<button class="icon-btn" data-act="logout" title="退出登录">' + icon('out') + '</button></div>';
}

function mobileNav(active) {
  return '<nav class="mobile-nav">' + NAV.map((n) => {
    const on = active === n.hash || (n.hash !== '#/' && active.startsWith(n.hash)) ? ' on' : '';
    return '<a class="' + on.trim() + '" href="' + n.hash + '">' + icon(n.char) + '<span>' + n.label + '</span></a>';
  }).join('') + '</nav>';
}

function render(preserveScroll) {
  const app = $('#app');
  const y = window.scrollY;
  try {
    app.innerHTML = renderBody();
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="empty"><b>页面出错了</b>' + esc(e.message) + '</div>';
  }
  app.className = '';
  if (preserveScroll) window.scrollTo(0, y);
}

function renderBody() {
  if (!S.me) return renderAuth();
  if (!S.bank) return '<div class="app-boot"><div class="boot-inner"><div class="boot-mark">砚</div><p>正在载入题库…</p></div></div>';
  const route = currentRoute();
  let inner = '';
  if (route === '/' || route === '') inner = viewHome();
  else if (route.startsWith('/chapter/')) inner = viewQuiz(chapterPractice(route.split('/')[2]));
  else if (route === '/quiz') inner = S.practice ? viewQuiz(S.practice) : viewHome();
  else if (route === '/test') inner = viewTest();
  else if (route === '/knowledge') inner = viewKnowledge();
  else if (route === '/wrong') inner = viewWrong();
  else if (route === '/star') inner = viewStar();
  else if (route === '/me') inner = viewMe();
  else if (route === '/rank') inner = viewRank();
  else if (route === '/board') inner = viewBoard();
  else if (route === '/pk') inner = viewPk();
  else inner = '<div class="empty"><b>页面不存在</b>回 <a href="#/" style="color:var(--brand)">首页</a></div>';

  return '<div class="shell">' + sidebar(route || '/') + '<main class="main">' + topbar() + '<div class="wrap">' + inner + '</div></main>' + mobileNav(route || '/') + '</div>';
}

/* ---------------- 登录 / 注册 ---------------- */
function renderAuth() {
  const isLogin = S.authTab === 'login';
  const total = 485;
  return (
    '<div class="auth">' +
      '<div class="auth-side">' +
        '<div style="display:flex;align-items:center;gap:12px"><div class="brand-mark" style="width:40px;height:40px;font-size:19px">砚</div>' +
          '<div style="font-size:15px;letter-spacing:1px;font-weight:700">砚台 · 刷题台</div></div>' +
        '<div><h2>把每一道题<br>都刷成<em>底气</em>。</h2>' +
          '<p>习近平新时代中国特色社会主义思想题库，' + total + ' 道单选与多选，18 个章节、133 个知识点，练习 / 背题 / 挖空随时切换，错题、星标、成就、排行榜全部在你自己的账号里。</p>' +
          '<div class="auth-facts"><div><b>485</b><span>题目总数</span></div><div><b>18</b><span>章节</span></div><div><b>133</b><span>知识点</span></div></div>' +
        '</div>' +
        '<div class="foot">独立部署 · 自有账号库 · 与原题库网站的数据完全隔离</div>' +
      '</div>' +
      '<div class="auth-main"><div class="auth-box">' +
        '<div class="brand"><div class="brand-mark">砚</div><div class="brand-text"><b>砚台 · 刷题台</b><span>专属账号登录</span></div></div>' +
        '<div class="auth-tabs">' +
          '<button class="' + (isLogin ? 'on' : '') + '" data-act="auth-tab" data-tab="login">登录</button>' +
          '<button class="' + (!isLogin ? 'on' : '') + '" data-act="auth-tab" data-tab="register">注册</button>' +
        '</div>' +
        (S.authError ? '<div class="auth-err">' + esc(S.authError) + '</div>' : '') +
        '<form data-form="' + (isLogin ? 'login' : 'register') + '">' +
          '<div class="field"><label>用户名</label><input name="username" autocomplete="username" placeholder="3-20 位，中英文 / 数字 / 下划线" required /></div>' +
          (!isLogin ? '<div class="field"><label>昵称（可留空）</label><input name="nick" autocomplete="nickname" placeholder="显示在排行榜上的名字" /></div>' : '') +
          '<div class="field"><label>密码</label><input name="password" type="password" autocomplete="' + (isLogin ? 'current-password' : 'new-password') + '" placeholder="' + (isLogin ? '输入密码' : '至少 6 位') + '" required /></div>' +
          '<button class="btn btn-primary btn-lg" style="width:100%;margin-top:6px" type="submit">' + (isLogin ? '登录' : '创建账号') + '</button>' +
        '</form>' +
        '<p class="auth-hint">账号保存在这台机器自己的数据库里，<br>跟原题库网站（Supabase）的账号池毫无关系。</p>' +
      '</div></div>' +
    '</div>'
  );
}

/* ---------------- 首页 ---------------- */
function viewHome() {
  const st = computeStats();
  const modeLabel = { practice: '作答后立即判分', recite: '直接查看正确答案', cloze: '先回忆，再逐级揭示选项' };
  const dash = 2 * Math.PI * 26;

  const stat =
    '<div class="stat-grid">' +
      '<div class="stat"><div class="ring"><svg width="62" height="62"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#3f6cf0"/><stop offset="100%" stop-color="#7ba0ff"/></linearGradient></defs>' +
        '<circle class="track" cx="31" cy="31" r="26"/><circle class="fill" cx="31" cy="31" r="26" stroke-dasharray="' + dash.toFixed(1) + '" stroke-dashoffset="' + (dash * (1 - st.percent / 100)).toFixed(1) + '"/></svg>' +
        '<b>' + st.percent + '%</b></div><div><div class="num">' + st.done + '<small>/' + st.total + '</small></div><div class="lbl">总进度</div></div></div>' +
      '<div class="stat stat-accent"><div><div class="num">' + st.done + '</div><div class="lbl">已刷题目</div></div></div>' +
      '<div class="stat ' + (st.done ? 'stat-ok' : '') + '"><div><div class="num">' + (st.done ? st.accuracy + '<small>%</small>' : '—') + '</div><div class="lbl">正确率</div></div></div>' +
      '<div class="stat ' + (st.wrongList.length ? 'stat-bad' : '') + '"><div><div class="num">' + st.wrongList.length + '</div><div class="lbl">待复习错题</div></div></div>' +
    '</div>';

  const tiles =
    '<div class="tile-grid">' +
      '<div class="level-card">' +
        '<div class="level-top"><div><div class="k" style="font-size:12px;color:var(--ink-3)">当前等级</div>' +
        '<div class="level-name">' + st.level.name + '</div></div><div style="text-align:right"><div style="font-size:20px;font-weight:900;color:var(--brand)">' + st.points + '</div><div class="level-next">积分</div></div></div>' +
        '<div class="bar" style="margin-top:10px"><i style="width:' + st.levelPercent + '%"></i></div>' +
        '<div class="level-next" style="margin-top:6px">' + (st.next ? '再 ' + (st.next.min - st.points) + ' 积分升「' + st.next.name + '」' : '已是最高等级') + '</div>' +
      '</div>' +
      '<div class="mini"><div class="k">' + icon('clock') + '今日答题</div><div class="v">' + st.todayCount + '<small> 题</small></div>' +
        '<div class="level-next">答对 ' + st.todayCorrect + ' 题</div></div>' +
      '<div class="mini"><div class="k">' + icon('bolt') + '当前连对</div><div class="v">' + st.combo + '<small> 连</small></div>' +
        '<div class="level-next">历史最高 ' + st.maxRun + ' 连</div></div>' +
      '<div class="mini"><div class="k">' + icon('flag') + '连续打卡</div><div class="v">' + st.dayStreak + '<small> 天</small></div>' +
        '<div class="level-next">累计活跃 ' + st.activeDays + ' 天</div></div>' +
      '<div class="mini"><div class="k">' + icon('trophy') + '成就</div><div class="v">' + st.achs.size + '<small>/12</small></div>' +
        '<div class="bar" style="margin-top:8px"><i style="width:' + Math.round((st.achs.size / 12) * 100) + '%"></i></div></div>' +
    '</div>';

  const chapterCards = st.chapterStats.map((c) => {
    const pct = Math.round((c.done / c.total) * 100);
    const state = c.done === 0 ? '未开始' : c.done >= c.total ? '已刷完' : c.done + '/' + c.total;
    return '<a class="chapter-card" href="#/chapter/' + c.id + '">' +
      '<div class="cc-top"><span class="cc-badge">' + esc(c.short) + '</span><h4>' + esc(stripChapterPrefix(c.title)) + '</h4></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="cc-meta"><span>' + c.total + ' 题 · 正确率 ' + (c.done ? c.accuracy + '%' : '—') + '</span><span>' + state + '</span></div>' +
    '</a>';
  }).join('');

  return (
    '<div class="hero"><div class="hero-inner">' +
      '<div class="hero-kicker">' + icon('book') + '习近平新时代中国特色社会主义思想 · 题库</div>' +
      '<h1>今天，从这一题开始。</h1>' +
      '<div class="hero-sub">18 个章节 · ' + st.total + ' 道题 · 单选与多选，练习 / 背题 / 挖空随时切换</div>' +
      '<div class="hero-actions">' +
        '<button class="btn btn-primary btn-lg" data-act="start-all">刷全部题' + icon('next') + '</button>' +
        '<button class="btn btn-ghost btn-lg" data-act="goto-chapters">按章节刷</button>' +
        '<div class="hero-mode">' +
          ['practice', 'recite', 'cloze'].map((m) =>
            '<button class="' + (S.homeMode === m ? 'on' : '') + '" data-act="home-mode" data-mode="' + m + '">' +
            ({ practice: '练习', recite: '背题', cloze: '挖空' })[m] + '</button>').join('') +
        '</div>' +
        '<span class="hero-mode-tip">' + modeLabel[S.homeMode] + '</span>' +
      '</div>' +
    '</div></div>' +
    stat + tiles +
    '<div class="section"><div class="card test-card">' +
      '<div class="lead"><div class="test-icon">' + icon('test') + '</div><div><h3>随机测试</h3>' +
        '<p>从 ' + st.total + ' 题中随机抽题，交卷后统一公布答案，错题自动入本。</p></div></div>' +
      '<div class="chip-row">' + [10, 20, 30, 50].map((n) =>
        '<button class="chip ' + (S.testCount === n ? 'on' : '') + '" data-act="test-count" data-n="' + n + '">' + n + '题</button>').join('') +
        '<button class="chip ' + (S.testCount === 0 ? 'on' : '') + '" data-act="test-count" data-n="0">全部</button>' +
        '<button class="btn btn-primary" data-act="start-test">开始测试</button></div>' +
    '</div></div>' +
    '<div class="section" id="chapters"><div class="section-head"><h2>按章节刷题</h2>' +
      '<span class="more">' + st.chapterStats.filter((c) => c.done > 0).length + ' / 18 章已开始</span></div>' +
      '<div class="chapter-grid">' + chapterCards + '</div></div>'
  );
}

function stripChapterPrefix(t) {
  return t.replace(/^第[一二三四五六七八九十]+章\s*/, '');
}

/* ---------------- 刷题会话 ---------------- */
function chapterPractice(id) {
  const ch = S.chapters.find((c) => c.id === id);
  if (!ch) return null;
  if (S.practice && S.practice.chapterId === id) return S.practice;
  S.practice = {
    chapterId: id, title: ch.title, short: ch.short,
    qids: ch.questions.map((q) => q.id), idx: 0,
    mode: S.homeMode, chosen: {}, graded: {}, reveal: {},
  };
  return S.practice;
}

function newSession(opts) {
  S.practice = Object.assign({
    chapterId: null, title: '', short: '',
    qids: [], idx: 0, mode: 'practice', chosen: {}, graded: {}, reveal: {}, src: 'practice',
  }, opts);
  return S.practice;
}

function viewQuiz(sess) {
  if (!sess || !sess.qids.length) return '<div class="empty"><b>这里还没有题</b>先回首页选一章吧</div>';
  const q = S.qmap.get(sess.qids[sess.idx]);
  const total = sess.qids.length;
  const chosen = sess.chosen[q.id] || [];
  const graded = !!sess.graded[q.id];
  const revealN = sess.reveal[q.id] || 0;
  const mode = sess.mode;
  const starred = S.starred.has(q.id);

  let stem = esc(q.stem);
  stem = stem.replace(/_{3,}/g, '<span class="blank"></span>');

  const opts = q.options.map((o, i) => {
    const L = LETTERS[i];
    const isSel = chosen.indexOf(L) >= 0;
    const isRight = q.answer.indexOf(L) >= 0;
    let cls = 'opt';
    let showText = true;
    if (mode === 'cloze' && !graded) {
      const shown = i < revealN;
      if (!shown) { cls += ' veiled'; }
      else showText = true;
    }
    if (isSel && !graded) cls += ' sel';
    if (graded || mode === 'recite') {
      cls += ' locked';
      if (isRight) cls += ' right';
      else if (isSel) cls += ' wrong';
    }
    return '<button class="' + cls + '" data-act="opt" data-l="' + L + '"' + (graded || mode === 'recite' ? ' disabled' : '') + '>' +
      '<span class="lt">' + L + '</span><span>' + (showText ? esc(o) : '　') + '</span></button>';
  }).join('');

  let verdict = '';
  if (graded) {
    const right = answerLetters(q);
    const mine = chosen.slice().sort().join('');
    const ok = right === mine;
    verdict = '<div class="verdict ' + (ok ? 'ok' : 'bad') + '">' + icon(ok ? 'check' : 'x') +
      '<div>' + (ok ? '<b>答对了。</b>' : '<b>答错了。</b>') + ' 正确答案：<span class="ans">' + esc(q.answer.join('')) + '</span>' +
      (ok ? '' : '<br>' + esc(answerText(q))) + '</div></div>';
  } else if (mode === 'recite') {
    verdict = '<div class="verdict info">' + icon('bulb') + '<div><b>背题模式：</b>正确答案标绿 — <span class="ans">' + esc(q.answer.join('')) + '</span><br>' + esc(answerText(q)) + '</div></div>';
  } else if (mode === 'cloze') {
    verdict = '<div class="verdict info">' + icon('bulb') + '<div><b>挖空模式：</b>先在脑子里回忆，再逐个揭示选项（已揭示 ' + revealN + '/' + q.options.length + '）。</div></div>';
  }

  const needSubmit = mode === 'practice' && !graded && (q.type === 'multi' || chosen.length !== 1);
  let footBtns = '';
  if (mode === 'cloze' && !graded) {
    footBtns += '<button class="btn btn-ghost" data-act="reveal-one"' + (revealN >= q.options.length ? ' disabled' : '') + '>揭示一个选项</button>';
    footBtns += '<button class="btn" data-act="reveal-all">全部答案</button>';
  } else if (needSubmit) {
    footBtns += '<button class="btn btn-primary" data-act="submit-answer"' + (chosen.length ? '' : ' disabled') + '>提交答案</button>';
  } else if (graded) {
    footBtns += '<span class="kbd">按 <b>Enter</b> 下一题</span>';
  }

  const dots = mode === 'test' ? '' : '';

  return (
    '<div class="quiz-head">' +
      '<button class="back-btn" data-act="back-home">' + icon('back') + '</button>' +
      '<div class="quiz-title"><h2>' + esc(sess.short || '综合练习') + '</h2><p>' + esc(stripChapterPrefix(sess.title) || '随机题目') + '</p></div>' +
      '<div class="seg">' +
        ['practice', 'recite', 'cloze'].map((m) =>
          '<button class="' + (mode === m ? 'on' : '') + '" data-act="quiz-mode" data-mode="' + m + '">' +
          ({ practice: '练习', recite: '背题', cloze: '挖空' })[m] + '</button>').join('') +
      '</div>' +
    '</div>' +
    '<div class="quiz-progress"><div class="bar"><i style="width:' + Math.round(((sess.idx + 1) / total) * 100) + '%"></i></div>' +
      '<span>' + (sess.idx + 1) + ' / ' + total + '</span></div>' +
    '<div class="card q-card">' +
      '<div class="q-meta">' +
        '<span class="tag">' + (q.type === 'multi' ? '多选题' : '单选题') + '</span>' +
        '<span class="tag gray">难度 ' + '★★★'.slice(0, Math.max(1, q.difficulty || 1)) + '</span>' +
        '<span class="tag gray">' + esc(q.topic) + '</span>' +
        '<span class="spacer"></span>' +
        '<button class="star-btn ' + (starred ? 'on' : '') + '" data-act="star" data-qid="' + q.id + '" title="收藏这道题">' + icon('star') + '</button>' +
      '</div>' +
      '<div class="q-stem">' + stem + '</div>' +
      '<div class="opts">' + opts + '</div>' +
      verdict +
      '<div class="quiz-foot">' +
        '<div style="display:flex;gap:8px">' +
          '<button class="btn btn-ghost btn-sm" data-act="prev-q"' + (sess.idx === 0 ? ' disabled' : '') + '>' + icon('back') + '上一题</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="next-q">下一题' + icon('next') + '</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;align-items:center">' + footBtns + '</div>' +
      '</div>' +
      '<div class="kbd" style="margin-top:10px;text-align:center">快捷键：<b>A</b><b>B</b><b>C</b><b>D</b> 选择 · <b>Enter</b> 提交 / 下一题 · <b>←</b><b>→</b> 翻页</div>' +
    '</div>'
  );
}

/* ---------------- 随机测试 ---------------- */
function viewTest() {
  if (S.test && S.test.started) return viewTestRun();
  const total = S.bank.meta.total;
  const counts = [10, 20, 30, 50];
  return (
    '<div class="page-head"><div><h1>随机测试</h1><p>从 ' + total + ' 道题中随机抽题，交卷后统一公布答案，错题自动进错题本</p></div></div>' +
    '<div class="card" style="padding:28px">' +
      '<div class="test-icon" style="width:52px;height:52px;margin-bottom:14px">' + icon('test') + '</div>' +
      '<h3 style="font-size:18px;font-weight:900">选题量，开始测</h3>' +
      '<p style="color:var(--ink-3);font-size:13px;margin-top:6px">测试过程中不显示对错，交卷后一次性给结果与逐题回顾。</p>' +
      '<div class="chip-row" style="margin:20px 0">' +
        counts.map((n) => '<button class="chip ' + (S.testCount === n ? 'on' : '') + '" data-act="test-count" data-n="' + n + '">' + n + ' 题</button>').join('') +
        '<button class="chip ' + (S.testCount === 0 ? 'on' : '') + '" data-act="test-count" data-n="0">全部 ' + total + ' 题</button>' +
      '</div>' +
      '<button class="btn btn-primary btn-lg" data-act="start-test">开始测试' + icon('next') + '</button>' +
    '</div>'
  );
}

function pickRandom(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return n >= a.length ? a : a.slice(0, n);
}

function startTest() {
  const all = S.chapters.flatMap((c) => c.questions.map((q) => q.id));
  const n = S.testCount === 0 ? all.length : S.testCount;
  const qids = pickRandom(all, n);
  S.test = { started: true, qids, idx: 0, answers: {}, marked: new Set(), startedAt: Date.now(), finished: false, score: 0 };
  location.hash = '#/test';
  render();
}

function viewTestRun() {
  const t = S.test;
  if (t.finished) return viewTestResult();
  const q = S.qmap.get(t.qids[t.idx]);
  const chosen = t.answers[q.id] || [];
  const opts = q.options.map((o, i) => {
    const L = LETTERS[i];
    const sel = chosen.indexOf(L) >= 0;
    return '<button class="opt' + (sel ? ' sel' : '') + '" data-act="t-opt" data-l="' + L + '"><span class="lt">' + L + '</span><span>' + esc(o) + '</span></button>';
  }).join('');
  const dots = t.qids.map((id, i) => {
    const cls = ['dot'];
    if (t.answers[id] && t.answers[id].length) cls.push('done');
    if (i === t.idx) cls.push('cur');
    if (t.marked.has(id)) cls.push('marked');
    return '<button class="' + cls.join(' ') + '" data-act="t-jump" data-i="' + i + '">' + (i + 1) + '</button>';
  }).join('');
  const answered = t.qids.filter((id) => t.answers[id] && t.answers[id].length).length;
  const remain = t.qids.length - answered;

  return (
    '<div class="quiz-head">' +
      '<button class="back-btn" data-act="test-abort">' + icon('back') + '</button>' +
      '<div class="quiz-title"><h2>随机测试</h2><p>共 ' + t.qids.length + ' 题 · 已答 ' + answered + ' · 未答 ' + remain + '</p></div>' +
      '<button class="btn btn-ghost btn-sm" data-act="t-mark">' + (t.marked.has(q.id) ? '取消标记' : '标记本题') + '</button>' +
      '<button class="btn btn-primary btn-sm" data-act="t-submit">交卷</button>' +
    '</div>' +
    '<div class="dot-nav">' + dots + '</div>' +
    '<div class="card q-card">' +
      '<div class="q-meta"><span class="tag">' + (q.type === 'multi' ? '多选题' : '单选题') + '</span>' +
        '<span class="tag gray">' + esc(q.topic) + '</span><span class="spacer"></span>' +
        '<span class="tag gray">' + (t.idx + 1) + ' / ' + t.qids.length + '</span></div>' +
      '<div class="q-stem">' + esc(q.stem).replace(/_{3,}/g, '<span class="blank"></span>') + '</div>' +
      '<div class="opts">' + opts + '</div>' +
      '<div class="quiz-foot"><div style="display:flex;gap:8px">' +
        '<button class="btn btn-ghost btn-sm" data-act="t-prev"' + (t.idx === 0 ? ' disabled' : '') + '>上一题</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="t-next">下一题</button></div>' +
        '<span class="kbd">测试中不显示对错，交卷后统一公布</span>' +
      '</div>' +
    '</div>'
  );
}

function viewTestResult() {
  const t = S.test;
  const results = t.qids.map((id) => {
    const q = S.qmap.get(id);
    const mine = (t.answers[id] || []).slice().sort().join('');
    const right = answerLetters(q);
    return { q, mine, right, ok: mine === right };
  });
  const okCount = results.filter((r) => r.ok).length;
  const pct = Math.round((okCount / results.length) * 100);
  const dash = 2 * Math.PI * 56;

  const review = results.map((r, i) =>
    '<div class="review-item">' +
      '<div class="review-stem">' + (i + 1) + '. ' + esc(r.q.stem) + '</div>' +
      '<div class="review-row"><span class="k">你的答案</span><span class="tag ' + (r.ok ? 'ok' : 'bad') + '">' + (r.mine || '未作答') + '</span>' +
      '<span class="k">正确答案</span><span class="tag ok">' + esc(r.right) + '</span></div>' +
      (r.ok ? '' : '<div class="review-row" style="margin-top:6px"><span class="k">解析</span><span>' + esc(answerText(r.q)) + '</span></div>') +
    '</div>').join('');

  return (
    '<div class="page-head"><div><h1>测试结果</h1><p>' + t.qids.length + ' 题 · 用时 ' + Math.max(1, Math.round((Date.now() - t.startedAt) / 60000)) + ' 分钟</p></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" data-act="test-again">再来一套</button>' +
      '<button class="btn btn-primary" data-act="test-done">回到题库</button></div></div>' +
    '<div class="card" style="margin-bottom:16px"><div class="result-hero">' +
      '<div class="score-ring"><svg width="132" height="132"><defs><linearGradient id="sr" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#3f6cf0"/><stop offset="100%" stop-color="#7ba0ff"/></linearGradient></defs>' +
        '<circle class="track" cx="66" cy="66" r="56"/><circle cx="66" cy="66" r="56" stroke="url(#sr)" stroke-dasharray="' + dash.toFixed(1) + '" stroke-dashoffset="' + (dash * (1 - pct / 100)).toFixed(1) + '"/></svg>' +
        '<b>' + pct + '<small style="font-size:14px">分</small></b></div>' +
      '<div style="flex:1;min-width:200px"><h3 style="font-size:20px;font-weight:900">答对 ' + okCount + ' / ' + results.length + ' 题</h3>' +
        '<p style="color:var(--ink-3);font-size:13px;margin-top:6px">' + (results.length - okCount) + ' 道错题已自动进入错题本，可随时复习。</p>' +
        '<div style="display:flex;gap:18px;margin-top:14px">' +
          '<div><div style="font-size:20px;font-weight:900;color:var(--ok)">' + okCount + '</div><div class="level-next">答对</div></div>' +
          '<div><div style="font-size:20px;font-weight:900;color:var(--bad)">' + (results.length - okCount) + '</div><div class="level-next">答错</div></div>' +
          '<div><div style="font-size:20px;font-weight:900;color:var(--brand)">+' + okCount * 10 + '</div><div class="level-next">积分</div></div>' +
        '</div></div>' +
    '</div></div>' +
    '<div class="card"><div class="section-head"><h2>逐题回顾</h2></div>' + review + '</div>'
  );
}

/* ---------------- 知识点 ---------------- */
function viewKnowledge() {
  const kw = S.search.trim();
  let hitQuestions = [];
  if (kw) {
    for (const c of S.chapters) {
      for (const q of c.questions) {
        if (q.stem.indexOf(kw) >= 0 || q.topic.indexOf(kw) >= 0 || c.title.indexOf(kw) >= 0) hitQuestions.push({ c, q });
      }
    }
  }
  const kpCount = S.chapters.reduce((n, c) => n + c.topicMap.size, 0);

  const head =
    '<div class="page-head"><div><h1>知识点汇总</h1><p>18 章 · ' + kpCount + ' 个知识点，按知识点回看题目与答案</p></div></div>' +
    '<div class="kp-search" style="margin-bottom:16px">' + icon('search') +
      '<input id="kp-input" placeholder="搜索章节、知识点或题干…" value="' + esc(S.search) + '" />' +
    '</div>';

  if (kw) {
    return head + '<div class="card">' +
      (hitQuestions.length
        ? '<div class="level-next" style="margin-bottom:10px">命中 ' + hitQuestions.length + ' 道题</div>' +
          hitQuestions.slice(0, 120).map(({ c, q }) =>
            '<div class="kp-q"><div class="s"><span class="tag gray" style="margin-right:6px">' + esc(c.short) + '</span>' + esc(q.stem) + '</div>' +
            '<div class="a">答案：' + esc(answerText(q)) + '</div></div>').join('')
        : '<div class="empty"><b>没有找到「' + esc(kw) + '」</b>换个词试试</div>') +
      '</div>';
  }

  const list = S.chapters.map((c, ci) => {
    const open = S.openChapters.has(c.id);
    const topics = [...c.topicMap.entries()].map(([t, qs]) =>
      '<div class="topic-row"><div class="t-head"><b>' + esc(t) + '</b><span class="n">' + qs.length + ' 题</span></div>' +
        qs.map((q) => '<div class="kp-q"><div class="s">' + esc(q.stem) + '</div>' +
          '<div class="a">答案：' + esc(answerText(q)) + '</div></div>').join('') +
      '</div>').join('');
    return '<div class="acc' + (open ? ' open' : '') + '">' +
      '<button class="acc-head" data-act="acc" data-id="' + c.id + '">' +
        '<span class="idx">' + esc(c.short) + '</span><h4>' + esc(stripChapterPrefix(c.title)) + '</h4>' +
        '<span class="cnt">' + c.topicMap.size + ' 个知识点 · ' + c.questions.length + ' 题</span>' +
        '<span class="caret">' + icon('next') + '</span>' +
      '</button>' +
      '<div class="acc-body">' + topics + '</div></div>';
  }).join('');

  return head + list;
}

/* ---------------- 错题 / 星标 ---------------- */
function viewWrong() {
  const st = computeStats();
  if (!st.wrongList.length) {
    return '<div class="page-head"><div><h1>错题本</h1><p>最近一次作答错误的题目会自动进来，答对后自动移出</p></div></div>' +
      '<div class="card"><div class="empty"><b>错题本是空的</b>去刷几道题吧</div></div>';
  }
  const rows = st.wrongList.map(({ qid, at }) => {
    const q = S.qmap.get(qid);
    const c = chapterOf(qid);
    return '<div class="review-item"><div class="review-stem">' + esc(q.stem) + '</div>' +
      '<div class="review-row"><span class="tag gray">' + esc(c ? c.short : '') + '</span>' +
      '<span class="tag bad">你的最近一次作答错误</span>' +
      '<span class="k">正确答案</span><span class="tag ok">' + esc(answerLetters(q)) + '</span></div>' +
      '<div class="review-row" style="margin-top:6px"><span class="k">解析</span><span>' + esc(answerText(q)) + '</span></div></div>';
  }).join('');

  return '<div class="page-head"><div><h1>错题本</h1><p>' + st.wrongList.length + ' 道待复习</p></div>' +
      '<button class="btn btn-primary" data-act="review-wrong">开始复习错题' + icon('next') + '</button></div>' +
    '<div class="card">' + rows + '</div>';
}

function viewStar() {
  const ids = [...S.starred];
  if (!ids.length) {
    return '<div class="page-head"><div><h1>星标收藏</h1><p>刷题时点右上角星标，把好题收进来</p></div></div>' +
      '<div class="card"><div class="empty"><b>还没有收藏</b>刷题时点一下星标就能收藏</div></div>';
  }
  const rows = ids.map((qid) => {
    const q = S.qmap.get(qid);
    if (!q) return '';
    return '<div class="review-item"><div class="review-stem">' + esc(q.stem) + '</div>' +
      '<div class="review-row"><span class="tag gray">' + esc(q.topic) + '</span><span class="k">答案</span>' +
      '<span class="tag ok">' + esc(answerText(q)) + '</span>' +
      '<button class="btn btn-sm btn-ghost" style="margin-left:auto" data-act="star" data-qid="' + qid + '">取消收藏</button></div></div>';
  }).join('');
  return '<div class="page-head"><div><h1>星标收藏</h1><p>' + ids.length + ' 道题</p></div>' +
      '<button class="btn btn-primary" data-act="review-star">过一遍收藏' + icon('next') + '</button></div>' +
    '<div class="card">' + rows + '</div>';
}

/* ---------------- 我的 ---------------- */
function viewMe() {
  const st = computeStats();
  const achGrid = ACHS.map((a) => {
    const got = st.achs.has(a.id);
    return '<div class="ach' + (got ? ' got' : '') + ' tier-' + a.tier + '">' +
      '<div class="em">' + a.char + '</div><b>' + a.name + '</b><span>' + a.desc + '</span></div>';
  }).join('');

  return '<div class="page-head"><div><h1>我的</h1><p>数据都存在你自己的账号里</p></div></div>' +
    '<div class="card" style="margin-bottom:16px"><div class="profile-card">' +
      '<div class="avatar big-avatar">' + esc((S.me.nick || '我').slice(0, 1)) + '</div>' +
      '<div style="flex:1;min-width:180px"><h3 style="font-size:19px;font-weight:900">' + esc(S.me.nick) + '</h3>' +
        '<p style="color:var(--ink-3);font-size:12.5px">账号 ' + esc(S.me.username) + ' · 注册于 ' + esc((S.me.createdAt || '').slice(0, 10)) + '</p></div>' +
      '<div style="text-align:right"><div class="level-name">' + st.level.name + '</div>' +
        '<div class="level-next">' + st.points + ' 积分' + (st.next ? ' · 距' + st.next.name + ' ' + (st.next.min - st.points) : '') + '</div></div>' +
    '</div>' +
    '<div class="bar" style="margin-top:16px"><i style="width:' + st.levelPercent + '%"></i></div>' +
    '<div style="display:flex;justify-content:space-between;margin-top:6px" class="level-next">' +
      '<span>' + st.level.name + '</span><span>' + (st.next ? st.next.name + '（' + st.next.min + ' 分）' : '满级') + '</span></div>' +
    '</div>' +

    '<div class="card" style="margin-bottom:16px"><div class="section-head"><h2>成就</h2>' +
      '<span class="more">' + st.achs.size + ' / 12</span></div>' +
      '<div class="ach-grid">' + achGrid + '</div></div>' +

    '<div class="card"><div class="section-head"><h2>数据明细</h2></div>' +
      '<div class="data-list">' +
        [['已刷题目', st.done + ' / ' + st.total], ['答对题目', st.correct + ' 题'], ['正确率', st.done ? st.accuracy + '%' : '—'],
         ['总积分', st.points], ['今日答题', st.todayCount + ' 题'], ['当前连对', st.combo + ' 连'],
         ['历史最高连对', st.maxRun + ' 连'], ['连续打卡', st.dayStreak + ' 天'], ['累计活跃', st.activeDays + ' 天'],
         ['最长连续', st.maxDayStreak + ' 天'], ['待复习错题', st.wrongList.length + ' 题'], ['收藏题目', S.starred.size + ' 题'],
         ['PK 胜场', (S.pkWins || 0) + ' 场']]
          .map(([k, v]) => '<div class="data-row"><span>' + k + '</span><b>' + v + '</b></div>').join('') +
      '</div></div>';
}

/* ---------------- 排行 / 留言 ---------------- */
function viewRank() {
  if (!S.rank) {
    api('/api/rank').then((r) => { S.rank = r; render(); }).catch((e) => toast(e.message, true));
    return '<div class="page-head"><div><h1>排行榜</h1><p>按总积分排序，仅统计有答题记录的账号</p></div></div><div class="card"><div class="empty">正在加载…</div></div>';
  }
  const rows = S.rank.rows.map((r, i) => {
    const top = i < 3 ? ' top' + (i + 1) : '';
    return '<div class="rank-row"><div class="rank-no' + top + '">' + (i + 1) + '</div>' +
      '<div class="avatar" style="width:32px;height:32px;border-radius:9px;font-size:13px">' + esc((r.nick || '我').slice(0, 1)) + '</div>' +
      '<div class="who"><b>' + esc(r.nick) + (r.nick === S.rank.me ? '（你）' : '') + '</b><span>已刷 ' + r.done + ' 题 · 答对 ' + r.correct + '</span></div>' +
      '<div class="pts">' + r.points + '</div></div>';
  }).join('');
  return '<div class="page-head"><div><h1>排行榜</h1><p>按总积分排序 · 答对一题 10 分，活跃一天 20 分，PK 胜一场 80 分</p></div></div>' +
    '<div class="card">' + (rows || '<div class="empty"><b>还没有人上榜</b>刷几道题就能上榜</div>') + '</div>';
}

function viewBoard() {
  if (!S.board) {
    api('/api/board').then((r) => { S.board = r.messages; render(); }).catch((e) => toast(e.message, true));
    return '<div class="page-head"><div><h1>留言板</h1><p>随便聊两句</p></div></div><div class="card"><div class="empty">正在加载…</div></div>';
  }
  const list = S.board.map((m) =>
    '<div class="msg"><div class="avatar" style="width:34px;height:34px">' + esc((m.nick || '我').slice(0, 1)) + '</div>' +
      '<div class="body"><div class="meta"><b>' + esc(m.nick) + '</b>' + esc(new Date(m.at).toLocaleString('zh-CN', { hour12: false })) + '</div>' +
      '<p>' + esc(m.text) + '</p></div></div>').join('');
  return '<div class="page-head"><div><h1>留言板</h1><p>学习心得、错题吐槽、互相打气都行</p></div></div>' +
    '<div class="card">' +
      '<form class="composer" data-form="msg"><input name="text" placeholder="说点什么…（最多 300 字）" maxlength="300" autocomplete="off" />' +
      '<button class="btn btn-primary" type="submit">发送</button></form>' +
      '<div>' + (list || '<div class="empty"><b>还没有留言</b>来占个沙发</div>') + '</div>' +
    '</div>';
}

/* ---------------- 联机对战 ---------------- */
function viewPk() {
  if (S.pk && S.pk.room) return viewPkRoom();
  return '<div class="page-head"><div><h1>联机对战</h1><p>同一套题，两个人各答一遍，分高者胜；胜场计入积分与成就</p></div></div>' +
    '<div class="tile-grid" style="grid-template-columns:repeat(2,1fr)">' +
      '<div class="card"><h3 style="font-size:16px;font-weight:900;margin-bottom:4px">创建房间</h3>' +
        '<p style="color:var(--ink-3);font-size:12.5px;margin-bottom:14px">生成一个 6 位房间号发给同学</p>' +
        '<button class="btn btn-primary" data-act="pk-create">创建 10 题房间</button></div>' +
      '<div class="card"><h3 style="font-size:16px;font-weight:900;margin-bottom:4px">加入房间</h3>' +
        '<p style="color:var(--ink-3);font-size:12.5px;margin-bottom:14px">输入对方给的房间号</p>' +
        '<form data-form="pk-join" style="display:flex;gap:8px"><input name="code" maxlength="6" placeholder="6 位房间号" ' +
        'style="flex:1;height:42px;border-radius:12px;border:1px solid var(--line);padding:0 14px;font-family:inherit;font-size:14px;outline:none" />' +
        '<button class="btn btn-primary" type="submit">加入</button></form></div>' +
    '</div>' +
    '<div class="card" style="margin-top:16px"><div class="section-head"><h2>对战怎么算分</h2></div>' +
      '<p style="color:var(--ink-2);font-size:13.5px;line-height:1.9">两人拿到完全相同的 10 道题，各自作答后交卷；按答对题数×10 计分，分高者胜。' +
      '胜一场 +80 积分，同时推进「沙场宿将 / 常胜将军」两个成就。</p></div>';
}

function viewPkRoom() {
  const room = S.pk.room;
  const me = room.players.find((p) => p.nick === S.me.nick);
  const both = room.players.length === 2 && room.players.every((p) => p.score !== null);
  const players = room.players.map((p) =>
    '<div class="rank-row"><div class="avatar" style="width:32px;height:32px;border-radius:9px;font-size:13px">' + esc((p.nick || '?').slice(0, 1)) + '</div>' +
      '<div class="who"><b>' + esc(p.nick) + (p.nick === S.me.nick ? '（你）' : '') + '</b>' +
      '<span>' + (p.score === null ? '还没交卷' : '得分 ' + p.score) + '</span></div></div>').join('');

  let body;
  if (S.pk.playing) {
    const s = S.practice;
    body = viewQuiz(s);
  } else if (both) {
    const sorted = room.players.slice().sort((a, b) => b.score - a.score);
    const win = sorted[0].score === sorted[1].score ? null : sorted[0];
    body = '<div class="card" style="margin-top:16px"><div class="empty" style="padding:26px">' +
      '<b style="font-size:20px;color:var(--ink)">' + (win ? (win.nick === S.me.nick ? '你赢了 🎉' : esc(win.nick) + ' 赢了') : '平局') + '</b>' +
      '<p style="margin-top:8px">' + room.players.map((p) => esc(p.nick) + '：' + p.score + ' 分').join('　·　') + '</p></div>' +
      '<div style="display:flex;gap:8px;justify-content:center;padding-bottom:10px">' +
      '<button class="btn btn-ghost" data-act="pk-leave">退出房间</button></div></div>';
  } else {
    body = '<div class="card" style="margin-top:16px"><div class="empty" style="padding:26px"><b>房间号 ' + esc(room.code) + '</b>' +
      '<p style="margin-top:6px">把房间号发给同学，等对方加入。答题后可先交卷，等对方交卷后自动出结果。</p>' +
      '<div style="display:flex;gap:8px;justify-content:center;margin-top:16px">' +
      '<button class="btn btn-primary" data-act="pk-play">' + (me && me.score !== null ? '重新作答' : '开始作答 10 题') + '</button>' +
      '<button class="btn btn-ghost" data-act="pk-refresh">刷新状态</button>' +
      '<button class="btn btn-ghost" data-act="pk-leave">退出</button></div></div></div>';
  }

  return '<div class="page-head"><div><h1>对战房间 ' + esc(room.code) + '</h1><p>' + room.qids.length + ' 道题 · ' + room.players.length + '/2 人</p></div></div>' +
    '<div class="card"><div class="section-head"><h2>对手与比分</h2></div>' + players + '</div>' + body;
}

/* ============================================================
   交互
   ============================================================ */

function applyUser(u) {
  S.me = { id: u.id, username: u.username, nick: u.nick, createdAt: u.createdAt };
  S.attempts = Array.isArray(u.attempts) ? u.attempts : [];
  S.starred = new Set(Array.isArray(u.starred) ? u.starred : []);
  S.pkWins = u.pkWins || 0;
  S.points = u.points || 0;
}

function afterChange(preserveScroll) {
  render(preserveScroll !== false);
}

function allQids() {
  return S.chapters.flatMap((c) => c.questions.map((q) => q.id));
}

async function record(qid, correct, src) {
  S.attempts.push({ id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), questionId: qid, correct: !!correct, at: new Date().toISOString() });
  try {
    const r = await api('/api/attempt', { method: 'POST', body: { questionId: qid, correct: !!correct, src: src || 'practice' } });
    if (typeof r.points === 'number') S.points = r.points;
  } catch (e) {
    toast('作答记录没同步上：' + e.message, true);
  }
}

/* --- 刷题会话内的操作 --- */
function gradeCurrent() {
  const s = S.practice;
  if (!s) return false;
  const q = S.qmap.get(s.qids[s.idx]);
  const mine = (s.chosen[q.id] || []).slice().sort().join('');
  if (!mine) return false;
  const ok = mine === answerLetters(q);
  s.graded[q.id] = true;
  if (s.mode === 'practice') {
    record(q.id, ok, s.src || 'practice');
    if (s.pk && ok) s.pkScore = (s.pkScore || 0) + 1;
  }
  return ok;
}

function pickLetter(L) {
  const s = S.practice;
  if (!s) return;
  const q = S.qmap.get(s.qids[s.idx]);
  if (s.graded[q.id] || s.mode === 'recite') return;
  if (s.mode === 'cloze') {
    // 挖空模式下，点击未揭示的选项 = 揭示它
    const i = LETTERS.indexOf(L);
    if (i >= (s.reveal[q.id] || 0)) {
      s.reveal[q.id] = i + 1;
      afterChange(true);
      return;
    }
  }
  const cur = s.chosen[q.id] || [];
  if (q.type === 'multi') {
    const idx = cur.indexOf(L);
    s.chosen[q.id] = idx >= 0 ? cur.filter((x) => x !== L) : cur.concat([L]);
  } else {
    s.chosen[q.id] = [L];
    if (s.mode === 'practice') gradeCurrent();
  }
  afterChange(true);
}

function moveQ(delta) {
  const s = S.practice;
  if (!s) return;
  const next = s.idx + delta;
  if (next < 0) return;
  if (next >= s.qids.length) {
    if (s.pk) { finishPk(); return; }
    toast('这一组已经刷完了');
    return;
  }
  s.idx = next;
  afterChange(true);
}

function startAll() {
  newSession({ title: '全部题目', short: '全部题库', qids: allQids(), mode: S.homeMode, src: 'all' });
  location.hash = '#/quiz';
  render();
}

/* --- 测试 --- */
function testPick(L) {
  const t = S.test;
  if (!t || !t.started || t.finished) return;
  const q = S.qmap.get(t.qids[t.idx]);
  const cur = t.answers[q.id] || [];
  if (q.type === 'multi') {
    const i = cur.indexOf(L);
    t.answers[q.id] = i >= 0 ? cur.filter((x) => x !== L) : cur.concat([L]);
  } else {
    t.answers[q.id] = [L];
  }
  render(true);
}
function testMove(delta) {
  const t = S.test;
  if (!t) return;
  const next = t.idx + delta;
  if (next < 0 || next >= t.qids.length) return;
  t.idx = next;
  render(true);
}

function submitTest(force) {
  const t = S.test;
  if (!t) return;
  const unanswered = t.qids.filter((id) => !(t.answers[id] && t.answers[id].length)).length;
  if (!force && unanswered && !confirm('还有 ' + unanswered + ' 题没作答，确定交卷吗？')) return;
  let ok = 0;
  for (const id of t.qids) {
    const mine = (t.answers[id] || []).slice().sort().join('');
    const q = S.qmap.get(id);
    const right = answerLetters(q);
    if (!mine) continue; // 未作答不计入记录
    const good = mine === right;
    if (good) ok++;
    record(id, good, 'test');
  }
  t.finished = true;
  t.score = ok;
  render();
}

/* --- PK --- */
async function pkCreate() {
  try {
    const r = await api('/api/pk/create', { method: 'POST', body: { count: 10 } });
    S.pk = { room: r.room, playing: false };
    render();
    startPkPoll();
  } catch (e) { toast(e.message, true); }
}
async function pkJoin(code) {
  try {
    const r = await api('/api/pk/join', { method: 'POST', body: { code } });
    S.pk = { room: r.room, playing: false };
    location.hash = '#/pk';
    render();
    startPkPoll();
  } catch (e) { toast(e.message, true); }
}
function pkPlay() {
  const room = S.pk.room;
  newSession({ title: '联机对战 · 房间 ' + room.code, short: '联机对战', qids: room.qids.slice(), mode: 'practice', src: 'pk', pk: true, pkScore: 0 });
  S.pk.playing = true;
  render();
}
async function finishPk() {
  const s = S.practice;
  if (!s || !s.pk) return;
  const score = s.pkScore || 0;
  S.pk.playing = false;
  try {
    const r = await api('/api/pk/submit', { method: 'POST', body: { code: S.pk.room.code, score } });
    S.pk.room = r.room;
    const me = await api('/api/me');
    applyUser(me.user);
    toast('已交卷，得分 ' + score + ' 分');
    render();
    startPkPoll();
  } catch (e) { toast(e.message, true); }
}
function startPkPoll() {
  stopPkPoll();
  S.pkPoll = setInterval(async () => {
    if (!S.pk || !S.pk.room) return stopPkPoll();
    try {
      const r = await api('/api/pk/room?code=' + encodeURIComponent(S.pk.room.code));
      S.pk.room = r.room;
      if (S.pk.playing) return;
      render();
      if (r.room.settled) stopPkPoll();
    } catch (e) { /* 房间过期就停 */ stopPkPoll(); }
  }, 4000);
}
function stopPkPoll() {
  if (S.pkPoll) { clearInterval(S.pkPoll); S.pkPoll = null; }
}

/* --- 事件 --- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.getAttribute('data-act');
  if (el.tagName === 'A') return;

  switch (act) {
    case 'auth-tab':
      S.authTab = el.getAttribute('data-tab');
      S.authError = '';
      render();
      break;

    case 'logout':
      api('/api/logout', { method: 'POST' }).catch(() => {});
      stopPkPoll();
      S.me = null; S.attempts = []; S.starred = new Set(); S.practice = null; S.test = null; S.pk = null;
      S.rank = null; S.board = null;
      render();
      break;

    case 'home-mode':
      S.homeMode = el.getAttribute('data-mode');
      if (S.practice) S.practice.mode = S.homeMode;
      render();
      break;

    case 'start-all':
      startAll();
      break;

    case 'goto-chapters': {
      const node = document.getElementById('chapters');
      if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }

    case 'test-count':
      S.testCount = Number(el.getAttribute('data-n'));
      render();
      break;

    case 'start-test':
      startTest();
      break;

    case 'quiz-mode':
      if (S.practice) { S.practice.mode = el.getAttribute('data-mode'); S.homeMode = S.practice.mode; }
      afterChange(true);
      break;

    case 'opt':
      pickLetter(el.getAttribute('data-l'));
      break;

    case 'submit-answer':
      gradeCurrent();
      afterChange(true);
      break;

    case 'prev-q':
      moveQ(-1);
      break;

    case 'next-q':
      moveQ(1);
      break;

    case 'reveal-one': {
      const s = S.practice;
      const q = S.qmap.get(s.qids[s.idx]);
      s.reveal[q.id] = Math.min(q.options.length, (s.reveal[q.id] || 0) + 1);
      afterChange(true);
      break;
    }
    case 'reveal-all': {
      const s = S.practice;
      const q = S.qmap.get(s.qids[s.idx]);
      s.reveal[q.id] = q.options.length;
      s.mode = 'recite';
      afterChange(true);
      break;
    }

    case 'star': {
      const qid = el.getAttribute('data-qid');
      const on = !S.starred.has(qid);
      api('/api/star', { method: 'POST', body: { questionId: qid, on } })
        .then((r) => {
          S.starred = new Set(r.starred);
          toast(on ? '已收藏' : '已取消收藏');
          render(true);
        })
        .catch((err) => toast(err.message, true));
      break;
    }

    case 'back-home':
      location.hash = '#/';
      render();
      break;

    case 'acc': {
      const id = el.getAttribute('data-id');
      if (S.openChapters.has(id)) S.openChapters.delete(id);
      else S.openChapters.add(id);
      render();
      break;
    }

    case 'review-wrong': {
      const st = computeStats();
      if (!st.wrongList.length) return toast('没有错题');
      newSession({ title: '错题复习', short: '错题本', qids: st.wrongList.map((w) => w.qid), mode: 'practice', src: 'wrong' });
      location.hash = '#/quiz';
      render();
      break;
    }

    case 'review-star': {
      if (!S.starred.size) return toast('还没有收藏');
      newSession({ title: '星标复习', short: '星标收藏', qids: [...S.starred], mode: 'practice', src: 'star' });
      location.hash = '#/quiz';
      render();
      break;
    }

    /* --- 测试 --- */
    case 't-opt':
      testPick(el.getAttribute('data-l'));
      break;
    case 't-jump': {
      S.test.idx = Number(el.getAttribute('data-i'));
      render(true);
      break;
    }
    case 't-next':
      testMove(1);
      break;
    case 't-prev':
      testMove(-1);
      break;
    case 't-mark': {
      const t = S.test;
      const id = t.qids[t.idx];
      if (t.marked.has(id)) t.marked.delete(id); else t.marked.add(id);
      render(true);
      break;
    }
    case 't-submit':
      submitTest(false);
      break;
    case 'test-abort':
      if (confirm('放弃这次测试？已作答的记录不会保存。')) { S.test = null; render(); }
      break;
    case 'test-again':
      S.test = null;
      startTest();
      break;
    case 'test-done':
      S.test = null;
      location.hash = '#/';
      render();
      break;

    /* --- PK --- */
    case 'pk-create':
      pkCreate();
      break;
    case 'pk-play':
      pkPlay();
      break;
    case 'pk-refresh':
      if (S.pk && S.pk.room) {
        api('/api/pk/room?code=' + encodeURIComponent(S.pk.room.code))
          .then((r) => { S.pk.room = r.room; render(); })
          .catch((e) => toast(e.message, true));
      }
      break;
    case 'pk-leave':
      stopPkPoll();
      S.pk = null;
      render();
      break;
    default:
      break;
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.getAttribute('data-form');
  const fd = new FormData(form);

  if (kind === 'login' || kind === 'register') {
    const username = String(fd.get('username') || '').trim();
    const password = String(fd.get('password') || '');
    const nick = String(fd.get('nick') || '').trim();
    if (!username || !password) { S.authError = '用户名和密码都要填'; return render(); }
    try {
      const r = await api('/api/' + kind, { method: 'POST', body: { username, password, nick } });
      applyUser(r.user);
      if (!S.bank) {
        const b = await api('/api/bank');
        buildIndex(b.bank);
      }
      S.authError = '';
      location.hash = '#/';
      render();
      toast(kind === 'register' ? '账号创建好了，开始刷题' : '欢迎回来');
    } catch (err) {
      S.authError = err.message;
      render();
    }
    return;
  }

  if (kind === 'msg') {
    const text = String(fd.get('text') || '').trim();
    if (!text) return;
    try {
      await api('/api/board', { method: 'POST', body: { text } });
      S.board = null;
      render();
    } catch (err) { toast(err.message, true); }
    return;
  }

  if (kind === 'pk-join') {
    const code = String(fd.get('code') || '').trim();
    if (code.length !== 6) return toast('房间号是 6 位数字', true);
    pkJoin(code);
  }
});

let searchTimer = null;
document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'kp-input') {
    S.search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      render();
      const input = document.getElementById('kp-input');
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }, 220);
  }
});

document.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const route = currentRoute();

  if (route === '/test' && S.test && S.test.started && !S.test.finished) {
    const t = S.test;
    const q = S.qmap.get(t.qids[t.idx]);
    if (!q) return;
    const tk = e.key.toUpperCase();
    let ti = -1;
    if (/^[1-8]$/.test(tk)) ti = Number(tk) - 1;
    const tl = 'ABCDEFGH'.indexOf(tk);
    if (tl >= 0) ti = tl;
    if (ti >= 0 && ti < q.options.length) {
      e.preventDefault();
      testPick(LETTERS[ti]);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); testMove(1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); testMove(-1); return; }
    return;
  }

  if (route === '/pk' && S.pk && S.pk.playing) { /* 走刷题快捷键 */ }

  const inQuiz = (route.startsWith('/chapter/') || route === '/quiz' || (route === '/pk' && S.pk && S.pk.playing)) && S.practice;
  if (!inQuiz) return;
  const s = S.practice;
  const q = S.qmap.get(s.qids[s.idx]);
  if (!q) return;
  const key = e.key.toUpperCase();
  const letterIdx = 'ABCDEFGH'.indexOf(key);
  if (letterIdx >= 0 && letterIdx < q.options.length) {
    e.preventDefault();
    pickLetter(LETTERS[letterIdx]);
    return;
  }
  if (/^[1-8]$/.test(key)) {
    const i = Number(key) - 1;
    if (i < q.options.length) { e.preventDefault(); pickLetter(LETTERS[i]); }
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    const graded = s.graded[q.id];
    const needSubmit = s.mode === 'practice' && !graded && (q.type === 'multi' || (s.chosen[q.id] || []).length !== 1);
    if (needSubmit) { gradeCurrent(); afterChange(true); }
    else moveQ(1);
    return;
  }
  if (e.key === 'ArrowRight') { e.preventDefault(); moveQ(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); moveQ(-1); }
});

window.addEventListener('hashchange', () => {
  const route = currentRoute();
  if (route === '/rank') S.rank = null;
  if (route === '/board') S.board = null;
  if (route === '/quiz' && !S.practice) { location.hash = '#/'; return; }
  render();
});

/* ---------------- 启动 ---------------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function showWaking() {
  if (document.getElementById('wake-mask')) return;
  const d = document.createElement('div');
  d.id = 'wake-mask';
  d.className = 'wake-mask';
  d.innerHTML =
    '<div class="wake-box"><div class="wake-ring"></div>' +
    '<b>正在唤醒服务器…</b>' +
    '<p>免费托管闲置后会休眠，第一次打开要等 20–60 秒</p></div>';
  document.body.appendChild(d);
}
function hideWaking() {
  const d = document.getElementById('wake-mask');
  if (d) d.remove();
}

async function boot() {
  showWaking();
  // 冷启动时接口会连不上，重试最多约 50 秒
  let bank = null;
  for (let i = 0; i < 40 && !bank; i++) {
    try {
      const b = await api('/api/bank');
      bank = b.bank;
    } catch (e) {
      if (e.status) break; // 服务器有响应了，说明不是冷启动问题
      await sleep(1200);
    }
  }
  if (bank) buildIndex(bank);
  try {
    const me = await api('/api/me');
    applyUser(me.user);
  } catch (e) {
    S.me = null;
  }
  hideWaking();
  render();
  if (!bank) toast('题库没加载出来，刷新一下试试', true);
}

boot();