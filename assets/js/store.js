/* ============================================================
   VEYDRIS GLOBAL VENTURES — Demo Banking Platform
   store.js — shared data layer (browser localStorage)

   DEMO ONLY: This is a fictional bank used for testing and
   demonstration. All balances and transactions are simulated.
   Data lives in this browser's localStorage (per device) and
   passwords use a demo-grade hash — NOT real security.
   ============================================================ */
(function (global) {
  'use strict';

  var DB_KEY = 'vgv_db_v1';
  var SESSION_KEY = 'vgv_session_v1';
  var SESSION_HOURS = 12;
  var INVITE_DAYS = 7;
  var TX_LIMIT = 1000000; // demo cap per transaction (USD)

  /* ---------------- Utilities ---------------- */
  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }
  function randDigits(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
    return s;
  }
  function randToken() {
    var hex = '0123456789abcdef', s = '';
    for (var i = 0; i < 24; i++) s += hex[Math.floor(Math.random() * 16)];
    return s;
  }
  /* Demo-grade hash. NOT secure — do not reuse this pattern in production. */
  function hash(str) {
    var h = 5381;
    str = String(str == null ? '' : str);
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(16);
  }
  function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
  function fmtUSD(n) {
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n) || 0);
    } catch (e) { return '$' + (Number(n) || 0).toFixed(2); }
  }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return iso; }
  }
  function fmtDateTime(iso) {
    try {
      return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso; }
  }
  function fmtAccount(acc) {
    acc = String(acc || '');
    if (acc.length < 6) return acc;
    return acc.slice(0, 2) + ' ' + acc.slice(2, 6) + ' ' + acc.slice(6, 10) + ' ' + acc.slice(10, 14);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function daysAgo(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(10, 24, 0, 0);
    return d.toISOString();
  }
  function makeAccount() { return 'VG' + randDigits(10); }
  function makeRef() { return 'VGX-' + Date.now().toString(36).toUpperCase() + '-' + randDigits(4); }
  function emailValid(email) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || '').trim()); }
  function txLabel(type) {
    return { credit: 'Credit', deposit: 'Deposit', withdrawal: 'Withdrawal' }[type] || type;
  }
  function isCredit(type) { return type === 'credit' || type === 'deposit'; }

  /* ---------------- Seed data ---------------- */
  function mkTx(clientId, type, amount, note, dateIso) {
    return {
      id: uid('txn'), ref: makeRef(), clientId: clientId, type: type,
      amount: round2(amount), note: note || '',
      date: dateIso || new Date().toISOString(), status: 'Completed'
    };
  }

  function seed() {
    var demoAccount = makeAccount();
    var txs = [
      mkTx('cli_demo', 'credit', 5000, 'Opening deposit — USD account', daysAgo(6)),
      mkTx('cli_demo', 'withdrawal', 1200, 'ATM withdrawal', daysAgo(5)),
      mkTx('cli_demo', 'credit', 2750, 'Salary credit', daysAgo(4)),
      mkTx('cli_demo', 'credit', 900, 'Freelance payment received', daysAgo(2)),
      mkTx('cli_demo', 'withdrawal', 300, 'Card payment', daysAgo(1))
    ];
    var balance = round2(txs.reduce(function (s, t) {
      return s + (isCredit(t.type) ? t.amount : -t.amount);
    }, 0));
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      admin: { name: 'Branch Administrator', email: 'admin@veydris.co.uk', pass: hash('admin123') },
      clients: [{
        id: 'cli_demo', name: 'Amara Okafor', email: 'demo@client.com', pass: hash('demo123'),
        phone: '+254 712 345 678', country: 'Kenya', account: demoAccount,
        status: 'active', balance: balance, createdAt: daysAgo(8),
        inviteToken: randToken(), inviteUsed: true, inviteExpires: null,
        note: 'Sample client created automatically with the demo data. Feel free to delete.'
      }],
      transactions: txs,
      announcements: [
        {
          id: uid('ann'), title: 'Welcome to VEYDRIS GLOBAL VENTURES',
          body: 'Your USD account is now live. View your balance, deposit and withdraw funds, download statements and manage your profile from your client portal at any time.',
          date: daysAgo(8)
        },
        {
          id: uid('ann'), title: 'Scheduled maintenance this Saturday',
          body: 'The portal will be briefly unavailable between 02:00 and 04:00 UTC on Saturday while we perform routine maintenance. No action is required from you.',
          date: daysAgo(2)
        }
      ]
    };
  }

  /* ---------------- Persistence ---------------- */
  var db = null;
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* storage full/blocked */ }
  }
  function loadDB() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && parsed.admin && parsed.clients) return parsed;
      }
    } catch (e) { /* corrupted — reseed */ }
    var fresh = seed();
    try { localStorage.setItem(DB_KEY, JSON.stringify(fresh)); } catch (e) {}
    return fresh;
  }
  db = loadDB();

  /* ---------------- Sessions ---------------- */
  function getSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY));
      if (s && s.exp && s.exp > Date.now()) return s;
    } catch (e) {}
    return null;
  }
  function setSession(role, id) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ role: role, id: id, exp: Date.now() + SESSION_HOURS * 3600 * 1000 }));
    } catch (e) {}
  }
  function logout() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  /* ---------------- Auth ---------------- */
  function adminLogin(email, password) {
    email = String(email || '').trim().toLowerCase();
    if (email === String(db.admin.email).toLowerCase() && hash(password) === db.admin.pass) {
      setSession('admin', 'admin');
      return { ok: true };
    }
    return { ok: false, error: 'Invalid administrator email or password.' };
  }

  function findClient(email) {
    email = String(email || '').trim().toLowerCase();
    for (var i = 0; i < db.clients.length; i++) {
      if (String(db.clients[i].email).toLowerCase() === email) return db.clients[i];
    }
    return null;
  }
  function getClient(id) {
    for (var i = 0; i < db.clients.length; i++) if (db.clients[i].id === id) return db.clients[i];
    return null;
  }

  function clientLogin(email, password) {
    var c = findClient(email);
    if (!c) return { ok: false, error: 'No account found with that email address.' };
    if (c.status === 'suspended') return { ok: false, error: 'This account is suspended. Please contact the bank for assistance.' };
    if (!c.pass) return { ok: false, error: 'No password has been set for this account yet. Please use the invite link sent to you by the bank.' };
    if (hash(password) !== c.pass) return { ok: false, error: 'Invalid email or password.' };
    setSession('client', c.id);
    return { ok: true, client: c };
  }

  /* ---------------- Client management (admin) ---------------- */
  function addClient(data) {
    data = data || {};
    var name = String(data.name || '').trim();
    var email = String(data.email || '').trim().toLowerCase();
    if (!name) return { ok: false, error: 'Client full name is required.' };
    if (!emailValid(email)) return { ok: false, error: 'A valid email address is required.' };
    if (findClient(email)) return { ok: false, error: 'A client with that email address already exists.' };
    if (data.password && String(data.password).length < 6) {
      return { ok: false, error: 'If you set a password, it must be at least 6 characters.' };
    }
    var token = randToken();
    var client = {
      id: uid('cli'),
      name: name,
      email: email,
      pass: data.password ? hash(data.password) : null,
      phone: String(data.phone || '').trim(),
      country: String(data.country || '').trim() || 'United Kingdom',
      account: makeAccount(),
      status: 'active',
      balance: 0,
      createdAt: new Date().toISOString(),
      inviteToken: token,
      inviteUsed: false,
      inviteExpires: Date.now() + INVITE_DAYS * 86400000,
      note: String(data.note || '').trim()
    };
    db.clients.push(client);
    if (Number(data.openingCredit) > 0) {
      var r = addTx({
        clientId: client.id, type: 'credit', amount: Number(data.openingCredit),
        note: String(data.creditNote || '').trim() || 'Opening credit'
      });
      if (!r.ok) { db.clients = db.clients.filter(function (c) { return c.id !== client.id; }); persist(); return r; }
    }
    persist();
    return { ok: true, client: client, token: token };
  }

  function updateClient(id, patch) {
    var c = getClient(id);
    if (!c) return { ok: false, error: 'Client not found.' };
    var allowed = ['name', 'phone', 'country', 'status', 'note'];
    for (var i = 0; i < allowed.length; i++) {
      var k = allowed[i];
      if (patch[k] !== undefined) c[k] = String(patch[k]).trim ? String(patch[k]).trim() : patch[k];
    }
    if (patch.name !== undefined && !String(patch.name).trim()) return { ok: false, error: 'Client name cannot be empty.' };
    if (patch.status !== undefined && ['active', 'suspended'].indexOf(patch.status) === -1) {
      return { ok: false, error: 'Invalid status.' };
    }
    persist();
    return { ok: true, client: c };
  }

  function deleteClient(id) {
    var c = getClient(id);
    if (!c) return { ok: false, error: 'Client not found.' };
    db.clients = db.clients.filter(function (x) { return x.id !== id; });
    db.transactions = db.transactions.filter(function (t) { return t.clientId !== id; });
    persist();
    return { ok: true };
  }

  function setClientPassword(id, password) {
    var c = getClient(id);
    if (!c) return { ok: false, error: 'Client not found.' };
    if (!password || String(password).length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    c.pass = hash(password);
    c.inviteUsed = true; // link can no longer be used to set a password
    persist();
    return { ok: true, client: c };
  }

  function regenerateInvite(id) {
    var c = getClient(id);
    if (!c) return { ok: false, error: 'Client not found.' };
    c.inviteToken = randToken();
    c.inviteUsed = false;
    c.inviteExpires = Date.now() + INVITE_DAYS * 86400000;
    persist();
    return { ok: true, client: c, token: c.inviteToken };
  }

  function validateInvite(token) {
    token = String(token || '').trim();
    for (var i = 0; i < db.clients.length; i++) {
      var c = db.clients[i];
      if (c.inviteToken && c.inviteToken === token) {
        if (c.inviteUsed) return { ok: false, error: 'This invite link has already been used. Please log in, or ask the bank to send a new link.' };
        if (c.inviteExpires && c.inviteExpires < Date.now()) return { ok: false, error: 'This invite link has expired. Please ask the bank to send you a new one.' };
        if (c.status === 'suspended') return { ok: false, error: 'This account is suspended. Please contact the bank.' };
        return { ok: true, client: c };
      }
    }
    return { ok: false, error: 'This invite link is not valid. Please check the link or contact the bank.' };
  }

  function acceptInvite(token, pw1, pw2) {
    var v = validateInvite(token);
    if (!v.ok) return v;
    if (!pw1 || String(pw1).length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    if (pw1 !== pw2) return { ok: false, error: 'Passwords do not match.' };
    var c = v.client;
    c.pass = hash(pw1);
    c.inviteUsed = true;
    c.inviteExpires = null;
    persist();
    setSession('client', c.id);
    return { ok: true, client: c };
  }

  /* ---------------- Transactions ---------------- */
  function addTx(data) {
    var client = getClient(data.clientId);
    if (!client) return { ok: false, error: 'Client not found.' };
    if (client.status === 'suspended') return { ok: false, error: 'This account is suspended and cannot transact.' };
    var amount = round2(data.amount);
    if (!isFinite(amount) || amount <= 0) return { ok: false, error: 'Enter an amount greater than zero.' };
    if (amount > TX_LIMIT) return { ok: false, error: 'Demo limit: ' + fmtUSD(TX_LIMIT) + ' per transaction.' };
    var type = data.type;
    if (isCredit(type)) {
      client.balance = round2(client.balance + amount);
    } else if (type === 'withdrawal') {
      if (amount > client.balance + 1e-9) {
        return { ok: false, error: 'Insufficient funds. Available balance: ' + fmtUSD(client.balance) };
      }
      client.balance = round2(client.balance - amount);
    } else {
      return { ok: false, error: 'Unknown transaction type.' };
    }
    var tx = {
      id: uid('txn'), ref: makeRef(), clientId: client.id, type: type,
      amount: amount, note: String(data.note || '').trim(),
      date: new Date().toISOString(), status: 'Completed'
    };
    db.transactions.push(tx);
    persist();
    return { ok: true, tx: tx, client: client };
  }

  function allTx() {
    return db.transactions.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }
  function txFor(clientId) {
    return allTx().filter(function (t) { return t.clientId === clientId; });
  }

  /* ---------------- Announcements ---------------- */
  function listAnnouncements() {
    return (db.announcements || []).slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }
  function postAnnouncement(data) {
    var title = String((data && data.title) || '').trim();
    var body = String((data && data.body) || '').trim();
    if (!title) return { ok: false, error: 'Announcement title is required.' };
    if (!body) return { ok: false, error: 'Announcement message is required.' };
    if (!db.announcements) db.announcements = [];
    db.announcements.unshift({ id: uid('ann'), title: title, body: body, date: new Date().toISOString() });
    persist();
    return { ok: true };
  }
  function deleteAnnouncement(id) {
    db.announcements = (db.announcements || []).filter(function (a) { return a.id !== id; });
    persist();
    return { ok: true };
  }

  /* ---------------- Settings / admin ---------------- */
  function changeAdmin(data) {
    data = data || {};
    if (data.email !== undefined) {
      if (!emailValid(data.email)) return { ok: false, error: 'Administrator email is not valid.' };
      db.admin.email = String(data.email).trim().toLowerCase();
    }
    if (data.password) {
      if (String(data.password).length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
      db.admin.pass = hash(data.password);
    }
    persist();
    return { ok: true };
  }

  function resetDemo() {
    try { localStorage.removeItem(DB_KEY); } catch (e) {}
    logout();
    db = seed();
    persist();
  }

  /* ---------------- Stats ---------------- */
  function stats() {
    var clients = db.clients.length;
    var active = db.clients.filter(function (c) { return c.status === 'active'; }).length;
    var held = round2(db.clients.reduce(function (s, c) { return s + c.balance; }, 0));
    var credited = round2(db.transactions.filter(function (t) { return isCredit(t.type); })
      .reduce(function (s, t) { return s + t.amount; }, 0));
    var withdrawn = round2(db.transactions.filter(function (t) { return !isCredit(t.type); })
      .reduce(function (s, t) { return s + t.amount; }, 0));
    return {
      clients: clients, active: active, suspended: clients - active,
      held: held, credited: credited, withdrawn: withdrawn,
      txCount: db.transactions.length
    };
  }

  /* Credits totals per day for the last n days (for the dashboard chart) */
  function dailyCredits(n) {
    n = n || 7;
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var key = d.toISOString().slice(0, 10);
      var total = 0;
      db.transactions.forEach(function (t) {
        if (isCredit(t.type) && t.date.slice(0, 10) === key) total += t.amount;
      });
      out.push({
        label: d.toLocaleDateString('en-GB', { weekday: 'short' }),
        value: round2(total)
      });
    }
    return out;
  }

  function inviteURL(token) {
    if (typeof location === 'undefined' || !location.origin) return 'portal.html#invite=' + token;
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'portal.html#invite=' + token;
  }

  /* ---------------- Export ---------------- */
  global.VG = {
    // utils
    fmtUSD: fmtUSD, fmtDate: fmtDate, fmtDateTime: fmtDateTime, fmtAccount: fmtAccount,
    esc: esc, txLabel: txLabel, isCredit: isCredit, inviteURL: inviteURL,
    // db access
    getDB: function () { return db; },
    // auth
    adminLogin: adminLogin, clientLogin: clientLogin, logout: logout, getSession: getSession,
    changeAdmin: changeAdmin,
    // clients
    listClients: function () { return db.clients.slice(); },
    getClient: getClient, findClient: findClient,
    addClient: addClient, updateClient: updateClient, deleteClient: deleteClient,
    setClientPassword: setClientPassword,
    regenerateInvite: regenerateInvite, validateInvite: validateInvite, acceptInvite: acceptInvite,
    // transactions
    addTx: addTx, allTx: allTx, txFor: txFor, dailyCredits: dailyCredits,
    // announcements
    listAnnouncements: listAnnouncements, postAnnouncement: postAnnouncement, deleteAnnouncement: deleteAnnouncement,
    // misc
    resetDemo: resetDemo, stats: stats
  };
})(typeof window !== 'undefined' ? window : globalThis);