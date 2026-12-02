/**
 * 神秘礼物交易所 - 前端主逻辑
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const S = {
    token: localStorage.getItem('gift_token'),
    role: null,
    socket: null,
    state: null,
    editorGifts: [],
    pickerTarget: -1,
    resultShown: false,
    lastRevealed: -1
  };

  const PRESET = [
    { icon: 'redpacket', label: '现金红包 ¥88', amount: '¥88' },
    { icon: 'coin', label: '金币 x500', amount: '500' },
    { icon: 'gem', label: '蓝宝石', amount: '稀有' },
    { icon: 'cake', label: '生日蛋糕', amount: '' },
    { icon: 'star', label: '幸运星', amount: '' },
    { icon: 'gift', label: '神秘礼盒', amount: '' },
    { icon: 'crown', label: '至尊皇冠', amount: '传说' },
    { icon: 'heart', label: '爱心抱枕', amount: '' },
    { icon: 'chest', label: '宝箱钥匙', amount: '' }
  ];

  // ------------------------------------------------------------------ utils
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    $('toast-layer').appendChild(el);
    setTimeout(function () { el.remove(); }, 2900);
  }

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('active', s.id === id);
    });
    // 礼物固定层只在门禁页可见,避免遮挡游戏界面
    const giftLayer = $('hero-gifts');
    if (giftLayer) giftLayer.style.display = id === 'screen-gate' ? '' : 'none';
    window.scrollTo(0, 0);
  }

  function setConn(ok, text) {
    ['conn-dot', 'game-conn-dot'].forEach(function (id) {
      const el = $(id);
      if (el) el.className = 'status-dot ' + (ok ? 'online' : 'offline');
    });
    if ($('conn-text')) $('conn-text').textContent = text || (ok ? '已连接' : '未连接');
  }

  function openModal(title, body, actions) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = body;
    const box = $('modal-actions');
    box.innerHTML = '';
    (actions || []).forEach(function (a) {
      const btn = document.createElement('button');
      btn.className = 'pixel-btn ' + (a.cls || '');
      btn.textContent = a.label;
      btn.onclick = a.onClick;
      box.appendChild(btn);
    });
    $('modal-layer').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-layer').classList.add('hidden');
  }

  function confirmAction(title, body, onConfirm) {
    openModal(title, body, [
      { label: '取消', onClick: closeModal },
      { label: '确定', cls: 'primary', onClick: function () { closeModal(); onConfirm(); } }
    ]);
  }

  function celebrate() {
    const colors = ['#ffca28', '#e05245', '#7cb342', '#5ba8d6', '#fff8e9', '#ab47bc'];
    for (let i = 0; i < 70; i++) {
      const el = document.createElement('div');
      el.className = 'confetti';
      el.style.left = Math.random() * 100 + 'vw';
      el.style.background = colors[i % colors.length];
      el.style.animationDuration = (1.8 + Math.random() * 2.2) + 's';
      el.style.animationDelay = (Math.random() * 0.6) + 's';
      $('fx-layer').appendChild(el);
      setTimeout(function () { el.remove(); }, 5200);
    }
  }

  function sparkleAt(x, y, count) {
    for (let i = 0; i < (count || 8); i++) {
      const el = document.createElement('div');
      el.className = 'sparkle';
      el.textContent = '✦';
      el.style.left = (x + (Math.random() - 0.5) * 80) + 'px';
      el.style.top = (y + (Math.random() - 0.5) * 50) + 'px';
      el.style.color = i % 2 ? '#ffca28' : '#fff8e9';
      $('fx-layer').appendChild(el);
      setTimeout(function () { el.remove(); }, 1300);
    }
  }

  function playShuffle() {
    document.querySelectorAll('#card-grid .card').forEach(function (c, i) {
      setTimeout(function () {
        c.classList.add('shuffling');
        setTimeout(function () { c.classList.remove('shuffling'); }, 480);
      }, i * 45);
    });
  }

  // ------------------------------------------------------------------ auth
  async function verifyCode() {
    const code = $('code-input').value.trim().toUpperCase();
    if (!code) return toast('请输入访问码', 'error');
    const btn = $('btn-verify');
    btn.disabled = true;
    btn.textContent = '验证中…';
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '验证失败');
      S.token = data.token;
      localStorage.setItem('gift_token', data.token);
      $('code-input').value = '';
      connectSocket();
      showScreen('screen-lobby');
      toast('验证成功,欢迎进入交易所', 'success');
    } catch (e) {
      toast(e.message, 'error');
      $('code-input').classList.add('shake');
      setTimeout(function () { $('code-input').classList.remove('shake'); }, 500);
    } finally {
      btn.disabled = false;
      btn.textContent = '进入交易所';
    }
  }

  async function restoreSession() {
    if (!S.token) return false;
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: S.token })
      });
      const data = await res.json();
      if (data.ok) {
        connectSocket();
        return true;
      }
    } catch (e) { /* ignore */ }
    localStorage.removeItem('gift_token');
    S.token = null;
    return false;
  }

  function logout() {
    localStorage.removeItem('gift_token');
    S.token = null;
    if (S.socket) { S.socket.disconnect(); S.socket = null; }
    showScreen('screen-gate');
  }

  // ------------------------------------------------------------------ socket
  function connectSocket() {
    if (S.socket && S.socket.connected) return;
    if (S.socket) S.socket.disconnect();

    const socket = io();
    S.socket = socket;

    socket.on('connect', function () {
      socket.emit('auth', { token: S.token });
      setConn(true, '已连接');
    });
    socket.on('disconnect', function () { setConn(false, '连接断开'); });
    socket.on('auth-ok', function () { setConn(true, '已连接'); });
    socket.on('auth-error', function (msg) { toast(msg, 'error'); logout(); });
    socket.on('error-msg', function (msg) { toast(msg, 'error'); });
    socket.on('state', handleState);

    socket.on('room-created', function (d) {
      S.state = null;
      showScreen('screen-game');
      $('room-badge').textContent = '房间 ' + d.roomId;
      setTimeout(playShuffle, 120);
      toast('房间创建成功!分享房间号邀请 B', 'success');
    });

    socket.on('room-joined', function (d) {
      showScreen('screen-game');
      $('room-badge').textContent = '房间 ' + d.roomId;
      toast('加入成功!请选择你的初始手牌', 'success');
    });

    socket.on('offer-received', function (d) {
      toast('📢 A 出价:' + d.offer, 'success');
      const box = $('action-area');
      if (box) { box.classList.add('shake'); setTimeout(function () { box.classList.remove('shake'); }, 500); }
    });

    socket.on('swap-offered', function () {
      toast('🔄 A 询问你是否交换手牌!', 'success');
    });

    socket.on('phase-final', function () {
      toast('✨ 只剩最后一张暗牌,进入最终环节!', 'success');
      celebrate();
    });

    socket.on('opponent-status', function (d) {
      toast(d.online ? '对手已重新连接' : '对手暂时离线…', d.online ? 'success' : 'error');
    });

    socket.on('celebrate', function () { celebrate(); });
  }

  // ------------------------------------------------------------------ editor
  function loadPreset() {
    S.editorGifts = PRESET.map(function (g) { return Object.assign({}, g); });
    renderEditor();
  }

  function renderEditor() {
    $('gift-editor').innerHTML = S.editorGifts.map(function (g, i) {
      return (
        '<div class="gift-slot">' +
          '<div class="slot-head"><span class="slot-num">' + (i + 1) + '</span>' +
            '<span style="font-size:12px;font-weight:700">礼物 ' + (i + 1) + '</span></div>' +
          '<div class="slot-icon" data-slot="' + i + '" title="点击更换图标">' + getIconSvg(g.icon) + '</div>' +
          '<input class="slot-input" data-field="label" data-slot="' + i + '" value="' + escapeHtml(g.label) + '" placeholder="礼物名称" maxlength="30" />' +
          '<div class="slot-amount-row"><span>数值</span>' +
            '<input class="slot-input" style="margin:0" data-field="amount" data-slot="' + i + '" value="' + escapeHtml(g.amount) + '" placeholder="选填" maxlength="20" />' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openIconPicker(slotIndex) {
    S.pickerTarget = slotIndex;
    const html = Object.keys(PIXEL_ICONS).map(function (key) {
      const selected = S.editorGifts[slotIndex].icon === key ? ' selected' : '';
      return '<button class="icon-option' + selected + '" data-icon="' + key + '">' +
        PIXEL_ICONS[key].svg + '<span>' + PIXEL_ICONS[key].name + '</span></button>';
    }).join('');
    openModal('选择礼物图标', '<div class="icon-picker">' + html + '</div>', [
      { label: '完成', cls: 'primary', onClick: closeModal }
    ]);
  }

  function createRoom() {
    const gifts = S.editorGifts.map(function (g) {
      return {
        icon: g.icon,
        label: String(g.label || '').trim() || '神秘礼物',
        amount: String(g.amount || '').trim()
      };
    });
    if (!S.socket) return toast('尚未连接服务器', 'error');
    playShuffle();
    S.socket.emit('create-room', { gifts: gifts });
  }

  // ------------------------------------------------------------------ state render
  function handleState(state) {
    S.state = state;
    S.role = state.role;
    if (state.state !== 'ended') S.resultShown = false;

    // 检测新翻开的牌
    state.grid.forEach(function (c) {
      if (c.revealed && c.index !== S.lastRevealed) {
        S.lastRevealed = c.index;
        const cardEl = document.querySelector('#card-grid .card[data-index="' + c.index + '"]');
        if (cardEl) {
          cardEl.classList.add('just-flipped');
          setTimeout(function () { cardEl.classList.remove('just-flipped'); }, 650);
          const rect = cardEl.getBoundingClientRect();
          sparkleAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 6);
        }
      }
    });

    $('player-tag').textContent = state.role === 'A' ? '玩家 A · 庄家' : '玩家 B · 挑战者';
    $('round-tag').textContent = '第 ' + state.round + ' 轮';
    $('gift-count').textContent = state.remainingGifts.length;
    $('room-badge').textContent = '房间 ' + state.roomId;

    renderGrid(state);
    renderHand(state);
    renderGiftList(state);
    renderLog(state);
    renderActions(state);

    const otherOnline = state.role === 'A' ? state.online.B : state.online.A;
    setConn(state.online.A && state.online.B, otherOnline ? '双方在线' : '等待对手上线');

    if (state.state === 'ended' && !S.resultShown) {
      S.resultShown = true;
      setTimeout(function () { showResult(state); }, 500);
    }
  }

  function renderGrid(state) {
    const grid = $('card-grid');
    const selectingHand = state.state === 'hand-selection' && state.role === 'B';
    const picking = state.state === 'playing' && state.role === 'B' && state.currentPick < 0;

    grid.innerHTML = state.grid.map(function (cell) {
      const pickable = (selectingHand && !cell.revealed) || (picking && !cell.revealed && !cell.isHand);
      const classes = ['card'];
      if (cell.revealed) classes.push('flipped');
      if (pickable) classes.push('pickable');
      if (cell.picked) classes.push('picked');
      if (cell.isHand) classes.push('is-hand');
      if (cell.revealed && !cell.isHand) classes.push('discarded');

      const front = cell.revealed
        ? '<div class="card-gift-name">' + escapeHtml(cell.gift.label) + '</div>' + getIconSvg(cell.gift.icon)
        : CARD_BACK_SVG;
      const label = cell.isHand ? '手牌' : (cell.revealed ? '已翻开' : '未翻开');

      return '<button class="' + classes.join(' ') + '" data-index="' + cell.index + '" title="' + label + '">' +
        '<div class="card-inner">' +
          '<div class="card-face card-front"><span class="card-index">' + (cell.index + 1) + '</span>' + front + '</div>' +
          '<div class="card-face card-back"><span class="card-index">' + (cell.index + 1) + '</span>' + CARD_BACK_SVG + '</div>' +
        '</div>' +
      '</button>';
    }).join('');
  }

  function renderHand(state) {
    const hand = $('hand-card');
    const caption = $('hand-caption');
    if (state.handIndex < 0) {
      hand.innerHTML = CARD_BACK_SVG;
      hand.classList.remove('revealed');
      caption.textContent = state.role === 'B' ? '点击下方格子选择手牌' : '等待 B 选择手牌';
      return;
    }
    const revealed = state.state === 'ended' && state.result;
    if (revealed) {
      const g = state.result.finalGift;
      hand.innerHTML = g ? getIconSvg(g.icon) : CARD_BACK_SVG;
      hand.classList.add('revealed');
      caption.textContent = state.result.swapped ? '交换后:' + (g ? g.label : '') : '原手牌:' + (g ? g.label : '');
    } else {
      hand.innerHTML = CARD_BACK_SVG;
      hand.classList.remove('revealed');
      caption.textContent = '暗牌 · 第 ' + (state.handIndex + 1) + ' 格';
    }
  }

  function renderGiftList(state) {
    $('gift-list').innerHTML = state.remainingGifts.map(function (g) {
      return '<div class="gift-item">' +
        '<div class="gift-icon">' + getIconSvg(g.icon) + '</div>' +
        '<div class="gift-name">' + escapeHtml(g.label) + '</div>' +
        (g.amount ? '<div class="gift-amount">' + escapeHtml(g.amount) + '</div>' : '') +
      '</div>';
    }).join('');
  }

  function renderLog(state) {
    $('game-log').innerHTML = state.log.map(function (l) {
      const t = new Date(l.time);
      const time = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
      return '<div class="log-line"><span class="log-time">' + time + '</span>' + escapeHtml(l.text) + '</div>';
    }).join('');
    const box = $('game-log');
    box.scrollTop = box.scrollHeight;
  }

  function renderActions(state) {
    const area = $('action-area');
    const role = state.role;
    const st = state.state;

    if (st === 'waiting') {
      area.innerHTML = '<p class="action-hint">房间已创建。<strong>复制房间号</strong>发给朋友,等待玩家 B 加入…</p>';
      return;
    }
    if (st === 'hand-selection') {
      area.innerHTML = role === 'B'
        ? '<p class="action-hint">点击下方<strong>任意格子</strong>,选一张作为你的初始手牌。选中后不可更改。</p>'
        : '<p class="action-hint">等待玩家 B 选择初始手牌…</p>';
      return;
    }
    if (st === 'playing') {
      if (state.currentPick < 0) {
        area.innerHTML = role === 'B'
          ? '<p class="action-hint">选择一张<strong>未翻开的格子</strong>,A 将为此出价。</p>'
          : '<p class="action-hint">等待 B 选牌…</p>';
      } else if (!state.currentOffer) {
        area.innerHTML = role === 'A'
          ? '<p class="action-hint">B 选择了第 <strong>' + (state.currentPick + 1) + '</strong> 格。给出你的报价:</p>' +
            '<div class="offer-input-row"><input id="offer-input" class="pixel-input" placeholder="输入金额或物品…" maxlength="80" />' +
            '<button id="btn-offer" class="pixel-btn primary">出价</button></div>'
          : '<p class="action-hint">B 已选定第 ' + (state.currentPick + 1) + ' 格,等待 A 出价…</p>';
      } else {
        area.innerHTML = role === 'B'
          ? '<div class="offer-box"><div class="offer-label">A 的出价</div><div class="offer-value">' + escapeHtml(state.currentOffer) + '</div></div>' +
            '<div class="action-row"><button id="btn-accept" class="pixel-btn primary">✅ 接受成交</button>' +
            '<button id="btn-reject" class="pixel-btn danger">❌ 拒绝并翻牌</button></div>'
          : '<p class="action-hint">你出价 <strong>' + escapeHtml(state.currentOffer) + '</strong>,等待 B 决定…</p>';
      }
      return;
    }
    if (st === 'final') {
      if (!state.swapOffered) {
        area.innerHTML = role === 'A'
          ? '<p class="action-hint">只剩最后一张暗牌。你想问问 B 是否<strong>交换手牌</strong>吗?</p>' +
            '<button id="btn-request-swap" class="pixel-btn primary">🔄 询问 B 是否交换</button>'
          : '<p class="action-hint">只剩最后一张暗牌,等待 A 询问…</p>';
      } else {
        area.innerHTML = role === 'B'
          ? '<p class="action-hint">A 询问:是否用你的手牌<strong>交换</strong>最后一张暗牌?</p>' +
            '<div class="action-row"><button id="btn-swap-yes" class="pixel-btn primary">🔄 交换</button>' +
            '<button id="btn-swap-no" class="pixel-btn blue">✋ 保留原手牌</button></div>'
          : '<p class="action-hint">已询问 B,等待其决定…</p>';
      }
      return;
    }
    if (st === 'ended') {
      area.innerHTML = '<p class="action-hint">本局已结束。查看结果弹窗。</p>';
    }
  }

  function showResult(state) {
    const r = state.result;
    if (!r) return;
    let body = '';
    if (r.type === 'deal') {
      body =
        '<div class="result-summary"><div>B 接受了 A 的出价,交易达成!</div>' +
        '<div class="result-offer">' + escapeHtml(r.offer) + '</div></div>' +
        '<div class="result-cards">' +
          '<div class="result-card"><div class="result-card-frame">' + (r.handGift ? getIconSvg(r.handGift.icon) : CARD_BACK_SVG) + '</div>' +
            '<div class="result-card-label highlight">B 的手牌:' + escapeHtml(r.handGift ? r.handGift.label : '?') + '</div></div>' +
          '<div class="result-card"><div class="result-card-frame">' + (r.otherGift ? getIconSvg(r.otherGift.icon) : CARD_BACK_SVG) + '</div>' +
            '<div class="result-card-label">被买走的格子:' + escapeHtml(r.otherGift ? r.otherGift.label : '?') + '</div></div>' +
        '</div>';
    } else {
      body =
        '<div class="result-summary"><div>' + (r.swapped ? 'B 选择交换手牌!' : 'B 选择保留原手牌!') + '</div>' +
        '<div style="font-size:19px;color:var(--red-dark);margin-top:6px">B 最终获得:' + escapeHtml(r.finalGift ? r.finalGift.label : '?') + '</div></div>' +
        '<div class="result-cards">' +
          '<div class="result-card"><div class="result-card-frame">' + getIconSvg(r.handGift.icon) + '</div>' +
            '<div class="result-card-label">原手牌:' + escapeHtml(r.handGift.label) + '</div></div>' +
          '<div class="result-card"><div class="result-card-frame">' + (r.otherGift ? getIconSvg(r.otherGift.icon) : CARD_BACK_SVG) + '</div>' +
            '<div class="result-card-label">最后一张暗牌:' + escapeHtml(r.otherGift ? r.otherGift.label : '?') + '</div></div>' +
        '</div>';
    }
    openModal('🎉 游戏结束', body, [
      { label: '查看棋盘', onClick: closeModal },
      { label: '再玩一局', cls: 'primary', onClick: function () { closeModal(); location.reload(); } }
    ]);
    if (r.type === 'final') celebrate();
  }

  // ------------------------------------------------------------------ events
  $('btn-verify').addEventListener('click', verifyCode);
  $('code-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') verifyCode(); });
  $('code-input').value = '';

  $('btn-logout').addEventListener('click', function () {
    confirmAction('退出登录', '<p>确定要退出吗?当前访问码已不可再次使用。</p>', logout);
  });

  $('role-card-a').addEventListener('click', function () {
    S.editorGifts = PRESET.map(function (g) { return Object.assign({}, g); });
    renderEditor();
    showScreen('screen-setup');
  });

  $('role-card-b').addEventListener('click', function () {
    $('join-box').classList.remove('hidden');
    $('room-input').focus();
  });
  $('btn-join-cancel').addEventListener('click', function () { $('join-box').classList.add('hidden'); });

  function doJoin() {
    const roomId = $('room-input').value.trim().toUpperCase();
    if (!roomId) return toast('请输入房间号', 'error');
    if (!S.socket) return toast('尚未连接服务器', 'error');
    S.socket.emit('join-room', { roomId: roomId });
  }
  $('btn-join').addEventListener('click', doJoin);
  $('room-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') doJoin(); });

  $('btn-setup-back').addEventListener('click', function () { showScreen('screen-lobby'); });
  $('btn-preset').addEventListener('click', loadPreset);
  $('btn-create').addEventListener('click', createRoom);

  $('gift-editor').addEventListener('click', function (e) {
    const icon = e.target.closest('.slot-icon');
    if (icon) openIconPicker(parseInt(icon.dataset.slot, 10));
  });
  $('gift-editor').addEventListener('change', function (e) {
    const el = e.target;
    const slot = parseInt(el.dataset.slot, 10);
    if (Number.isNaN(slot) || !el.dataset.field) return;
    S.editorGifts[slot][el.dataset.field] = el.value;
  });

  $('modal-body').addEventListener('click', function (e) {
    const opt = e.target.closest('.icon-option');
    if (!opt || S.pickerTarget < 0) return;
    S.editorGifts[S.pickerTarget].icon = opt.dataset.icon;
    renderEditor();
    document.querySelectorAll('.icon-option').forEach(function (o) {
      o.classList.toggle('selected', o === opt);
    });
  });

  // 卡片点击
  $('card-grid').addEventListener('click', function (e) {
    const card = e.target.closest('.card');
    if (!card || !card.classList.contains('pickable') || !S.state) return;
    const index = parseInt(card.dataset.index, 10);
    const isHandSelection = S.state.state === 'hand-selection';
    const title = isHandSelection ? '选择初始手牌' : '选择格子';
    const body = isHandSelection
      ? '<p>确定选择第 <strong>' + (index + 1) + '</strong> 格作为你的手牌吗?<br/>选定后不可更改。</p>'
      : '<p>确定选择第 <strong>' + (index + 1) + '</strong> 格吗?<br/>A 将为此出价,你可以选择接受或拒绝。</p>';
    confirmAction(title, body, function () {
      if (!S.socket) return;
      if (isHandSelection) S.socket.emit('select-hand', { index: index });
      else S.socket.emit('pick-card', { index: index });
    });
  });

  // 操作区按钮(事件委托)
  $('action-area').addEventListener('click', function (e) {
    const id = e.target.id;
    if (!id || !S.socket) return;
    if (id === 'btn-offer') {
      const input = $('offer-input');
      const offer = input ? input.value.trim() : '';
      if (!offer) return toast('请输入出价内容', 'error');
      S.socket.emit('make-offer', { offer: offer });
    } else if (id === 'btn-accept') {
      confirmAction('接受出价', '<p>确定接受 A 的出价吗?<br/>游戏将立即结束,以该出价作为最终结果。</p>', function () {
        S.socket.emit('offer-response', { accept: true });
      });
    } else if (id === 'btn-reject') {
      confirmAction('拒绝出价', '<p>拒绝后,这一格将被<strong>翻开并丢弃</strong>,<br/>对应的礼物会从清单中永久划掉。</p>', function () {
        const grid = $('card-grid');
        if (grid) grid.classList.add('shake');
        setTimeout(function () { if (grid) grid.classList.remove('shake'); }, 500);
        S.socket.emit('offer-response', { accept: false });
      });
    } else if (id === 'btn-request-swap') {
      S.socket.emit('request-swap', {});
    } else if (id === 'btn-swap-yes') {
      confirmAction('交换手牌', '<p>确定要<strong>交换</strong>吗?<br/>最终奖励以交换后的手牌为准。</p>', function () {
        S.socket.emit('swap-response', { accept: true });
      });
    } else if (id === 'btn-swap-no') {
      confirmAction('保留手牌', '<p>确定<strong>保留</strong>原手牌吗?<br/>最终奖励以原手牌为准。</p>', function () {
        S.socket.emit('swap-response', { accept: false });
      });
    }
  });
  $('action-area').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'offer-input') {
      const offer = e.target.value.trim();
      if (offer && S.socket) S.socket.emit('make-offer', { offer: offer });
    }
  });

  $('btn-copy-room').addEventListener('click', async function () {
    const roomId = S.state ? S.state.roomId : $('room-badge').textContent.replace('房间 ', '');
    try {
      await navigator.clipboard.writeText(roomId);
      toast('房间号已复制:' + roomId, 'success');
    } catch (e) {
      openModal('房间号', '<p style="text-align:center;font-size:26px;font-weight:800;letter-spacing:4px">' + escapeHtml(roomId) + '</p><p style="text-align:center;color:var(--muted)">请手动复制发送给朋友</p>', [
        { label: '关闭', cls: 'primary', onClick: closeModal }
      ]);
    }
  });

  $('btn-quit').addEventListener('click', function () {
    confirmAction('退出房间', '<p>确定退出当前房间吗?<br/>本局进度将保留,刷新页面可重新进入。</p>', function () {
      if (S.socket) S.socket.emit('leave-room', {});
      location.href = '/';
    });
  });

  document.querySelector('.modal-backdrop').addEventListener('click', closeModal);

  // ------------------------------------------------------------------ hero parallax
  function initHero() {
    const hero = $('hero');
    if (!hero) return;

    // 给漂浮卡牌注入像素卡背
    document.querySelectorAll('.float-card').forEach(function (card) {
      card.innerHTML = CARD_BACK_SVG;
    });

    const layers = Array.prototype.slice.call(hero.querySelectorAll('[data-speed]'));
    const content = hero.querySelector('.hero-content');
    const giftLayer = $('hero-gifts');
    let ticking = false;

    function update() {
      const y = window.scrollY || window.pageYOffset;
      const heroH = hero.offsetHeight || 1;
      // 只在 hero 可见范围内计算,避免离开页面后无谓位移
      if (y < heroH * 1.2) {
        layers.forEach(function (layer) {
          const speed = parseFloat(layer.getAttribute('data-speed')) || 0;
          layer.style.transform = 'translate3d(0,' + (y * speed) + 'px,0)';
        });
        if (content) {
          const fade = Math.max(0, 1 - y / (heroH * 0.62));
          content.style.opacity = fade;
        }
        // 礼物盒:缓慢后退 + 渐隐,让它在滚动全程都有较长的可见时间
        if (giftLayer) {
          const drift = -y * 0.45;
          const fade = Math.max(0, 1 - y / (heroH * 0.68));
          giftLayer.style.transform = 'translate3d(0,' + drift + 'px,0)';
          giftLayer.style.opacity = fade;
        }
      }
      ticking = false;
    }

    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();

    // 滚动提示:平滑滚到验证面板
    const cue = $('scroll-cue');
    if (cue) cue.addEventListener('click', function () {
      const panel = $('gate-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // ------------------------------------------------------------------ boot
  $('gate-icon').innerHTML = getIconSvg('gift');
  initHero();
  loadPreset();
  restoreSession().then(function (ok) {
    if (ok) showScreen('screen-lobby');
  });
})();
