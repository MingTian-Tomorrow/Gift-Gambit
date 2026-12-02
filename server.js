/**
 * 神秘礼物交易所 - 服务端
 * Node.js + Express + Socket.IO
 *
 * 职责:
 *  1. 访问码校验(每码最多使用 2 次,A、B 各一次)
 *  2. 房间管理与双人实时同步
 *  3. 游戏状态机(服务端持有礼物与格子的真实映射,客户端不可见)
 *  4. 管理后台 API(生成/查询验证码)
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// ---------------------------------------------------------------------------
// 持久化验证码
// 注意: Render 免费层的磁盘是临时的,重启后 data/codes.json 会丢失。
//       生产环境请挂载持久磁盘或改用外部数据库(详见 README)。
// ---------------------------------------------------------------------------
const DATA_DIR = path.join(__dirname, 'data');
const CODES_FILE = path.join(DATA_DIR, 'codes.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let codes = {};
try {
  if (fs.existsSync(CODES_FILE)) {
    codes = JSON.parse(fs.readFileSync(CODES_FILE, 'utf8'));
  }
} catch (e) {
  console.error('读取验证码文件失败:', e.message);
  codes = {};
}

function saveCodes() {
  fs.writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2), 'utf8');
}

// ---------------------------------------------------------------------------
// 内存状态
// ---------------------------------------------------------------------------
const rooms = new Map();        // roomId -> room
const sessions = new Map();     // token -> { code, createdAt }
const socketTokens = new Map(); // socket.id -> token
const tokenRoom = new Map();    // token -> roomId (每个会话同一时间只在一个房间)

// ---------------------------------------------------------------------------
// Express 中间件与 API
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

const MAX_USES = 2; // 每个访问码可供 A、B 各使用一次

// 永久有效的测试码:不消耗次数、永不过期。可通过环境变量自定义;
// 设为 TEST_CODE="" 可彻底禁用。默认码写在代码里,仅用于测试,上线后建议改掉。
const TEST_CODE = (process.env.TEST_CODE !== undefined
  ? process.env.TEST_CODE
  : 'GIFT-TEST2026').trim().toUpperCase();

/** 兼容旧格式:把 { used: boolean } 迁移为 { uses: number } */
function normalizeCode(entry) {
  if (typeof entry.uses !== 'number') {
    entry.uses = entry.used ? 1 : 0;
    delete entry.used;
  }
  return entry;
}

/** 校验访问码(最多 2 次),成功返回会话 token 与剩余次数 */
app.post('/api/verify', (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();

  // 永久测试码:不消耗次数、始终有效
  if (TEST_CODE && code === TEST_CODE) {
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { code, createdAt: Date.now(), test: true });
    return res.json({ token, remaining: -1, unlimited: true });
  }

  const entry = codes[code];
  if (!entry) return res.status(400).json({ error: '验证码不存在' });
  normalizeCode(entry);

  if (entry.uses >= MAX_USES) {
    return res.status(400).json({ error: '访问码已被使用两次(A、B 各一次)', remaining: 0 });
  }

  entry.uses += 1;
  entry.usedAt = new Date().toISOString();
  saveCodes();

  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { code, createdAt: Date.now() });
  res.json({ token, remaining: MAX_USES - entry.uses });
});

/** 检查会话是否仍然有效(刷新页面时用) */
app.post('/api/session', (req, res) => {
  const token = req.body.token;
  res.json({ ok: !!(token && sessions.has(token)) });
});

function isAdmin(req) {
  return req.body.password === ADMIN_PASSWORD;
}

/** 管理员:批量生成验证码 */
app.post('/api/admin/generate', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: '管理员密码错误' });
  const count = Math.max(1, Math.min(200, parseInt(req.body.count, 10) || 1));
  const created = [];
  for (let i = 0; i < count; i++) {
    let code;
    do {
      code = 'GIFT-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    } while (codes[code]);
    codes[code] = { uses: 0, createdAt: new Date().toISOString() };
    created.push(code);
  }
  saveCodes();
  res.json({ codes: created });
});

