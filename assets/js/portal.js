/* ============================================================
   VEYDRIS GLOBAL VENTURES — Client portal logic
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var state = { tab: 'overview', txType: 'deposit' };

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    bindStatic();
    var m = (location.hash || '').match(/#invite=([A-Za-z0-9]+)/);
    if (m) { handleInvite(m[1]); return; }
    var s = VG.getSession();
    if (s && s.role === 'client' && VG.getClient(s.id)) showApp();
    else { VG.logout(); showAuth(); }
  }

  function current() {
    var s = VG.getSession();
    return (s && s.role === 'client') ? VG.getClient(s.id) : null;
  }

  /* ================= Views ================= */
  function showAuth() {
    $('#view-auth').style.display = '';
    $('#view-invite').style.display = 'none';
    $('#view-app').style.display = 'none';
    $('#login-password').value = '';
    $('#login-error').textContent = '';
  }

  function showApp() {
    var me = current();
    if (!me) { showAuth(); return; }
    if (me.status === 'suspended') {
      VG.logout();
      showAuth();
      $('#login-error').textContent = 'This account is suspended. Please contact the bank for assistance.';
      return;
    }
    $('#view-auth').style.display = 'none';
    $('#view-invite').style.display = 'none';
    $('#view-app').style.display = '';
    $('#p-name-chip').textContent = me.name.split(' ')[0];
    $('#p-avatar').textContent = initials(me.name);
    switchTab('overview');
    renderAll();
  }

  function handleInvite(token) {
    var r = VG.validateInvite(token);
    $('#view-auth').style.display = 'none';
    $('#view-app').style.display = 'none';
    $('#view-invite').style.display = '';
    if (r.ok) {
      $('#invite-valid').style.display = '';
      $('#invite-invalid').style.display = 'none';
      var first = r.client.name.split(' ')[0];
      $('#invite-heading').textContent = 'Welcome, ' + first + '!';
      $('#invite-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var res = VG.acceptInvite(token, $('#invite-pw').value, $('#invite-pw2').value);
        if (!res.ok) { $('#invite-error').textContent = res.error; return; }
        $('#invite-error').textContent = '';
        clearHash();
        toast('Your portal is active. Welcome to VEYDRIS, ' + first + '!');
        showApp();
      });
    } else {
      $('#invite-valid').style.display = 'none';
      $('#invite-invalid').style.display = '';
      $('#invite-invalid-msg').textContent = r.error;
    }
  }

  function clearHash() {
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    else location.hash = '';
  }

  function switchTab(name) {
    state.tab = name;
    $$('#portal-nav-links a[data-tab]').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-tab') === name);
    });
    ['overview', 'transactions', 'profile'].forEach(function (t) {
      $('#tab-' + t).style.display = (t === name) ? '' : 'none';
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() {
    renderOverview();
    renderTx();
    renderProfile();
    renderAnnouncements();
  }

  /* ================= Renderers ================= */
  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : (parts[0] || '?')[1] || '')).toUpperCase();
  }

  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  function amountCell(t) {
    var sign = VG.isCredit(t.type) ? '+' : '−';
    var cls = VG.isCredit(t.type) ? 'tx-pos' : 'tx-neg';
    return '<td style="text-align:right" class="' + cls + '">' + sign + VG.fmtUSD(t.amount) + '</td>';
  }

  function renderOverview() {
    var me = current();
    if (!me) return;
    var txs = VG.txFor(me.id);
    var credits = txs.filter(function (t) { return VG.isCredit(t.type); }).reduce(function (s, t) { return s + t.amount; }, 0);
    var debits = txs.filter(function (t) { return !VG.isCredit(t.type); }).reduce(function (s, t) { return s + t.amount; }, 0);

    $('#greeting').textContent = greeting() + ', ' + me.name.split(' ')[0] + ' 👋';
    $('#p-balance').textContent = VG.fmtUSD(me.balance);
    $('#p-account').textContent = VG.fmtAccount(me.account);
    $('#p-status').innerHTML = me.status === 'active'
      ? '<span class="badge badge-green">Active</span>'
      : '<span class="badge badge-red">Suspended</span>';
    $('#p-credits').textContent = VG.fmtUSD(credits);
    $('#p-debits').textContent = VG.fmtUSD(debits);
    $('#p-txcount').textContent = txs.length;

    var rows = txs.slice(0, 5).map(function (t) {
      return '<tr><td style="white-space:nowrap">' + VG.fmtDate(t.date) + '</td>' +
        '<td>' + VG.esc(t.note || VG.txLabel(t.type)) + '</td>' + amountCell(t) + '</tr>';
    }).join('');
    $('#recent-body').innerHTML = rows || '<tr><td colspan="3" class="empty">No transactions yet — your bank will credit this account soon.</td></tr>';
  }

  function renderTx() {
    var me = current();
    if (!me) return;
    var txs = VG.txFor(me.id);
    var rows = txs.map(function (t) {
      return '<tr>' +
        '<td style="white-space:nowrap">' + VG.fmtDateTime(t.date) + '</td>' +
        '<td style="font-family:monospace;font-size:12.5px">' + VG.esc(t.ref) + '</td>' +
        '<td>' + (t.type === 'withdrawal' ? '<span class="badge badge-red">Withdrawal</span>' :
          t.type === 'deposit' ? '<span class="badge badge-gold">Deposit</span>' : '<span class="badge badge-green">Credit</span>') + '</td>' +
        '<td style="max-width:240px">' + VG.esc(t.note || '—') + '</td>' +
        '<td><span class="badge badge-gray">' + VG.esc(t.status) + '</span></td>' +
        amountCell(t) +
        '</tr>';
    }).join('');
    $('#all-tx-body').innerHTML = rows || '<tr><td colspan="6" class="empty">No transactions on this account yet.</td></tr>';
  }

  function renderProfile() {
    var me = current();
    if (!me) return;
    $('#prof-name').value = me.name;
    $('#prof-email').value = me.email;
    $('#prof-phone').value = me.phone || '';
    $('#prof-country').value = me.country || '';
    $('#prof-account').value = VG.fmtAccount(me.account) + ' · USD';
    $('#prof-joined').value = VG.fmtDate(me.createdAt);
  }

  function renderAnnouncements() {
    var anns = VG.listAnnouncements().slice(0, 4);
    $('#ann-list').innerHTML = anns.map(function (a) {
      return '<div class="ann-card"><h4>' + VG.esc(a.title) + '</h4><p>' + VG.esc(a.body) + '</p>' +
        '<span class="date">' + VG.fmtDate(a.date) + '</span></div>';
    }).join('') || '<div class="empty">No announcements from the bank right now.</div>';
  }

  /* ================= Toast & modal ================= */
  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast ' + (type || 'ok');
    el.innerHTML = (type === 'err' ? '⚠️ ' : '✅ ') + VG.esc(msg);
    $('#toasts').appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; }, 3200);
    setTimeout(function () { el.remove(); }, 3700);
  }
  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  /* ================= CSV statement ================= */
  function csvCell(v) {
    v = String(v == null ? '' : v);
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function exportCSV() {
    var me = current();
    if (!me) return;
    var txs = VG.txFor(me.id);
    var rows = [['Date', 'Reference', 'Type', 'Description', 'Amount (USD)', 'Direction', 'Status']];
    txs.forEach(function (t) {
      rows.push([VG.fmtDateTime(t.date), t.ref, VG.txLabel(t.type), t.note, Number(t.amount).toFixed(2),
        VG.isCredit(t.type) ? 'CREDIT' : 'DEBIT', t.status]);
    });
    var csv = rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'veydris-statement-' + me.account + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('Statement downloaded.', 'info');
  }

  /* ================= Bindings ================= */
  function bindStatic() {
    // Client login
    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = VG.clientLogin($('#login-email').value, $('#login-password').value);
      if (r.ok) { toast('Signed in. Welcome back, ' + r.client.name.split(' ')[0] + '!'); showApp(); }
      else $('#login-error').textContent = r.error;
    });

    // "Go to login" from an invalid invite
    var gotoLogin = $('#invite-goto-login');
    if (gotoLogin) gotoLogin.addEventListener('click', function (e) {
      e.preventDefault(); clearHash(); showAuth();
    });

    // Logout
    $('#btn-logout').addEventListener('click', function () { VG.logout(); showAuth(); });

    // Tabs
    $$('#portal-nav-links a[data-tab]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); switchTab(a.getAttribute('data-tab')); });
    });
    $$('a[data-tab="transactions"]').forEach(function (a) {
      if (a.closest('#portal-nav-links')) return; // already bound
      a.addEventListener('click', function (e) { e.preventDefault(); switchTab('transactions'); });
    });

    // Deposit / withdraw
    $('#btn-deposit').addEventListener('click', function () { openTxModal('deposit'); });
    $('#btn-withdraw').addEventListener('click', function () { openTxModal('withdrawal'); });

    $('#tx-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var me = current();
      if (!me) return;
      var r = VG.addTx({
        clientId: me.id, type: state.txType,
        amount: $('#tx-amount').value, note: $('#tx-note').value
      });
      if (!r.ok) { $('#tx-error').textContent = r.error; return; }
      $('#tx-error').textContent = '';
      closeModal('modal-tx');
      toast((state.txType === 'deposit' ? 'Deposit successful' : 'Withdrawal successful') +
        ' — ' + VG.fmtUSD(r.tx.amount) + (state.txType === 'deposit' ? ' credited.' : ' debited.') + ' Ref ' + r.tx.ref);
      renderAll();
    });

    // Statement export
    $('#btn-export').addEventListener('click', exportCSV);

    // Profile save
    $('#profile-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var me = current();
      if (!me) return;
      var r = VG.updateClient(me.id, {
        name: $('#prof-name').value, phone: $('#prof-phone').value, country: $('#prof-country').value
      });
      if (!r.ok) { $('#profile-error').textContent = r.error; return; }
      $('#profile-error').textContent = '';
      $('#p-name-chip').textContent = r.client.name.split(' ')[0];
      $('#p-avatar').textContent = initials(r.client.name);
      toast('Your details have been saved.');
      renderAll();
    });

    // Password change
    $('#pw-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var me = current();
      if (!me) return;
      var cur = $('#prof-pw-current').value, nw = $('#prof-pw-new').value, cf = $('#prof-pw-confirm').value;
      if (!cur) { $('#pw-error').textContent = 'Enter your current password.'; return; }
      if (nw.length < 6) { $('#pw-error').textContent = 'New password must be at least 6 characters.'; return; }
      if (nw !== cf) { $('#pw-error').textContent = 'New passwords do not match.'; return; }
      var chk = VG.clientLogin(me.email, cur); // verifies the current password
      if (!chk.ok) { $('#pw-error').textContent = 'Current password is incorrect.'; return; }
      var r = VG.setClientPassword(me.id, nw);
      if (!r.ok) { $('#pw-error').textContent = r.error; return; }
      $('#pw-form').reset();
      $('#pw-error').textContent = '';
      toast('Password updated successfully.');
    });

    // Modal close buttons + overlay click + Escape
    document.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-close]');
      if (closer) closeModal(closer.getAttribute('data-close'));
      if (e.target.classList && e.target.classList.contains('modal-overlay')) e.target.classList.remove('open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') $$('.modal-overlay.open').forEach(function (m) { m.classList.remove('open'); });
    });
  }

  function openTxModal(type) {
    state.txType = type;
    $('#tx-title').textContent = type === 'deposit' ? 'Deposit funds (demo)' : 'Withdraw funds (demo)';
    $('#tx-submit').textContent = type === 'deposit' ? 'Deposit' : 'Withdraw';
    $('#tx-form').reset();
    $('#tx-error').textContent = '';
    openModal('modal-tx');
    setTimeout(function () { $('#tx-amount').focus(); }, 60);
  }
})();