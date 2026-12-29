'use strict';
/**
 * 砚台 · 题库刷题  —— 后端服务
 * 纯 Node 原生实现，无第三方依赖。
 * 账号体系：本地自有数据库（data/users.json），scrypt 密码哈希 + HttpOnly 会话 Cookie。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'users.json');
const BANK_FILE = process.env.BANK_FILE || path.join(ROOT, 'data', 'bank.json');
const PORT = Number(process.env.PORT || 7788);
const SESSION_DAYS = 30;

/* 云端存储（可选）：填了这两个环境变量，账号库就改存到 Upstash Redis，
   适配 Render / Railway 这类没有持久磁盘的免费托管；不填则照旧存本地文件。 */
const KV_URL = process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const USE_KV = !!(KV_URL && KV_TOKEN);
const KV_KEY = process.env.KV_KEY || 'yantai:quiz:db';

fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------------- 题库 ---------------- */
const bank = JSON.parse(fs.readFileSync(BANK_FILE, 'utf8'));
const ALL_Q = bank.chapters.flatMap((c) => c.questions);
const QMAP = new Map(ALL_Q.map((q) => [q.id, q]));

/* ---------------- 数据库 ---------------- */
let db = emptyDB();

function emptyDB() {
  return { users: [], sessions: {}, board: [], rooms: [] };
}
function normalizeDB(raw) {
  return {
    users: Array.isArray(raw.users) ? raw.users : [],
    sessions: raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {},
    board: Array.isArray(raw.board) ? raw.board : [],
    rooms: Array.isArray(raw.rooms) ? raw.rooms : [],
  };
}
function loadDBFromFile() {
  try {
    return normalizeDB(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
  } catch (e) {
    return emptyDB();
  }
}

/** 调一条 Upstash Redis 命令（REST，无需任何第三方依赖） */
async function kvCommand(args) {
  const r = await fetch(KV_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (j && j.error) throw new Error(j.error);
  return j ? j.result : null;
}

async function loadDB() {
  if (!USE_KV) return loadDBFromFile();
  let lastErr = null;
  for (let i = 0; i < 5; i++) {
    try {
      const raw = await kvCommand(['GET', KV_KEY]);
      if (!raw) return emptyDB();
      return normalizeDB(JSON.parse(raw));
    } catch (e) {
      lastErr = e;
      console.error(`[kv] 读取云端数据库失败（第 ${i + 1} 次）：${e.message}`);
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  // 读不到就直接退出，让托管平台重启重试；绝不能拿空库去覆盖云端数据
  console.error('[kv] 云端数据库不可用，进程退出以避免覆盖已有数据：', lastErr && lastErr.message);
  process.exit(1);
}

let saveTimer = null;
function saveDB() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, 150);
}

async function persist() {
  const json = JSON.stringify(db);
  if (USE_KV) {
    try {
      await kvCommand(['SET', KV_KEY, json]);
    } catch (e) {
      console.error('[kv] 写入云端数据库失败：', e.message);
    }
    return;
  }
  try {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    console.error('[db] 写入失败：', e.message);
  }
}

/* ---------------- 工具 ---------------- */
const SGT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
const sgDate = (d = new Date()) => SGT.format(d);
const uid = () => crypto.randomUUID();

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password, user) {
  const h = hashPassword(password, user.salt);
  const a = Buffer.from(h, 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** 与原站一致的积分规则：答对题数×10 + PK 胜场×80 + 活跃天数×20 */
function latestByQuestion(attempts) {
  const map = new Map();
  for (const a of attempts) {
    const prev = map.get(a.questionId);
    if (!prev || Date.parse(a.at) >= Date.parse(prev.at)) map.set(a.questionId, a);
  }
  return map;
}
function calcPoints(user) {
  const latest = latestByQuestion(user.attempts || []);
  const correct = [...latest.values()].filter((a) => a.correct).length;
  const days = new Set((user.attempts || []).map((a) => sgDate(new Date(a.at))));
  return correct * 10 + (user.pkWins || 0) * 80 + days.size * 20;
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    nick: user.nick,
    createdAt: user.createdAt,
    pkWins: user.pkWins || 0,
    attempts: user.attempts || [],
    starred: user.starred || [],
    points: calcPoints(user),
  };
}

function json(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}
const ok = (res, data = {}) => json(res, 200, { ok: true, ...data });
const fail = (res, code, msg) => json(res, code, { ok: false, error: msg });

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function currentUser(req) {
  const token = parseCookies(req).yt_sid;
  if (!token) return null;
  const s = db.sessions[token];
  if (!s) return null;
  if (s.exp < Date.now()) {
    delete db.sessions[token];
    saveDB();
    return null;
  }
  return db.users.find((u) => u.id === s.uid) || null;
}
function startSession(res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { uid: user.id, exp: Date.now() + SESSION_DAYS * 864e5 };
  saveDB();
  return token;
}
function cookieHeader(req, token, maxAgeSec) {
  const https = req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted;
  return `yt_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${https ? '; Secure' : ''}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

/* 登录失败限流：同 IP 10 分钟内最多 20 次 */
const loginFails = new Map();
function loginBlocked(ip) {
  const rec = loginFails.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.t0 > 10 * 60e3) {
    loginFails.delete(ip);
    return false;
  }
  return rec.n >= 20;
}
function markLoginFail(ip) {
  const rec = loginFails.get(ip);
  if (!rec || Date.now() - rec.t0 > 10 * 60e3) loginFails.set(ip, { n: 1, t0: Date.now() });
  else rec.n += 1;
}

/* ---------------- 静态文件 ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) return fail(res, 403, 'forbidden');
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      // 前端是 hash 路由的单页应用，未知路径一律回首页
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) return fail(res, 404, 'not found');
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(buf);
  });
}

/* ---------------- 接口 ---------------- */
async function handleApi(req, res, pathname, query) {
  const ip = req.socket.remoteAddress || 'unknown';
  const method = req.method;

  /* --- 注册 --- */
  if (pathname === '/api/register' && method === 'POST') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const nick = String(body.nick || '').trim();

    if (!/^[\w\u4e00-\u9fa5]{3,20}$/.test(username))
      return fail(res, 400, '用户名需 3-20 位，仅限中英文、数字、下划线');
    if (password.length < 6) return fail(res, 400, '密码至少 6 位');
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase()))
      return fail(res, 409, '这个用户名已经被注册了');

    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: uid(),
      username,
      nick: nick.slice(0, 16) || username,
      salt,
      hash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
      attempts: [],
      starred: [],
      pkWins: 0,
    };
    db.users.push(user);
    const token = startSession(res, user);
    saveDB();
    res.setHeader('Set-Cookie', cookieHeader(req, token, SESSION_DAYS * 86400));
    return ok(res, { user: publicUser(user) });
  }

  /* --- 登录 --- */
  if (pathname === '/api/login' && method === 'POST') {
    if (loginBlocked(ip)) return fail(res, 429, '尝试次数过多，请 10 分钟后再试');
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user || !verifyPassword(password, user)) {
      markLoginFail(ip);
      return fail(res, 401, '用户名或密码不对');
    }
    const token = startSession(res, user);
    res.setHeader('Set-Cookie', cookieHeader(req, token, SESSION_DAYS * 86400));
    return ok(res, { user: publicUser(user) });
  }

  /* --- 退出 --- */
  if (pathname === '/api/logout' && method === 'POST') {
    const token = parseCookies(req).yt_sid;
    if (token) delete db.sessions[token];
    res.setHeader('Set-Cookie', cookieHeader(req, '', 0));
    saveDB();
    return ok(res);
  }

  /* --- 当前用户 --- */
  if (pathname === '/api/me' && method === 'GET') {
    const user = currentUser(req);
    if (!user) return fail(res, 401, '未登录');
    return ok(res, { user: publicUser(user) });
  }

  /* --- 题库 --- */
  if (pathname === '/api/bank' && method === 'GET') {
    return ok(res, { bank });
  }

  /* --- 以下接口都要求登录 --- */
  const me = currentUser(req);
  if (pathname.startsWith('/api/')) {
    if (!me) return fail(res, 401, '请先登录');
  }

  /* --- 提交一次作答 --- */
  if (pathname === '/api/attempt' && method === 'POST') {
    const body = await readBody(req);
    const items = Array.isArray(body.items) ? body.items : [body];
    const accepted = [];
    for (const it of items) {
      const qid = String(it.questionId || '');
      if (!QMAP.has(qid)) continue;
      const rec = {
        id: uid(),
        questionId: qid,
        correct: !!it.correct,
        at: new Date().toISOString(),
        src: String(it.src || 'practice').slice(0, 12),
      };
      me.attempts.push(rec);
      accepted.push(rec);
    }
    if (me.attempts.length > 20000) me.attempts = me.attempts.slice(-20000);
    saveDB();
    return ok(res, { accepted: accepted.length, points: calcPoints(me) });
  }

  /* --- 星标 --- */
  if (pathname === '/api/star' && method === 'POST') {
    const body = await readBody(req);
    const qid = String(body.questionId || '');
    if (!QMAP.has(qid)) return fail(res, 400, '题目不存在');
    me.starred = me.starred || [];
    const has = me.starred.includes(qid);
    if (body.on === false || (body.on === undefined && has)) me.starred = me.starred.filter((x) => x !== qid);
    else if (!has) me.starred.push(qid);
    saveDB();
    return ok(res, { starred: me.starred });
  }

  /* --- 排行榜 --- */
  if (pathname === '/api/rank' && method === 'GET') {
    const rows = db.users
      .map((u) => {
        const latest = latestByQuestion(u.attempts || []);
        const correct = [...latest.values()].filter((a) => a.correct).length;
        return { nick: u.nick, username: u.username, points: calcPoints(u), done: latest.size, correct };
      })
      .filter((r) => r.done > 0)
      .sort((a, b) => b.points - a.points || b.correct - a.correct)
      .slice(0, 50);
    return ok(res, { rows, me: me.nick });
  }

  /* --- 留言板 --- */
  if (pathname === '/api/board' && method === 'GET') {
    return ok(res, { messages: db.board.slice(-80).reverse() });
  }
  if (pathname === '/api/board' && method === 'POST') {
    const body = await readBody(req);
    const text = String(body.text || '').trim().slice(0, 300);
    if (!text) return fail(res, 400, '说点什么再发');
    db.board.push({ id: uid(), nick: me.nick, uid: me.id, text, at: new Date().toISOString() });
    if (db.board.length > 500) db.board = db.board.slice(-500);
    saveDB();
    return ok(res);
  }

  /* --- PK：建房 --- */
  if (pathname === '/api/pk/create' && method === 'POST') {
    const body = await readBody(req);
    const count = Math.min(30, Math.max(5, Number(body.count) || 10));
    const pool = ALL_Q.map((q) => q.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const room = {
      code,
      qids: pool.slice(0, count),
      createdAt: new Date().toISOString(),
      ownerId: me.id,
      players: [{ uid: me.id, nick: me.nick, score: null, at: null }],
      settled: false,
    };
    db.rooms = db.rooms.filter((r) => Date.now() - Date.parse(r.createdAt) < 6 * 3600e3);
    db.rooms.push(room);
    saveDB();
    return ok(res, { room: publicRoom(room) });
  }

  /* --- PK：加入 --- */
  if (pathname === '/api/pk/join' && method === 'POST') {
    const body = await readBody(req);
    const code = String(body.code || '').trim();
    const room = db.rooms.find((r) => r.code === code);
    if (!room) return fail(res, 404, '房间号不对或已过期');
    if (room.players.length >= 2 && !room.players.some((p) => p.uid === me.id))
      return fail(res, 409, '这个房间已经满员了');
    if (!room.players.some((p) => p.uid === me.id))
      room.players.push({ uid: me.id, nick: me.nick, score: null, at: null });
    saveDB();
    return ok(res, { room: publicRoom(room) });
  }

  /* --- PK：交卷 --- */
  if (pathname === '/api/pk/submit' && method === 'POST') {
    const body = await readBody(req);
    const room = db.rooms.find((r) => r.code === String(body.code || ''));
    if (!room) return fail(res, 404, '房间已过期');
    const p = room.players.find((x) => x.uid === me.id);
    if (!p) return fail(res, 403, '你不在这个房间');
    p.score = Math.max(0, Math.round(Number(body.score) || 0));
    p.at = new Date().toISOString();
    if (!room.settled && room.players.length === 2 && room.players.every((x) => x.score !== null)) {
      room.settled = true;
      const [a, b] = room.players;
      if (a.score !== b.score) {
        const winner = a.score > b.score ? a : b;
        const wu = db.users.find((u) => u.id === winner.uid);
        if (wu) wu.pkWins = (wu.pkWins || 0) + 1;
      }
    }
    saveDB();
    return ok(res, { room: publicRoom(room) });
  }

  /* --- PK：查看 --- */
  if (pathname === '/api/pk/room' && method === 'GET') {
    const room = db.rooms.find((r) => r.code === String(query.get('code') || ''));
    if (!room) return fail(res, 404, '房间已过期');
    return ok(res, { room: publicRoom(room) });
  }

  return fail(res, 404, '接口不存在');
}

function publicRoom(room) {
  return {
    code: room.code,
    qids: room.qids,
    settled: room.settled,
    players: room.players.map((p) => ({ nick: p.nick, score: p.score, at: p.at })),
  };
}

/* ---------------- 启动 ---------------- */
const server = http.createServer((req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (u.pathname.startsWith('/api/')) {
    handleApi(req, res, u.pathname, u.searchParams).catch((err) => {
      console.error('[api]', u.pathname, err.message);
      if (!res.headersSent) fail(res, 400, err.message === 'bad json' ? '请求格式错误' : '服务异常');
    });
    return;
  }
  serveStatic(req, res, u.pathname);
});

(async function start() {
  db = await loadDB();
  server.listen(PORT, '0.0.0.0', () => {
    const nets = os.networkInterfaces();
    const lan = [];
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === 'IPv4' && !net.internal) lan.push(net.address);
      }
    }
    console.log('');
    console.log('  砚台 · 题库刷题  已启动');
    console.log(`  本机访问：http://localhost:${PORT}`);
    if (lan.length) lan.forEach((ip) => console.log(`  局域网访问：http://${ip}:${PORT}`));
    console.log(`  账号存储：${USE_KV ? '云端 Upstash Redis（key=' + KV_KEY + '）' : DB_FILE}`);
    console.log(`  已有账号：${db.users.length} 个`);
    console.log('');
  });
})();