/** 管理员:查询所有验证码 */
app.post('/api/admin/list', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: '管理员密码错误' });
  Object.values(codes).forEach(normalizeCode);
  saveCodes();
  res.json({ codes, maxUses: MAX_USES, testCode: TEST_CODE || null });
});

/** 管理员:统计概览 */
app.post('/api/admin/stats', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: '管理员密码错误' });
  const all = Object.values(codes).map(normalizeCode);
  res.json({
    total: all.length,
    fresh: all.filter((c) => c.uses === 0).length,
    partial: all.filter((c) => c.uses === 1).length,
    used: all.filter((c) => c.uses >= MAX_USES).length,
    available: all.filter((c) => c.uses < MAX_USES).length,
    rooms: rooms.size,
    online: socketTokens.size,
    maxUses: MAX_USES,
    testCode: TEST_CODE || null
  });
});

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------
function genRoomId() {
  let id;
  do {
    id = crypto.randomBytes(3).toString('hex').toUpperCase();
  } while (rooms.has(id));
  return id;
}

function getToken(socket) {
  return socketTokens.get(socket.id);
}

function getRole(room, token) {
  if (room.hostToken === token) return 'A';
  if (room.guestToken === token) return 'B';
  return null;
}

/** 根据 token 找到该玩家当前在线的 socket */
function getPlayerSocket(room, role) {
  const token = role === 'A' ? room.hostToken : room.guestToken;
  if (!token) return null;
  for (const [sid, t] of socketTokens) {
    if (t === token) return io.sockets.sockets.get(sid) || null;
  }
  return null;
}

function getRoomForSocket(socket) {
  const token = getToken(socket);
  if (!token) return null;
  const roomId = tokenRoom.get(token);
  return roomId ? rooms.get(roomId) || null : null;
}

/** 构造给特定角色的状态快照(客户端看不到礼物与格子的映射) */
function getClientState(room, role) {
  const remainingGifts = room.gifts.filter((_, i) => !room.revealed[i]);

  let result = null;
  if (room.state === 'ended') {
    result = {
      type: room.resultType,
      offer: room.finalOffer,
      handGift: room.gifts[room.handIndex] || null,
      otherGift: room.gifts[room.lastCellIndex] || null,
      swapped: room.swapped,
      finalGift: room.swapped
        ? room.gifts[room.lastCellIndex] || null
        : room.gifts[room.handIndex] || null
    };
  }

  return {
    state: room.state,
    roomId: room.id,
    role,
    round: room.round,
    grid: room.gifts.map((gift, i) => ({
      index: i,
      revealed: room.revealed[i],
      gift: room.revealed[i] ? gift : null,
      isHand: i === room.handIndex,
      picked: i === room.currentPick
    })),
    handIndex: room.handIndex,
    currentPick: room.currentPick,
    remainingGifts: remainingGifts.map((g) => ({
      icon: g.icon, label: g.label, amount: g.amount
    })),
    currentOffer: room.currentOffer,
    log: room.log.slice(-24),
    swapOffered: room.swapOffered,
    online: {
      A: !!getPlayerSocket(room, 'A'),
      B: !!getPlayerSocket(room, 'B')
    },
    result
  };
}

