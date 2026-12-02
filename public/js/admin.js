/**
 * 管理后台 - 一次性访问码管理
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  let password = '';

  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    $('toast-layer').appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  async function api(path, extra) {
    const body = Object.assign({ password: password }, extra || {});
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '请求失败');
    return data;
  }

  function login() {
    const pw = $('admin-pw').value;
    if (!pw) return toast('请输入管理员密码', 'error');
    password = pw;
    api('/api/admin/stats').then(function () {
      $('admin-login').classList.add('hidden');
      $('admin-main').classList.remove('hidden');
      refresh();
    }).catch(function (e) {
      password = '';
      toast(e.message, 'error');
      $('admin-pw').classList.add('shake');
      setTimeout(function () { $('admin-pw').classList.remove('shake'); }, 500);
    });
  }

  async function refresh() {
    try {
      const [stats, list] = await Promise.all([
        api('/api/admin/stats'),
        api('/api/admin/list')
      ]);
      const maxUses = stats.maxUses || 2;
      $('st-total').textContent = stats.total;
      $('st-fresh').textContent = stats.fresh;
      $('st-partial').textContent = stats.partial;
      $('st-used').textContent = stats.used;

      const entries = Object.entries(list.codes || {});
      entries.sort(function (a, b) {
        return String(b[1].createdAt || '').localeCompare(String(a[1].createdAt || ''));
      });
      // 永久测试码置顶显示
      const testRow = list.testCode
        ? '<div class="code-row test-row"><span class="c-code">' + list.testCode + '</span>' +
          '<span style="color:var(--muted);font-size:10px">内置测试码</span>' +
          '<span class="badge unlimited">永久有效</span></div>'
        : '';

      const listRows = entries.length
        ? entries.map(function (entry) {
            const code = entry[0];
            const info = entry[1];
            const uses = typeof info.uses === 'number' ? info.uses : (info.used ? 1 : 0);
            const remaining = maxUses - uses;
            let badgeCls, badgeText;
            if (remaining >= maxUses) { badgeCls = 'fresh'; badgeText = '未使用 0/' + maxUses; }
            else if (remaining > 0) { badgeCls = 'partial'; badgeText = '已用 ' + uses + '/' + maxUses + ' · 剩' + remaining; }
            else { badgeCls = 'used'; badgeText = '已用完 ' + uses + '/' + maxUses; }
            const date = info.usedAt
              ? '最近使用 ' + new Date(info.usedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
              : '创建于 ' + new Date(info.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
            return '<div class="code-row"><span class="c-code">' + code + '</span>' +
              '<span style="color:var(--muted);font-size:10px">' + date + '</span>' +
              '<span class="badge ' + badgeCls + '">' + badgeText + '</span></div>';
          }).join('')
        : '<div style="padding:20px;text-align:center;color:var(--muted)">暂无访问码,请先生成</div>';

      $('code-table').innerHTML = testRow + listRows;
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function generate() {
    const count = parseInt($('gen-count').value, 10) || 1;
    try {
      const data = await api('/api/admin/generate', { count: count });
      $('gen-codes').innerHTML = data.codes.map(function (code) {
        return '<div class="code-chip" data-code="' + code + '"><span>' + code + '</span><small>点击复制</small></div>';
      }).join('');
      $('gen-result').classList.remove('hidden');
      toast('成功生成 ' + data.codes.length + ' 个访问码', 'success');
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg || '已复制到剪贴板', 'success');
    } catch (e) {
      toast('复制失败,请手动选择文本', 'error');
    }
  }

  $('btn-admin-login').addEventListener('click', login);
  $('admin-pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('btn-generate').addEventListener('click', generate);
  $('btn-refresh').addEventListener('click', refresh);
  $('gen-codes').addEventListener('click', function (e) {
    const chip = e.target.closest('.code-chip');
    if (chip) copyText(chip.dataset.code, '已复制:' + chip.dataset.code);
  });

  $('btn-copy-all').addEventListener('click', async function () {
    try {
      const data = await api('/api/admin/list');
      const maxUses = data.maxUses || 2;
      const available = Object.keys(data.codes || {}).filter(function (code) {
        const info = data.codes[code];
        const uses = typeof info.uses === 'number' ? info.uses : (info.used ? 1 : 0);
        return uses < maxUses;
      });
      if (!available.length) return toast('没有剩余次数的访问码', 'error');
      copyText(available.join('\n'), '已复制 ' + available.length + ' 个可用访问码');
    } catch (e) { toast(e.message, 'error'); }
  });

  $('btn-logout-admin').addEventListener('click', function () {
    password = '';
    $('admin-main').classList.add('hidden');
    $('admin-login').classList.remove('hidden');
    $('admin-pw').value = '';
    $('gen-result').classList.add('hidden');
  });
})();
