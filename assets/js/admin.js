/* ============================================================
   VEYDRIS GLOBAL VENTURES — Administrator portal logic
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var COUNTRIES = ['United Kingdom', 'United States', 'Kenya', 'Nigeria', 'Ghana', 'South Africa',
    'Uganda', 'Tanzania', 'India', 'United Arab Emirates', 'Canada', 'Australia', 'Germany', 'Other'];
  var TAB_TITLES = { dashboard: 'Dashboard', clients: 'Clients', transactions: 'Transactions', announcements: 'Announcements', settings: 'Settings' };

  var state = { detailId: null, pwClientId: null };

  document.addEventListener('DOMContentLoaded', init);

  /* ================= Init / views ================= */
  function init() {
    fillCountrySelect();
    bindStatic();
    var s = VG.getSession();
    if (s && s.role === 'admin') enterApp(); else showAuth();
  }

  function showAuth() {
    $('#view-auth').style.display = '';
    $('#view-app').style.display = 'none';
    $('#admin-password').value = '';
    $('#admin-login-error').textContent = '';
  }

  function enterApp() {
    $('#view-auth').style.display = 'none';
    $('#view-app').style.display = '';
    var db = VG.getDB();
    $('#admin-email-label').textContent = db.admin.email;
    $('#set-email').value = db.admin.email;
    switchTab('dashboard');
    renderAll();
  }

  function switchTab(name) {
    state.tab = name;
    $$('.nav-item').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === name); });
    ['dashboard', 'clients', 'transactions', 'announcements', 'settings'].forEach(function (t) {
      $('#tab-' + t).style.display = (t === name) ? '' : 'none';
    });
    $('#topbar-title').textContent = TAB_TITLES[name] || 'Dashboard';
    if (name === 'dashboard') renderChart(); // canvas needs a visible container
  }

  function renderAll() {
    renderStats();
    renderChart();
    renderRecent();
    renderClients();
    renderTxTable();
    renderAnnList();
    fillClientSelects();
  }

  /* ================= Toasts & modals ================= */
  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast ' + (type || 'ok');
    el.innerHTML = (type === 'err' ? '⚠️ ' : type === 'info' ? 'ℹ️ ' : '✅ ') + VG.esc(msg);
    $('#toasts').appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; }, 3200);
    setTimeout(function () { el.remove(); }, 3700);
  }

  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  /* ================= Static bindings ================= */
  function bindStatic() {
    // Login
    $('#admin-login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.adminLogin($('#admin-email').value, $('#admin-password').value);
      if (r.ok) { toast('Signed in. Welcome, administrator.'); enterApp(); }
      else $('#admin-login-error').textContent = r.error;
    });

    // Logout
    $('#btn-logout').addEventListener('click', function () { VG.logout(); showAuth(); });

    // Sidebar nav
    $$('.nav-item').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });

    // Quick actions
    $('#qa-add-client').addEventListener('click', function () { openAddClient(); });
    $('#btn-add-client').addEventListener('click', function () { openAddClient(); });
    $('#qa-new-credit').addEventListener('click', function () { openCredit(null); });
    $('#btn-new-credit').addEventListener('click', function () { openCredit(null); });
    $('#qa-new-ann').addEventListener('click', function () { switchTab('announcements'); $('#ann-title').focus(); });

    // Modal close buttons + overlay click + Escape
    document.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-close]');
      if (closer) closeModal(closer.getAttribute('data-close'));
      if (e.target.classList && e.target.classList.contains('modal-overlay')) e.target.classList.remove('open');
      // Delegated row/detail actions
      var act = e.target.closest('[data-action]');
      if (act) handleAction(act.getAttribute('data-action'), act.getAttribute('data-id'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') $$('.modal-overlay.open').forEach(function (m) { m.classList.remove('open'); });
    });

    // Add client form
    $('#client-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.addClient({
        name: $('#c-name').value, email: $('#c-email').value, phone: $('#c-phone').value,
        country: $('#c-country').value, password: $('#c-password').value,
        openingCredit: $('#c-opening-credit').value, creditNote: $('#c-credit-note').value,
        note: $('#c-note').value
      });
      if (!r.ok) { $('#client-form-error').textContent = r.error; return; }
      $('#client-form-error').textContent = '';
      $('#client-form').reset();
      closeModal('modal-client');
      toast('Client "' + r.client.name + '" created — account ' + VG.fmtAccount(r.client.account));
      renderAll();
      openInvite(r.client.id); // show the invite link straight away
    });

    // Credit form
    $('#credit-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var cid = $('#credit-client').value;
      var r = VG.addTx({ clientId: cid, type: 'credit', amount: $('#credit-amount').value, note: $('#credit-note').value });
      if (!r.ok) { $('#credit-form-error').textContent = r.error; return; }
      $('#credit-form-error').textContent = '';
      $('#credit-form').reset();
      closeModal('modal-credit');
      toast('Credited ' + VG.fmtUSD(r.tx.amount) + ' to ' + r.client.name + ' · Ref ' + r.tx.ref);
      renderAll();
      if ($('#modal-detail').classList.contains('open') && state.detailId === cid) openDetail(cid);
    });

    // Invite copy
    $('#btn-copy-invite').addEventListener('click', function () {
      var input = $('#invite-link');
      input.select();
      input.setSelectionRange(0, 99999);
      var done = function () { toast('Invite link copied to clipboard.', 'info'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value).then(done, function () {
          try { document.execCommand('copy'); done(); } catch (e2) { toast('Copy failed — select the link manually.', 'err'); }
        });
      } else {
        try { document.execCommand('copy'); done(); } catch (e3) { toast('Copy failed — select the link manually.', 'err'); }
      }
    });

    // Admin-set client password
    $('#password-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.setClientPassword(state.pwClientId, $('#pw-new').value);
      if (!r.ok) { $('#password-form-error').textContent = r.error; return; }
      $('#password-form-error').textContent = '';
      $('#pw-new').value = '';
      closeModal('modal-password');
      toast('Password updated for ' + r.client.name + '. Their invite link is now deactivated.');
      renderAll();
      if ($('#modal-detail').classList.contains('open') && state.detailId === state.pwClientId) openDetail(state.pwClientId);
    });

    // Announcements
    $('#ann-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.postAnnouncement({ title: $('#ann-title').value, body: $('#ann-body').value });
      if (!r.ok) { toast(r.error, 'err'); return; }
      $('#ann-form').reset();
      toast('Announcement published to all client portals.');
      renderAnnList();
    });

    // Search + filters
    $('#client-search').addEventListener('input', renderClients);
    $('#tx-client-filter').addEventListener('change', renderTxTable);
    $('#tx-type-filter').addEventListener('change', renderTxTable);

    // Settings
    $('#settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.changeAdmin({ email: $('#set-email').value, password: $('#set-new-pw').value || undefined });
      if (!r.ok) { $('#settings-error').textContent = r.error; return; }
      $('#settings-error').textContent = '';
      $('#set-new-pw').value = '';
      $('#admin-email-label').textContent = VG.getDB().admin.email;
      toast('Administrator settings saved.');
    });

    $('#btn-reset-data').addEventListener('click', function () {
      if (window.confirm('Reset the demo to its original sample data?\n\nAll clients, transactions and announcements created in this browser will be deleted.')) {
        VG.resetDemo();
        location.reload();
      }
    });
  }

  /* ================= Delegated actions ================= */
  function handleAction(action, id) {
    switch (action) {
      case 'view': openDetail(id); break;
      case 'credit': openCredit(id); break;
      case 'invite': openInvite(id); break;
      case 'pw': openPasswordModal(id); break;
      case 'toggle-status': toggleStatus(id); break;
      case 'delete': deleteClientFlow(id); break;
      case 'ann-delete': deleteAnn(id); break;
    }
  }

  function toggleStatus(id) {
    var c = VG.getClient(id);
    if (!c) return;
    var next = c.status === 'active' ? 'suspended' : 'active';
    if (next === 'suspended' && !window.confirm('Suspend ' + c.name + '? They will not be able to log in or transact.')) return;
    VG.updateClient(id, { status: next });
    toast(c.name + ' is now ' + next + '.');
    renderAll();
    if ($('#modal-detail').classList.contains('open') && state.detailId === id) openDetail(id);
  }

  function deleteClientFlow(id) {
    var c = VG.getClient(id);
    if (!c) return;
    if (!window.confirm('Delete client "' + c.name + '"?\n\nThis permanently removes their account and all of their transactions from the demo.')) return;
    VG.deleteClient(id);
    closeModal('modal-detail');
    toast('Client deleted.', 'info');
    renderAll();
  }

  function deleteAnn(id) {
    if (!window.confirm('Delete this announcement?')) return;
    VG.deleteAnnouncement(id);
    renderAnnList();
    toast('Announcement deleted.', 'info');
  }

  /* ================= Renderers ================= */
  function clientMap() {
    var m = {};
    VG.listClients().forEach(function (c) { m[c.id] = c; });
    return m;
  }

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : (parts[0] || '?')[1] || '')).toUpperCase();
  }

  function statusBadge(status) {
    return status === 'active'
      ? '<span class="badge badge-green">Active</span>'
      : '<span class="badge badge-red">Suspended</span>';
  }

  function typeBadge(type) {
    if (type === 'withdrawal') return '<span class="badge badge-red">Withdrawal</span>';
    if (type === 'deposit') return '<span class="badge badge-gold">Deposit</span>';
    return '<span class="badge badge-green">Credit</span>';
  }

  function amountCell(t) {
    var sign = VG.isCredit(t.type) ? '+' : '−';
    var cls = VG.isCredit(t.type) ? 'tx-pos' : 'tx-neg';
    return '<td style="text-align:right" class="' + cls + '">' + sign + VG.fmtUSD(t.amount) + '</td>';
  }

  function renderStats() {
    var s = VG.stats();
    $('#stat-clients').textContent = s.clients;
    $('#stat-active-sub').textContent = s.active + ' active · ' + s.suspended + ' suspended';
    $('#stat-held').textContent = VG.fmtUSD(s.held);
    $('#stat-credited').textContent = VG.fmtUSD(s.credited);
    $('#stat-withdrawn').textContent = VG.fmtUSD(s.withdrawn);
    $('#stat-tx-count').textContent = s.txCount + ' transactions recorded';
  }

  function shortUSD(v) {
    if (v >= 1000000) return '$' + (v / 1000000).toFixed(1) + 'M';
    if (v >= 1000) return '$' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k';
    return '$' + v.toFixed(0);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  function renderChart() {
    var canvas = $('#chart-7d');
    if (!canvas || !canvas.parentElement || canvas.parentElement.clientWidth === 0) return;
    var data = VG.dailyCredits(7);
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.parentElement.clientWidth, h = 190;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    var padL = 6, padB = 24, padT = 26;
    var chartW = w - padL * 2, chartH = h - padB - padT;
    var max = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    var bw = chartW / data.length;

    ctx.strokeStyle = '#EEF1F6'; ctx.lineWidth = 1;
    for (var g = 0; g <= 3; g++) {
      var gy = padT + chartH * g / 3;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padL, gy); ctx.stroke();
    }

    data.forEach(function (d, i) {
      var bh = d.value > 0 ? Math.max((d.value / max) * chartH, 4) : 0;
      var x = padL + i * bw + bw * 0.22;
      var bwidth = bw * 0.56;
      var y = padT + chartH - bh;
      if (bh > 0) {
        var grad = ctx.createLinearGradient(0, y, 0, y + bh);
        grad.addColorStop(0, '#F0D97A'); grad.addColorStop(1, '#C79A25');
        ctx.fillStyle = grad;
        roundRectPath(ctx, x, y, bwidth, bh, 5);
        ctx.fill();
        ctx.fillStyle = '#9C7A1C'; ctx.font = '600 10.5px Segoe UI, Arial, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(shortUSD(d.value), x + bwidth / 2, y - 7);
      } else {
        ctx.fillStyle = '#E8ECF3';
        ctx.fillRect(x, padT + chartH - 3, bwidth, 3);
      }
      ctx.fillStyle = '#5B6B82'; ctx.font = '11px Segoe UI, Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(d.label, x + bwidth / 2, h - 7);
    });
  }

  function renderRecent() {
    var map = clientMap();
    var rows = VG.allTx().slice(0, 6).map(function (t) {
      var c = map[t.clientId];
      return '<tr>' +
        '<td>' + VG.fmtDate(t.date) + '</td>' +
        '<td style="font-family:monospace;font-size:12.5px">' + VG.esc(t.ref) + '</td>' +
        '<td>' + VG.esc(c ? c.name : 'Deleted client') + '</td>' +
        '<td>' + typeBadge(t.type) + '</td>' +
        '<td style="max-width:220px">' + VG.esc(t.note || '—') + '</td>' +
        amountCell(t) +
        '</tr>';
    }).join('');
    $('#recent-tx-body').innerHTML = rows || '<tr><td colspan="6" class="empty">No transactions yet.</td></tr>';
  }

  function renderClients() {
    var q = ($('#client-search').value || '').trim().toLowerCase();
    var clients = VG.listClients().slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    if (q) {
      clients = clients.filter(function (c) {
        return (c.name + ' ' + c.email + ' ' + c.account).toLowerCase().indexOf(q) !== -1;
      });
    }
    var rows = clients.map(function (c) {
      return '<tr>' +
        '<td><div class="cell-user"><span class="avatar">' + VG.esc(initials(c.name)) + '</span>' +
        '<div><strong>' + VG.esc(c.name) + '</strong><div class="sub">' + VG.esc(c.email) + '</div></div></div></td>' +
        '<td style="font-family:monospace;font-size:13px">' + VG.esc(VG.fmtAccount(c.account)) + '</td>' +
        '<td style="text-align:right;font-weight:700">' + VG.fmtUSD(c.balance) + '</td>' +
        '<td>' + statusBadge(c.status) + '</td>' +
        '<td>' + VG.fmtDate(c.createdAt) + '</td>' +
        '<td style="white-space:nowrap">' +
        '<button class="btn btn-outline btn-sm" data-action="view" data-id="' + c.id + '">View</button> ' +
        '<button class="btn btn-navy btn-sm" data-action="credit" data-id="' + c.id + '">Credit</button> ' +
        '<button class="btn btn-gold btn-sm" data-action="invite" data-id="' + c.id + '">Invite</button>' +
        '</td></tr>';
    }).join('');
    $('#client-table-body').innerHTML = rows || '<tr><td colspan="6" class="empty">No clients found. Click “Add Client” to onboard your first client.</td></tr>';
  }

  function renderTxTable() {
    var map = clientMap();
    var fc = $('#tx-client-filter').value || 'all';
    var ft = $('#tx-type-filter').value || 'all';
    var txs = VG.allTx().filter(function (t) {
      if (fc !== 'all' && t.clientId !== fc) return false;
      if (ft !== 'all' && t.type !== ft) return false;
      return true;
    });
    var rows = txs.map(function (t) {
      var c = map[t.clientId];
      return '<tr>' +
        '<td style="white-space:nowrap">' + VG.fmtDateTime(t.date) + '</td>' +
        '<td style="font-family:monospace;font-size:12.5px">' + VG.esc(t.ref) + '</td>' +
        '<td>' + VG.esc(c ? c.name : 'Deleted client') + '</td>' +
        '<td>' + typeBadge(t.type) + '</td>' +
        '<td style="max-width:220px">' + VG.esc(t.note || '—') + '</td>' +
        '<td><span class="badge badge-gray">' + VG.esc(t.status) + '</span></td>' +
        amountCell(t) +
        '</tr>';
    }).join('');
    $('#tx-table-body').innerHTML = rows || '<tr><td colspan="7" class="empty">No transactions match these filters.</td></tr>';
  }

  function renderAnnList() {
    var anns = VG.listAnnouncements();
    $('#ann-list').innerHTML = anns.map(function (a) {
      return '<div class="ann-card">' +
        '<h4>' + VG.esc(a.title) + '</h4>' +
        '<p>' + VG.esc(a.body) + '</p>' +
        '<span class="date">' + VG.fmtDate(a.date) + '</span>' +
        '<button class="btn btn-danger btn-sm" style="margin-top:8px" data-action="ann-delete" data-id="' + a.id + '">Delete</button>' +
        '</div>';
    }).join('') || '<div class="empty">No announcements posted yet.</div>';
  }

  function fillClientSelects() {
    var clients = VG.listClients().slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    // transaction filter
    var tf = $('#tx-client-filter');
    var curTf = tf.value;
    tf.innerHTML = '<option value="all">All clients</option>' + clients.map(function (c) {
      return '<option value="' + c.id + '">' + VG.esc(c.name) + '</option>';
    }).join('');
    tf.value = clients.some(function (c) { return c.id === curTf; }) ? curTf : 'all';
    // credit modal (active only)
    var cs = $('#credit-client');
    var curCs = cs.value;
    cs.innerHTML = clients.filter(function (c) { return c.status === 'active'; }).map(function (c) {
      return '<option value="' + c.id + '">' + VG.esc(c.name) + ' — ' + VG.esc(VG.fmtAccount(c.account)) + ' (' + VG.fmtUSD(c.balance) + ')</option>';
    }).join('') || '<option value="">No active clients</option>';
    if (clients.some(function (c) { return c.id === curCs && c.status === 'active'; })) cs.value = curCs;
  }

  function fillCountrySelect() {
    $('#c-country').innerHTML = COUNTRIES.map(function (c) {
      return '<option value="' + c + '"' + (c === 'United Kingdom' ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
  }

  /* ================= Add client / credit / invite ================= */
  function openAddClient() {
    $('#client-form').reset();
    $('#client-form-error').textContent = '';
    fillCountrySelect();
    openModal('modal-client');
    setTimeout(function () { $('#c-name').focus(); }, 60);
  }

  function openCredit(clientId) {
    fillClientSelects();
    var cs = $('#credit-client');
    if (!cs.options.length) { toast('Add an active client first.', 'err'); return; }
    if (clientId) cs.value = clientId;
    $('#credit-form').reset();
    if (clientId) cs.value = clientId;
    $('#credit-form-error').textContent = '';
    openModal('modal-credit');
    setTimeout(function () { $('#credit-amount').focus(); }, 60);
  }

  function openInvite(clientId) {
    var c = VG.getClient(clientId);
    if (!c) return;
    // Reuse a still-valid unused link; otherwise generate a fresh one
    var valid = !c.inviteUsed && c.inviteExpires && c.inviteExpires > Date.now();
    if (!valid) {
      var r = VG.regenerateInvite(clientId);
      if (!r.ok) { toast(r.error, 'err'); return; }
    }
    $('#invite-client-name').textContent = c.name;
    $('#invite-client-email').textContent = c.email;
    $('#invite-link').value = VG.inviteURL(c.inviteToken);
    openModal('modal-invite');
    renderClients();
  }

  function openPasswordModal(clientId) {
    var c = VG.getClient(clientId);
    if (!c) return;
    state.pwClientId = clientId;
    $('#pw-client-label').value = c.name + ' · ' + c.email;
    $('#pw-new').value = '';
    $('#password-form-error').textContent = '';
    openModal('modal-password');
    setTimeout(function () { $('#pw-new').focus(); }, 60);
  }

  /* ================= Client detail modal ================= */
  function inviteStatusHTML(c) {
    if (c.inviteUsed) return '<span class="badge badge-gray">Link used</span>';
    if (c.inviteExpires && c.inviteExpires < Date.now()) return '<span class="badge badge-red">Link expired</span>';
    return '<span class="badge badge-green">Link active</span> <span class="sub" style="font-size:11.5px;color:var(--muted)">expires ' + VG.fmtDate(new Date(c.inviteExpires).toISOString()) + '</span>';
  }

  function openDetail(id) {
    var c = VG.getClient(id);
    if (!c) return;
    state.detailId = id;
    $('#detail-title').textContent = c.name;
    var txs = VG.txFor(id).slice(0, 6);
    var txRows = txs.map(function (t) {
      return '<tr><td>' + VG.fmtDateTime(t.date) + '</td><td>' + VG.esc(VG.txLabel(t.type)) + '</td>' +
        '<td style="max-width:180px">' + VG.esc(t.note || '—') + '</td>' + amountCell(t) + '</tr>';
    }).join('') || '<tr><td colspan="4" class="empty">No transactions yet.</td></tr>';

    $('#detail-body').innerHTML =
      '<div class="cell-user" style="margin-bottom:18px">' +
      '<span class="avatar" style="width:44px;height:44px;font-size:16px">' + VG.esc(initials(c.name)) + '</span>' +
      '<div><strong style="font-size:16px">' + VG.esc(c.name) + '</strong>' +
      '<div class="sub">' + VG.esc(c.email) + '</div></div>' +
      '<span style="margin-left:auto">' + statusBadge(c.status) + '</span></div>' +

      '<div class="info-grid">' +
      '<div class="item"><div class="k">Account number (USD)</div><div class="v" style="font-family:monospace">' + VG.esc(VG.fmtAccount(c.account)) + '</div></div>' +
      '<div class="item"><div class="k">Balance</div><div class="v" style="color:var(--gold-dark)">' + VG.fmtUSD(c.balance) + '</div></div>' +
      '<div class="item"><div class="k">Phone</div><div class="v">' + (VG.esc(c.phone) || '—') + '</div></div>' +
      '<div class="item"><div class="k">Country</div><div class="v">' + VG.esc(c.country) + '</div></div>' +
      '<div class="item"><div class="k">Client since</div><div class="v">' + VG.fmtDate(c.createdAt) + '</div></div>' +
      '<div class="item"><div class="k">Invite link</div><div class="v">' + inviteStatusHTML(c) + '</div></div>' +
      (c.note ? '<div class="item" style="grid-column:1/-1"><div class="k">Internal note</div><div class="v">' + VG.esc(c.note) + '</div></div>' : '') +
      '</div>' +

      '<div class="action-row">' +
      '<button class="btn btn-navy btn-sm" data-action="credit" data-id="' + c.id + '">💵 Credit account</button>' +
      '<button class="btn btn-gold btn-sm" data-action="invite" data-id="' + c.id + '">🔗 Invite link</button>' +
      '<button class="btn btn-outline btn-sm" data-action="pw" data-id="' + c.id + '">🔑 Reset password</button>' +
      '<button class="btn btn-outline btn-sm" data-action="toggle-status" data-id="' + c.id + '">' + (c.status === 'active' ? '⏸ Suspend' : '▶ Reactivate') + '</button>' +
      '<button class="btn btn-danger btn-sm" data-action="delete" data-id="' + c.id + '">🗑 Delete client</button>' +
      '</div>' +

      '<div class="card-title" style="margin-top:8px">Recent transactions</div>' +
      '<div class="table-wrap"><table class="table" style="min-width:0">' +
      '<thead><tr><th>Date</th><th>Type</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>' +
      '<tbody>' + txRows + '</tbody></table></div>';

    openModal('modal-detail');
  }

  // Redraw chart when the window resizes (dashboard only)
  window.addEventListener('resize', function () {
    if ($('#view-app').style.display !== 'none' && state.tab === 'dashboard') renderChart();
  });
})();