function broadcastState(room) {
  for (const role of ['A', 'B']) {
    const sock = getPlayerSocket(room, role);
    if (sock) sock.emit('state', getClientState(room, role));
  }
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pushLog(room, text) {
  room.log.push({ text, time: Date.now() });
  if (room.log.length > 100) room.log.shift();
}

// ---------------------------------------------------------------------------
// Socket.IO 游戏逻辑
// ---------------------------------------------------------------------------
io.on('connection', (socket) => {
  socketTokens.set(socket.id, null);

  /** 会话认证(前端连接后第一件事) */
  socket.on('auth', ({ token } = {}) => {
    if (!token || !sessions.has(token)) {
      socket.emit('auth-error', '会话已失效,请重新输入验证码');
      return;
    }
    socketTokens.set(socket.id, token);
    socket.emit('auth-ok');

    // 重连:通知对方自己已上线
    const roomId = tokenRoom.get(token);
    if (roomId) {
      const room = rooms.get(roomId);
      if (room) {
        const role = getRole(room, token);
        const otherRole = role === 'A' ? 'B' : 'A';
        const otherSock = getPlayerSocket(room, otherRole);
        if (otherSock) otherSock.emit('opponent-status', { online: true });
        broadcastState(room);
      }
    }
  });

  /** A 创建房间:提交 9 个礼物,服务端打乱 */
  socket.on('create-room', ({ gifts } = {}) => {
    const token = getToken(socket);
    if (!token) return socket.emit('error-msg', '请先完成验证码校验');

    if (!Array.isArray(gifts) || gifts.length !== 9) {
      return socket.emit('error-msg', '需要恰好 9 个礼物');
    }
    const cleanGifts = gifts.map((g) => ({
      id: crypto.randomBytes(4).toString('hex'),
      icon: String(g.icon || 'gift').slice(0, 32),
      label: String(g.label || '神秘礼物').slice(0, 60),
      amount: g.amount === undefined || g.amount === null ? null : String(g.amount).slice(0, 40)
    }));

    // 清理该玩家已结束的旧房间
    const oldRoomId = tokenRoom.get(token);
    if (oldRoomId) {
      const oldRoom = rooms.get(oldRoomId);
      if (oldRoom && oldRoom.state === 'ended') rooms.delete(oldRoomId);
    }

    const roomId = genRoomId();
    const room = {
      id: roomId,
      state: 'waiting',
      hostToken: token,
      guestToken: null,
      gifts: shuffle(cleanGifts),
      revealed: Array(9).fill(false),
      handIndex: -1,
      currentPick: -1,
      currentOffer: null,
      round: 0,
      swapOffered: false,
      swapped: null,
      finalOffer: null,
      resultType: null,
      lastCellIndex: -1,
      log: []
    };
    pushLog(room, '房间已创建,等待玩家 B 加入…');
    rooms.set(roomId, room);
    tokenRoom.set(token, roomId);
    socket.join(roomId);

    socket.emit('room-created', { roomId });
    broadcastState(room);
  });

  /** B 加入房间 */
  socket.on('join-room', ({ roomId } = {}) => {
    const token = getToken(socket);
    if (!token) return socket.emit('error-msg', '请先完成验证码校验');

    const room = rooms.get(String(roomId || '').trim().toUpperCase());
    if (!room) return socket.emit('error-msg', '房间不存在,请检查房间号');
    if (room.state !== 'waiting') return socket.emit('error-msg', '游戏已经开始,无法加入');
    if (room.guestToken && room.guestToken !== token) return socket.emit('error-msg', '房间已满');

    room.guestToken = token;
    tokenRoom.set(token, room.id);
    room.state = 'hand-selection';
    socket.join(room.id);
    pushLog(room, '玩家 B 已加入,请选择你的初始手牌');

    socket.emit('room-joined', { roomId: room.id });
    broadcastState(room);
  });

  /** B 选择初始手牌 */
  socket.on('select-hand', ({ index } = {}) => {
    const room = getRoomForSocket(socket);
    if (!room) return socket.emit('error-msg', '你不在游戏中');
    if (getRole(room, getToken(socket)) !== 'B') return socket.emit('error-msg', '只有玩家 B 可以选择手牌');
    if (room.state !== 'hand-selection') return;
    if (!Number.isInteger(index) || index < 0 || index > 8) return;

    room.handIndex = index;
    room.state = 'playing';
    pushLog(room, 'B 已选定初始手牌,第一轮开始!');
    broadcastState(room);
  });

  /** B 选择一个格子(等待 A 出价) */
  socket.on('pick-card', ({ index } = {}) => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    if (getRole(room, getToken(socket)) !== 'B') return;
    if (room.state !== 'playing') return;
    if (!Number.isInteger(index) || index < 0 || index > 8) return;
    if (index === room.handIndex || room.revealed[index]) return;

    room.currentPick = index;
    room.currentOffer = null;
    pushLog(room, `B 选择了第 ${index + 1} 格,等待 A 出价…`);
    broadcastState(room);
  });

  /** A 出价(任意文本) */
  socket.on('make-offer', ({ offer } = {}) => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    if (getRole(room, getToken(socket)) !== 'A') return;
    if (room.state !== 'playing' || room.currentPick < 0) return;

    const text = String(offer || '').trim().slice(0, 200);
    if (!text) return;
    room.currentOffer = text;
    pushLog(room, `A 出价:${text}`);
    broadcastState(room);

    const bSock = getPlayerSocket(room, 'B');
    if (bSock) bSock.emit('offer-received', { offer: text });
  });

  /** B 接受或拒绝出价 */
  socket.on('offer-response', ({ accept } = {}) => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    if (getRole(room, getToken(socket)) !== 'B') return;
    if (room.state !== 'playing' || room.currentPick < 0 || !room.currentOffer) return;

    if (accept) {
      room.state = 'ended';
      room.resultType = 'deal';
      room.finalOffer = room.currentOffer;
      room.lastCellIndex = room.currentPick;
      pushLog(room, `B 接受了出价!游戏结束 —— A 支付给 B:${room.currentOffer}`);
      io.to(room.id).emit('celebrate', { type: 'deal' });
    } else {
      const idx = room.currentPick;
      room.revealed[idx] = true;
      pushLog(room, `B 拒绝出价,第 ${idx + 1} 格翻开:${room.gifts[idx].label}`);
      room.currentPick = -1;
      room.currentOffer = null;
      room.round++;

      const remain = room.gifts.filter((_, i) => !room.revealed[i] && i !== room.handIndex);
      if (remain.length <= 1) {
        room.state = 'final';
        room.lastCellIndex = remain.length === 1
          ? room.gifts.indexOf(remain[0])
          : -1;
        pushLog(room, '只剩最后一张暗牌!A 可以询问 B 是否交换手牌');
        io.to(room.id).emit('phase-final');
      }
    }
    broadcastState(room);
  });

  /** A 询问 B 是否交换手牌 */
  socket.on('request-swap', () => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    if (getRole(room, getToken(socket)) !== 'A') return;
    if (room.state !== 'final') return;

    room.swapOffered = true;
    pushLog(room, 'A 询问 B:是否要交换手牌?');
    broadcastState(room);
    const bSock = getPlayerSocket(room, 'B');
    if (bSock) bSock.emit('swap-offered');
  });

  /** B 决定交换或保留 */
  socket.on('swap-response', ({ accept } = {}) => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    if (getRole(room, getToken(socket)) !== 'B') return;
    if (room.state !== 'final' || !room.swapOffered) return;

    room.swapped = !!accept;
    room.state = 'ended';
    room.resultType = 'final';
    pushLog(room, accept ? 'B 决定交换手牌!' : 'B 决定保留原手牌');
    io.to(room.id).emit('celebrate', { type: 'reveal' });
    broadcastState(room);
  });

  /** 玩家主动退出房间 */
  socket.on('leave-room', () => {
    const token = getToken(socket);
    if (!token) return;
    const room = getRoomForSocket(socket);
    tokenRoom.delete(token);
    if (!room) return;
    const role = getRole(room, token);
    if (role === 'A') room.hostToken = null;
    if (role === 'B') room.guestToken = null;
    const otherRole = role === 'A' ? 'B' : 'A';
    const otherSock = getPlayerSocket(room, otherRole);
    if (otherSock) otherSock.emit('opponent-status', { online: false });
    pushLog(room, `玩家 ${role} 已退出房间`);
    broadcastState(room);
  });

  /** 断线:通知对方,但保留房间以便重连 */
  socket.on('disconnect', () => {
    const token = socketTokens.get(socket.id);
    socketTokens.delete(socket.id);
    if (!token) return;
    for (const room of rooms.values()) {
      if (room.hostToken === token || room.guestToken === token) {
        const otherRole = room.hostToken === token ? 'B' : 'A';
        const otherSock = getPlayerSocket(room, otherRole);
        if (otherSock) otherSock.emit('opponent-status', { online: false });
        broadcastState(room);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`神秘礼物交易所已启动: http://localhost:${PORT}`);
  console.log(`管理员密码: ${ADMIN_PASSWORD === 'admin123' ? '(默认 admin123,请尽快通过环境变量修改)' : '(已自定义)'}`);
});
