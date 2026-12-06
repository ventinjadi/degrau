'use strict';
const $ = x => document.getElementById(x);
// Os apps da Jadi ficam todos em ventinjadi.github.io e usam a mesma conta do Supabase.
// Se ela já entrou em outro app neste navegador, o Degrau usa o mesmo login (mesma chave),
// assim não precisa digitar e-mail e senha de novo.
const OWN_KEY = 'degrau-auth-v1';
function pickAuthKey() {
  try {
    if (localStorage.getItem(OWN_KEY) || localStorage.getItem('degrau-no-share')) return OWN_KEY;
    const pref = localStorage.getItem('degrau-shared-key');
    const ok = k => { try { const v = JSON.parse(localStorage.getItem(k)); return !!(v && v.refresh_token && v.user && v.user.id); } catch { return false; } };
    if (pref && ok(pref)) return pref;
    const keys = Object.keys(localStorage).filter(k => k !== OWN_KEY && (/-auth-v\d+$/.test(k) || /^sb-xnqhbicvmjzqxzqnatqp-auth-token$/.test(k)) && ok(k));
    keys.sort((a, b) => (a.startsWith('bolso') ? -1 : 0) - (b.startsWith('bolso') ? -1 : 0));
    if (keys[0]) { localStorage.setItem('degrau-shared-key', keys[0]); return keys[0]; }
  } catch {}
  return OWN_KEY;
}
const AUTH_KEY = pickAuthKey();
const sb = window.supabase?.createClient('https://xnqhbicvmjzqxzqnatqp.supabase.co', 'sb_publishable_mVvI7bFqNltSEXdX_qjPGw_zyK8v6Q4', { auth: { storageKey: AUTH_KEY } });
const TABLE = 'degrau_state';

/* ---------- utilidades ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const wd = s => parse(s).getDay();
const weekStart = s => addDays(s, -((wd(s) + 6) % 7));
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const uid = () => crypto.randomUUID();
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(x || 0);
const fmtDate = (s, o = { day: '2-digit', month: '2-digit', year: 'numeric' }) => parse(s).toLocaleDateString('pt-BR', o);
const longDate = s => { const t = parse(s).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const monthName = m => { const t = parse(m + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const shiftMonth = (m, n) => { const [y, k] = m.split('-').map(Number); const d = new Date(y, k - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const DATE = /^\d{4}-\d{2}-\d{2}$/, ID = /^[a-zA-Z0-9_-]+$/;
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const COLORS = ['#8a4a2f', '#c27a3a', '#d9a35f', '#6f7d45', '#3f6b5a', '#4e6a8a', '#7a5a8c', '#b0566a'];
const EMOJIS = ['✅', '💧', '📖', '🏋️', '🏃‍♀️', '🧘', '🌙', '🥗', '🍬', '📚', '✍️', '💊', '🧹', '💰', '📵', '🙏', '🎯', '🎸'];
const TEMPLATES = [
  { name: 'Beber água', emoji: '💧', kind: 'count', target: 8, unit: 'copos', freq: 'daily', color: '#4e6a8a' },
  { name: 'Ler', emoji: '📖', kind: 'count', target: 10, unit: 'páginas', freq: 'daily', color: '#c27a3a' },
  { name: 'Treinar', emoji: '🏋️', kind: 'check', freq: 'weekly', times: 3, color: '#8a4a2f' },
  { name: 'Meditar', emoji: '🧘', kind: 'check', freq: 'daily', color: '#7a5a8c' },
  { name: 'Dormir antes da meia-noite', emoji: '🌙', kind: 'check', freq: 'daily', color: '#3f6b5a' },
  { name: 'Sem açúcar', emoji: '🍬', kind: 'check', freq: 'daily', color: '#b0566a' },
  { name: 'Estudar', emoji: '📚', kind: 'check', freq: 'days', days: [1, 2, 3, 4, 5], color: '#6f7d45' }
];
const initial = () => ({ version: 1, habits: [], goals: [], log: {} });

/* Hábitos automáticos: leem os dados dos outros apps (mesma conta, só leitura) */
const SOURCES = {
  'ritmo-musculacao': { app: 'Ritmo', label: 'Musculação no Ritmo (treinos do Hevy)', habit: { name: 'Musculação', emoji: '🏋️', kind: 'check', target: 1, unit: 'treinos', freq: 'weekly', times: 4, color: '#8a4a2f' } },
  'gota-agua': { app: 'Gota', label: 'Água registrada no Gota', habit: { name: 'Beber água', emoji: '💧', kind: 'count', target: 2500, unit: 'ml', freq: 'daily', color: '#4e6a8a' } },
  'pausa-sono': { app: 'Pausa', label: 'Sono registrado no Pausa', habit: { name: 'Dormir', emoji: '🌙', kind: 'count', target: 330, unit: 'min', freq: 'daily', color: '#3f6b5a' } }
};
let ext = {}, extLoaded = {}, extError = {};
const localDay = isoTime => { const d = new Date(isoTime); return isNaN(d) ? null : iso(d); };
async function fetchAll(table, cols, filter) {
  let out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select(cols).range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q; if (error) throw error;
    out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
const LOADERS = {
  async 'ritmo-musculacao'() {
    const { data, error } = await sb.from('ritmo_state').select('hevy:payload->hevyHistory,acts:payload->activities').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    const m = {};
    for (const w of [...(data?.hevy || []), ...(data?.acts || [])]) {
      if (!w || w.deleted || !/muscula/i.test(String(w.type || ''))) continue;
      const d = DATE.test(w.date || '') ? w.date : localDay(w.start); if (d) m[d] = 1;
    }
    return m;
  },
  async 'gota-agua'() {
    const rows = await fetchAll('gota_items', 'payload', q => q.eq('kind', 'entry'));
    const m = {};
    for (const { payload: e } of rows) { if (!e || e.deleted || !DATE.test(e.date || '')) continue; const ml = Number(e.ml); if (ml > 0) m[e.date] = (m[e.date] || 0) + Math.round(ml); }
    return m;
  },
  async 'pausa-sono'() {
    const rows = await fetchAll('pausa_entries', 'payload');
    const m = {};
    for (const { payload: e } of rows) {
      if (!e || e.deleted || e.type !== 'sleep' || e.nap || !e.start || !e.end) continue;
      let min = Math.round((new Date(e.end) - new Date(e.start)) / 60000);
      if (e.awake !== '' && e.awake != null && isFinite(Number(e.awake))) min -= Number(e.awake);
      const d = String(e.end).slice(0, 10);
      if (min > 0 && min < 24 * 60 && DATE.test(d)) m[d] = (m[d] || 0) + min;
    }
    return m;
  }
};
async function loadExternal() {
  const used = [...new Set(state.habits.filter(h => h.source && !h.archived).map(h => h.source))];
  if (!used.length || !user) return;
  await Promise.all(used.map(async k => {
    try { ext[k] = await LOADERS[k](); extLoaded[k] = true; delete extError[k]; }
    catch (e) { extError[k] = e.message || 'erro'; }
  }));
  render();
}
const fmtVal = (h, v) => h.unit === 'ml' ? num(v / 1000) + ' L' : h.unit === 'min' ? Math.floor(v / 60) + 'h' + pad(Math.round(v % 60)) : num(v);

/* ---------- estado ---------- */
let state = initial(), user = null, revision = null, tab = 'hoje', day = today(), weekRef = today(), month = today().slice(0, 7);
let saving = false, pending = false, blocked = false, timer = null, retry = null, changeId = 0, savedId = 0;
const status = s => { $('status').innerHTML = s; };

function valid(s) {
  try {
    if (!s || s.version !== 1 || !Array.isArray(s.habits) || !Array.isArray(s.goals) || typeof s.log !== 'object' || Array.isArray(s.log) || !s.log) return false;
    const okHabit = h => h && ID.test(h.id) && typeof h.name === 'string' && ['check', 'count'].includes(h.kind) && ['daily', 'days', 'weekly'].includes(h.freq)
      && Array.isArray(h.days) && h.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6) && Number.isInteger(h.times) && h.times >= 1 && h.times <= 7
      && Number.isInteger(h.target) && h.target >= 1 && DATE.test(h.start) && typeof h.archived === 'boolean' && (h.source == null || h.source in SOURCES)
      && (h.plan == null || Array.isArray(h.plan) && h.plan.every(x => x && DATE.test(x.from) && Number.isInteger(x.target) && x.target >= 1 && Number.isInteger(x.times) && x.times >= 1 && x.times <= 7));
    const okGoal = g => g && ID.test(g.id) && typeof g.name === 'string' && typeof g.target === 'number' && g.target > 0 && DATE.test(g.start) && DATE.test(g.deadline)
      && (g.habit === null || ID.test(g.habit)) && Array.isArray(g.entries) && g.entries.every(e => e && ID.test(e.id) && DATE.test(e.date) && typeof e.amount === 'number' && isFinite(e.amount));
    const okLog = Object.entries(s.log).every(([d, v]) => DATE.test(d) && v && typeof v === 'object' && Object.entries(v).every(([k, n]) => ID.test(k) && Number.isInteger(n) && n >= 0 && n <= 100000));
    return s.habits.every(okHabit) && s.goals.every(okGoal) && okLog;
  } catch { return false; }
}

/* ---------- nuvem ---------- */
async function load(u) {
  user = u; revision = null; state = initial(); blocked = false;
  $('login').hidden = true; $('app').hidden = true;
  const { data, error } = await sb.from(TABLE).select('data,updated_at').eq('user_id', u.id).maybeSingle();
  if (error) { $('login').hidden = false; $('loginmsg').textContent = 'Erro ao carregar: ' + error.message; return; }
  if (data) {
    if (!valid(data.data)) { $('login').hidden = false; $('loginmsg').textContent = 'Dados incompatíveis. Nenhum dado foi substituído.'; return; }
    state = data.data; revision = data.updated_at;
  }
  $('app').hidden = false; status('✓ Dados carregados da nuvem'); render();
  loadExternal();
}

function commit(fn) {
  if (blocked) { alert('Os dados mudaram em outro aparelho. Recarregue antes de editar.'); return; }
  fn(state); changeId++; render();
  status('Salvando…');
  clearTimeout(timer); timer = setTimeout(flush, 450);
}

async function flush() {
  if (!user || blocked) return;
  if (saving) { pending = true; return; }
  saving = true; clearTimeout(retry);
  const sentId = changeId, snapshot = structuredClone(state), updated_at = new Date().toISOString();
  try {
    const q = revision
      ? sb.from(TABLE).update({ data: snapshot, updated_at }).eq('user_id', user.id).eq('updated_at', revision)
      : sb.from(TABLE).insert({ user_id: user.id, data: snapshot, updated_at });
    const { data, error } = await q.select('updated_at').maybeSingle();
    if (error) throw error;
    if (!data) {
      blocked = true;
      status('⚠ Os dados mudaram em outro aparelho. Recarregue antes de editar. <button onclick="location.reload()">Recarregar</button>');
      return;
    }
    revision = data.updated_at; savedId = sentId;
    if (!pending && savedId === changeId) status('✓ Salvo na nuvem · ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    status('⚠ Sem conexão: alteração ainda não salva. Tentando de novo…');
    retry = setTimeout(flush, 5000);
  } finally {
    saving = false;
    if (pending) { pending = false; flush(); }
  }
}
addEventListener('beforeunload', e => { if (user && !blocked && savedId !== changeId) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- login ---------- */
$('loginform').onsubmit = async e => {
  e.preventDefault(); $('loginmsg').textContent = 'Entrando…';
  try { const { data, error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value }); if (error) throw error; $('loginmsg').textContent = ''; await load(data.user); }
  catch (e) { $('loginmsg').textContent = /invalid login/i.test(e.message) ? 'E-mail ou senha incorretos. Use a mesma conta dos seus outros apps, ou toque em "Esqueci a senha".' : e.message; }
};
$('signup').onclick = async () => {
  if (!$('loginform').reportValidity()) return;
  try {
    const { data, error } = await sb.auth.signUp({ email: $('email').value, password: $('password').value, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
    if (data.session) await load(data.user); else $('loginmsg').textContent = 'Confira seu e-mail para confirmar a conta.';
  } catch (e) { $('loginmsg').textContent = e.message; }
};
$('forgot').onclick = async () => {
  const email = $('email').value.trim();
  if (!email) { $('loginmsg').textContent = 'Digite seu e-mail acima e toque de novo em "Esqueci a senha".'; $('email').focus(); return; }
  try { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error; $('loginmsg').textContent = 'Enviamos um link para ' + email + '. Abra o e-mail para criar uma senha nova.'; }
  catch (e) { $('loginmsg').textContent = e.message; }
};
async function askNewPassword() {
  const p = prompt('Digite a nova senha (mínimo 6 caracteres):');
  if (!p) return;
  if (p.length < 6) { alert('A senha precisa ter pelo menos 6 caracteres.'); return askNewPassword(); }
  const { error } = await sb.auth.updateUser({ password: p });
  alert(error ? 'Não consegui trocar a senha: ' + error.message : 'Senha nova salva! Ela vale para todos os seus apps.');
}
$('google').onclick = async () => {
  try { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }); if (error) throw error; }
  catch (e) { $('loginmsg').textContent = e.message; }
};
$('logout').onclick = async () => {
  if (saving || pending) { alert('Aguarde terminar de salvar.'); return; }
  if (AUTH_KEY !== OWN_KEY) {
    // Login compartilhado: sair só do Degrau, sem deslogar os outros apps
    if (!confirm('Sair do Degrau? Você continua conectada nos outros apps.')) return;
    localStorage.setItem('degrau-no-share', '1'); location.reload(); return;
  }
  const { error } = await sb.auth.signOut(); if (error) { status(esc(error.message)); return; }
  user = null; state = initial(); revision = null; $('app').hidden = true; $('login').hidden = false; $('password').value = ''; $('loginmsg').textContent = '';
};

/* ---------- regras dos hábitos ---------- */
const active = () => state.habits.filter(h => !h.archived);
const habit = id => state.habits.find(h => h.id === id);
const val = (h, d) => h.source ? (ext[h.source]?.[d] || 0) : (state.log[d]?.[h.id] || 0);
// Histórico de metas: cada mudança vale a partir de uma data, e o passado continua avaliado pela meta da época
const planOf = h => (h.plan && h.plan.length ? h.plan : [{ from: h.start, target: h.target, times: h.times }]).slice().sort((a, b) => a.from.localeCompare(b.from));
const at = (h, d) => { const p = planOf(h); let cur = p[0]; for (const x of p) if (x.from <= d) cur = x; return cur; };
const targetAt = (h, d) => at(h, d).target;
const timesAt = (h, d) => at(h, weekStart(d)).times;
const goalOf = (h, d = today()) => h.kind === 'check' ? 1 : targetAt(h, d);
const doneOn = (h, d) => val(h, d) >= goalOf(h, d);
const dueOn = (h, d) => d >= h.start && (h.freq !== 'days' || h.days.includes(wd(d)));
const weekCount = (h, d) => { let n = 0, s = weekStart(d); for (let i = 0; i < 7; i++) { const x = addDays(s, i); if (x >= h.start && doneOn(h, x)) n++; } return n; };
const freqLabel = h => h.freq === 'daily' ? 'Todo dia' : h.freq === 'weekly' ? timesAt(h, today()) + 'x por semana' : WEEK_ORDER.filter(d => h.days.includes(d)).map(d => WD[d]).join(', ');

function setVal(h, d, n) {
  commit(s => {
    n = Math.max(0, Math.round(n));
    if (n === 0) { if (s.log[d]) { delete s.log[d][h.id]; if (!Object.keys(s.log[d]).length) delete s.log[d]; } }
    else { (s.log[d] ||= {})[h.id] = n; }
  });
}

function streak(h) {
  const t = today();
  if (h.freq === 'weekly') {
    let w = weekStart(t), n = 0;
    if (weekCount(h, t) >= timesAt(h, t)) n++;
    w = addDays(w, -7);
    while (addDays(w, 6) >= h.start && n < 600) { if (weekCount(h, w) >= timesAt(h, w)) { n++; w = addDays(w, -7); } else break; }
    return n;
  }
  let d = t, n = 0;
  for (let i = 0; i < 4000 && d >= h.start; i++, d = addDays(d, -1)) {
    if (!dueOn(h, d)) continue;
    if (doneOn(h, d)) n++; else if (d === t) continue; else break;
  }
  return n;
}
function bestStreak(h) {
  const t = today(); let best = 0, cur = 0;
  if (h.freq === 'weekly') {
    for (let w = weekStart(h.start); w <= t; w = addDays(w, 7)) { if (weekCount(h, w) >= timesAt(h, w)) best = Math.max(best, ++cur); else if (w !== weekStart(t)) cur = 0; }
    return best;
  }
  for (let d = h.start; d <= t; d = addDays(d, 1)) { if (!dueOn(h, d)) continue; if (doneOn(h, d)) best = Math.max(best, ++cur); else if (d !== t) cur = 0; }
  return best;
}
function rate30(h) {
  const t = today();
  if (h.freq === 'weekly') {
    let got = 0, need = 0;
    for (let i = 1; i <= 4; i++) { const w = addDays(weekStart(t), -7 * i); if (addDays(w, 6) < h.start) break; got += Math.min(weekCount(h, w), timesAt(h, w)); need += timesAt(h, w); }
    return need ? Math.round(got / need * 100) : null;
  }
  let got = 0, need = 0;
  for (let i = 0; i < 30; i++) { const d = addDays(t, -i); if (d < h.start) break; if (!dueOn(h, d)) continue; if (d === t && !doneOn(h, d)) continue; need++; if (doneOn(h, d)) got++; }
  return need ? Math.round(got / need * 100) : null;
}
const metaLabel = (h, x) => h.freq === 'weekly' ? x.times + 'x por semana' : h.kind === 'count' ? (h.source ? fmtVal(h, x.target) : num(x.target) + ' ' + h.unit) + ' por dia' : 'feito';
function periods(h) {
  const p = planOf(h), t = today();
  return p.map((x, i) => {
    const from = x.from < h.start ? h.start : x.from, to = p[i + 1] ? addDays(p[i + 1].from, -1) : null, end = to && to < t ? to : t;
    let got = 0, need = 0;
    if (from <= end) {
      if (h.freq === 'weekly') { for (let w = weekStart(from); w <= end; w = addDays(w, 7)) { if (addDays(w, 6) > t && weekCount(h, w) < x.times) continue; need++; if (weekCount(h, w) >= x.times) got++; } }
      else for (let d = from; d <= end; d = addDays(d, 1)) { if (!dueOn(h, d)) continue; if (d === t && !doneOn(h, d)) continue; need++; if (doneOn(h, d)) got++; }
    }
    const prev = p[i - 1], key = h.freq === 'weekly' ? 'times' : 'target';
    return { ...x, from, to, got, need, trend: prev ? (x[key] > prev[key] ? '↑' : x[key] < prev[key] ? '↓' : '=') : '' };
  });
}
function planHtml(h) {
  if (h.kind === 'check' && h.freq !== 'weekly') return '';
  const ps = periods(h), w = h.freq === 'weekly';
  return `<p class="section-title">Metas ao longo do tempo</p>${ps.map(x => `<div class="row between" style="padding:7px 0;border-bottom:1px solid #eee2d2"><div><b>${x.trend ? `<span style="color:${x.trend === '↑' ? '#3f6b5a' : x.trend === '↓' ? '#a23a2c' : '#7f6e62'}">${x.trend}</span> ` : ''}${esc(metaLabel(h, x))}</b><br><small class="muted">${x.from > today() ? 'a partir de ' + fmtDate(x.from) : fmtDate(x.from) + ' – ' + (x.to ? fmtDate(x.to) : 'hoje')}</small></div><div style="text-align:right">${x.need ? `<b>${Math.round(x.got / x.need * 100)}%</b><br><small class="muted">${x.got} de ${x.need} ${w ? (x.need === 1 ? 'semana' : 'semanas') : (x.need === 1 ? 'dia' : 'dias')}</small>` : '<small class="muted">ainda não começou</small>'}</div></div>`).join('')}`;
}
const dailyHabits = d => active().filter(h => h.freq !== 'weekly' && dueOn(h, d));
const perfect = d => { const hs = dailyHabits(d); return hs.length ? hs.every(h => doneOn(h, d)) : null; };
function perfectStreak() {
  const t = today(); let n = 0, d = t;
  const first = active().reduce((m, h) => h.start < m ? h.start : m, t);
  for (let i = 0; i < 4000 && d >= first; i++, d = addDays(d, -1)) { const p = perfect(d); if (p === null) continue; if (p) n++; else if (d === t) continue; else break; }
  return n;
}

/* ---------- metas ---------- */
function goalProgress(g) {
  if (g.habit) {
    const h = habit(g.habit); if (!h) return 0;
    const end = g.deadline < today() ? g.deadline : today(); let n = 0;
    for (let d = g.start > h.start ? g.start : h.start; d <= end; d = addDays(d, 1)) { const v = val(h, d); if (v) n += h.kind === 'check' ? (v >= 1 ? 1 : 0) : (h.source ? (doneOn(h, d) ? 1 : 0) : v); }
    return n;
  }
  return g.entries.reduce((s, e) => s + e.amount, 0);
}

/* ---------- render ---------- */
const TABS = [['hoje', 'Hoje'], ['semana', 'Semana'], ['metas', 'Metas'], ['progresso', 'Progresso'], ['habitos', 'Hábitos']];
function render() {
  $('nav').innerHTML = TABS.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('');
  $('content').innerHTML = ({ hoje: viewHoje, semana: viewSemana, metas: viewMetas, progresso: viewProgresso, habitos: viewHabitos })[tab]();
}
$('nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); scrollTo(0, 0); } };

const emojiBox = h => `<div class="emoji" style="background:${h.color}26">${esc(h.emoji || '✅')}</div>`;
function control(h, d) {
  const future = d > today();
  if (h.source) {
    const v = val(h, d), on = doneOn(h, d), src = SOURCES[h.source];
    if (extError[h.source]) return `<small class="muted" style="color:#a23a2c;text-align:right">Erro ao ler o ${src.app}</small>`;
    if (!extLoaded[h.source]) return '<small class="muted">carregando…</small>';
    if (h.kind === 'check') return `<div class="check ${on ? 'on' : ''}" style="${on ? 'background:' + h.color : ''}" title="Marcado automaticamente pelo ${src.app}">${on ? '✓' : ''}</div>`;
    return `<div class="counter"><b style="${on ? 'color:' + h.color : ''}">${fmtVal(h, v)}<br><small class="muted">de ${fmtVal(h, targetAt(h, d))}</small></b></div>`;
  }
  if (h.kind === 'check') { const on = doneOn(h, d); return `<button class="check ${on ? 'on' : ''}" style="${on ? 'background:' + h.color : ''}" data-act="toggle" data-h="${h.id}" data-d="${d}" ${future ? 'disabled' : ''} aria-label="${on ? 'Desmarcar' : 'Marcar'} ${esc(h.name)}">${on ? '✓' : ''}</button>`; }
  const v = val(h, d);
  return `<div class="counter"><button data-act="dec" data-h="${h.id}" data-d="${d}" ${future || !v ? 'disabled' : ''} aria-label="Menos">−</button><b style="${v >= targetAt(h, d) ? 'color:' + h.color : ''}">${num(v)}/${num(targetAt(h, d))}<br><small class="muted">${esc(h.unit)}</small></b><button data-act="inc" data-h="${h.id}" data-d="${d}" ${future ? 'disabled' : ''} aria-label="Mais" style="${v >= targetAt(h, d) ? 'background:' + h.color + ';color:#fff;border-color:' + h.color : ''}">+</button></div>`;
}
function habitRow(h, d) {
  let done = doneOn(h, d), sub = freqLabel(h);
  if (h.freq === 'weekly') { const c = weekCount(h, d); const tt = timesAt(h, d); sub += ` · ${c}/${tt} nesta semana`; if (c >= tt) done = true; }
  const st = streak(h);
  if (h.source) sub += ` · via ${SOURCES[h.source].app}`;
  if (st) sub += ` · 🪜 ${st} ${h.freq === 'weekly' ? (st === 1 ? 'semana' : 'semanas') : (st === 1 ? 'degrau' : 'degraus')}`;
  const metaTxt = h.freq === 'weekly' ? timesAt(h, d) + 'x/semana' : h.kind === 'count' ? (h.source ? fmtVal(h, targetAt(h, d)) : num(targetAt(h, d)) + ' ' + h.unit) + '/dia' : '';
  const metaBtn = metaTxt ? `<button class="metachip" data-act="edithabit" data-h="${h.id}" aria-label="Mudar a meta de ${esc(h.name)}">🎯 Meta: ${esc(metaTxt)} ✎</button>` : '';
  return `<div class="habit ${done ? 'done' : ''}">${emojiBox(h)}<div class="grow"><div class="name">${esc(h.name)}</div><small class="muted">${sub}</small>${metaBtn}</div>${control(h, d)}</div>`;
}

function viewHoje() {
  const list = active().filter(h => h.start <= day);
  if (!active().length) return emptyStart();
  const due = list.filter(h => dueOn(h, day)), rest = list.filter(h => !dueOn(h, day));
  const isDone = h => doneOn(h, day) || (h.freq === 'weekly' && weekCount(h, day) >= timesAt(h, day));
  const done = due.filter(isDone).length, pct = due.length ? Math.round(done / due.length * 100) : 0;
  const msg = !due.length ? 'Dia de folga. Descanse também faz parte.' : done === due.length ? 'Degrau subido hoje! 🪜' : done === 0 ? (day === today() ? 'Bora subir o primeiro degrau?' : 'Nada marcado neste dia.') : `Faltam ${due.length - done}. Você consegue.`;
  const ps = perfectStreak();
  return `<section class="card hero">
    <div class="daynav"><button data-act="day" data-n="-1" aria-label="Dia anterior">‹</button><input type="date" id="dayinput" value="${day}" max="${today()}"><button data-act="day" data-n="1" ${day >= today() ? 'disabled' : ''} aria-label="Próximo dia">›</button>${day !== today() ? '<button data-act="today" style="width:auto;padding:8px 11px">Hoje</button>' : ''}</div>
    <h2 style="margin-top:12px">${longDate(day)}</h2>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row between"><span>${done} de ${due.length} feitos</span><small class="muted">${ps ? '🔥 ' + ps + (ps === 1 ? ' dia completo' : ' dias completos seguidos') : ''}</small></div>
    <p style="margin-top:8px">${msg}</p></section>
    <section class="card">${due.length ? due.map(h => habitRow(h, day)).join('') : '<p class="empty">Nenhum hábito programado para este dia.</p>'}</section>
    ${rest.length ? `<p class="section-title">Fora do dia</p><section class="card" style="opacity:.75">${rest.map(h => habitRow(h, day)).join('')}</section>` : ''}`;
}
function emptyStart() {
  return `<section class="card hero"><h2>Comece pelo primeiro degrau</h2><p style="margin-top:8px">Escolha um hábito pronto ou crie o seu. Comece pequeno: disciplina é aparecer todo dia.</p></section>
  <section class="card"><h3>Sugestões</h3><div class="chips" style="margin-top:10px">${TEMPLATES.map((t, i) => `<button data-act="tpl" data-i="${i}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>
  <p style="margin-top:14px"><button class="primary" data-act="newhabit" style="width:100%">+ Criar hábito do meu jeito</button></p></section>`;
}

function viewSemana() {
  const ws = weekStart(weekRef), days = [...Array(7)].map((_, i) => addDays(ws, i)), t = today();
  const hs = active();
  if (!hs.length) return emptyStart();
  let need = 0, got = 0;
  const rows = hs.map(h => {
    const cells = days.map(d => {
      const before = d < h.start, future = d > t, due = dueOn(h, d), v = val(h, d), done = doneOn(h, d);
      if (!before && !future && h.freq !== 'weekly' && due) { need++; if (done) got++; }
      const part = h.kind === 'count' && v > 0 && !done;
      const style = done ? `background:${h.color};border-color:${h.color}` : part ? `background:${h.color}40` : '';
      const shown = done ? '✓' : part ? (h.unit === 'ml' || h.unit === 'min' ? fmtVal(h, v).replace(' L', '') : num(v)) : '';
      return `<button class="cell ${h.source && !future && !before ? 'auto' : ''} ${!due || before ? 'off' : ''} ${part ? 'part' : ''}" style="${style}${h.source ? ';cursor:default' : ''}" data-act="cell" data-h="${h.id}" data-d="${d}" ${before || future || h.source ? 'disabled' : ''} aria-label="${esc(h.name)} ${fmtDate(d)}" title="${h.source ? 'Automático: ' + fmtVal(h, v) : ''}">${shown}</button>`;
    }).join('');
    const extra = h.freq === 'weekly' ? `<small class="muted">${weekCount(h, ws)}/${timesAt(h, ws)}</small>` : '';
    return `<div class="lbl" title="${esc(h.name)}">${esc(h.emoji)} ${esc(h.name)} ${extra}</div>${cells}`;
  }).join('');
  const label = `${fmtDate(ws, { day: 'numeric', month: 'short' })} – ${fmtDate(days[6], { day: 'numeric', month: 'short' })}`;
  return `<section class="card"><div class="row between"><button data-act="week" data-n="-1">‹</button><div style="text-align:center"><h3>${label}</h3><small class="muted">${need ? Math.round(got / need * 100) + '% dos hábitos diários cumpridos' : ''}</small></div><button data-act="week" data-n="1" ${addDays(ws, 7) > t ? 'disabled' : ''}>›</button></div></section>
  <section class="card"><div class="week"><div></div>${days.map(d => `<div class="h ${d === t ? 'today' : ''}">${WD[wd(d)]}<br>${parse(d).getDate()}</div>`).join('')}${rows}</div>
  <p class="muted" style="margin-top:12px">Toque numa bolinha para marcar. Nos hábitos de quantidade, cada toque soma 1. Bolinhas tracejadas são dias fora da programação. Hábitos automáticos (Ritmo, Gota, Pausa) se marcam sozinhos.</p></section>`;
}

function viewMetas() {
  const t = today();
  const card = g => {
    const p = goalProgress(g), pct = Math.min(100, Math.round(p / g.target * 100)), done = p >= g.target, h = g.habit ? habit(g.habit) : null;
    const left = daysBetween(t, g.deadline), remaining = g.target - p;
    let pace = '';
    if (done) pace = '🏆 Meta batida!';
    else if (left < 0) pace = 'Prazo encerrado.';
    else { const weeks = Math.max(1, (left + 1) / 7); pace = `Faltam ${num(remaining)} ${esc(g.unit)} em ${left + 1} ${left === 0 ? 'dia' : 'dias'} · ≈ ${num(remaining / weeks)} por semana`; }
    const elapsed = Math.max(0, Math.min(1, (daysBetween(g.start, t) + 1) / (daysBetween(g.start, g.deadline) + 1)));
    const onTrack = done ? '' : p / g.target >= elapsed ? '<small class="muted" style="color:#3f6b5a">No ritmo certo</small>' : '<small class="muted" style="color:#a23a2c">Um pouco atrás do ritmo</small>';
    return `<section class="card"><div class="row"><div class="emoji" style="background:#d9a35f33">${esc(g.emoji || '🎯')}</div><div class="grow"><h3>${esc(g.name)}</h3><small class="muted">até ${fmtDate(g.deadline)}${h ? ' · conta sozinha pelo hábito ' + esc(h.emoji + ' ' + h.name) : ''}</small></div></div>
      <div class="bar"><i style="width:${pct}%;background:${done ? '#6f7d45' : '#d9a35f'}"></i></div>
      <div class="row between"><b>${num(p)} de ${num(g.target)} ${esc(g.unit)} · ${pct}%</b>${onTrack}</div>
      <p class="muted" style="margin-top:6px">${pace}</p>
      <div class="row" style="margin-top:10px">${!g.habit && !done ? `<button class="primary" data-act="addentry" data-g="${g.id}">+ Registrar</button>` : ''}<button data-act="editgoal" data-g="${g.id}">Editar</button></div></section>`;
  };
  const open = state.goals.filter(g => goalProgress(g) < g.target && g.deadline >= t), closed = state.goals.filter(g => !open.includes(g));
  const habitCard = h => {
    const w = h.freq === 'weekly', cur = at(h, t), ps = periods(h), last = [...ps].reverse().find(x => x.from <= t) || ps[0];
    let now, pct;
    if (w) { const c = weekCount(h, t); now = `Esta semana: <b>${c} de ${cur.times}</b>`; pct = Math.min(100, Math.round(c / cur.times * 100)); }
    else if (h.kind === 'count') { const v = val(h, t), tg = targetAt(h, t); now = `Hoje: <b>${h.source ? fmtVal(h, v) : num(v)} de ${h.source ? fmtVal(h, tg) : num(tg) + ' ' + esc(h.unit)}</b>`; pct = Math.min(100, Math.round(v / tg * 100)); }
    else { const on = doneOn(h, t); now = `Hoje: <b>${on ? 'feito ✓' : 'ainda não'}</b>`; pct = on ? 100 : 0; }
    const changes = ps.length - 1, next = ps.find(x => x.from > t);
    return `<section class="card"><div class="row"><div class="emoji" style="background:${h.color}26">${esc(h.emoji)}</div><div class="grow"><h3>${esc(h.name)}</h3><small class="muted">🎯 ${esc(metaLabel(h, cur))}${h.source ? ' · via ' + SOURCES[h.source].app : ''}</small></div></div>
      <div class="bar"><i style="width:${pct}%;background:${h.color}"></i></div>
      <div class="row between"><span>${now}</span>${last && last.need ? `<small class="muted">${Math.round(last.got / last.need * 100)}% cumprido desde ${fmtDate(last.from, { day: '2-digit', month: '2-digit' })}</small>` : ''}</div>
      ${next ? `<p class="muted" style="margin-top:6px">Próxima mudança: ${esc(metaLabel(h, next))} a partir de ${fmtDate(next.from)}</p>` : ''}
      ${changes ? `<p class="muted" style="margin-top:4px">${changes} ${changes === 1 ? 'mudança' : 'mudanças'} de meta · histórico completo na aba Progresso</p>` : ''}
      <div class="row" style="margin-top:10px"><button data-act="edithabit" data-h="${h.id}">Mudar meta</button></div></section>`;
  };
  const hs = active();
  return `<section class="card hero"><h2>Metas</h2><p style="margin-top:6px">As metas dos seus hábitos e as metas com prazo, como "ler 12 livros até junho".</p><p style="margin-top:12px"><button data-act="newgoal" style="background:#f2c98a;color:#3a2b23;border-color:#f2c98a">+ Nova meta com prazo</button></p></section>
  ${hs.length ? `<p class="section-title">Metas dos hábitos</p>${hs.map(habitCard).join('')}` : ''}
  <p class="section-title">Metas com prazo</p>
  ${open.length ? open.map(card).join('') : '<p class="empty">Nenhuma meta com prazo ainda. Toque em "+ Nova meta com prazo" para criar uma, por exemplo "Treinar 150 vezes até dezembro", que anda sozinha pelo hábito de musculação.</p>'}
  ${closed.length ? `<p class="section-title">Concluídas e encerradas</p>${closed.map(card).join('')}` : ''}`;
}

function viewProgresso() {
  const hs = active(); if (!hs.length) return emptyStart();
  const t = today(), first = month + '-01', last = addDays(shiftMonth(month, 1) + '-01', -1);
  let perfectDays = 0, counted = 0;
  for (let d = first; d <= last && d <= t; d = addDays(d, 1)) { const p = perfect(d); if (p !== null) { counted++; if (p) perfectDays++; } }
  const lead = (wd(first) + 6) % 7;
  const cal = h => {
    let html = WEEK_ORDER.map(i => `<span class="blank" style="font-weight:700">${WD[i][0]}</span>`).join('') + '<span class="blank"></span>'.repeat(lead);
    for (let d = first; d <= last; d = addDays(d, 1)) {
      const n = parse(d).getDate(), v = val(h, d), done = doneOn(h, d), due = dueOn(h, d);
      const st = done ? `background:${h.color}` : v ? `background:${h.color}55;color:#3a2b23` : !due ? 'background:transparent;border:1px dashed #e3d7c6' : '';
      html += `<span class="${done ? 'on' : ''} ${d > t ? 'future' : ''}" style="${st}">${n}</span>`;
    }
    return `<div class="cal">${html}</div>`;
  };
  return `<section class="card"><div class="row between"><button data-act="month" data-n="-1">‹</button><h3>${monthName(month)}</h3><button data-act="month" data-n="1" ${month >= t.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="stats"><div class="stat"><b>${perfectDays}</b><small class="muted">dias completos</small></div><div class="stat"><b>${counted ? Math.round(perfectDays / counted * 100) : 0}%</b><small class="muted">do mês até agora</small></div><div class="stat"><b>${perfectStreak()}</b><small class="muted">dias completos seguidos</small></div></div></section>
  ${hs.map(h => { const r = rate30(h), w = h.freq === 'weekly'; return `<section class="card"><div class="row">${emojiBox(h)}<div class="grow"><h3>${esc(h.name)}</h3><small class="muted">${freqLabel(h)}${h.kind === 'count' ? ' · meta de ' + (h.source ? fmtVal(h, targetAt(h, today())) : num(targetAt(h, today())) + ' ' + esc(h.unit)) : ''}${h.source ? ' · via ' + SOURCES[h.source].app : ''}</small></div></div>
    <div class="stats"><div class="stat"><b>${streak(h)}</b><small class="muted">${w ? 'semanas' : 'degraus'} seguidos</small></div><div class="stat"><b>${bestStreak(h)}</b><small class="muted">recorde</small></div><div class="stat"><b>${r === null ? '–' : r + '%'}</b><small class="muted">${w ? 'últimas 4 semanas' : 'últimos 30 dias'}</small></div></div>${cal(h)}${planHtml(h)}<p style="margin-top:10px"><button data-act="edithabit" data-h="${h.id}">Mudar meta</button></p></section>`; }).join('')}`;
}

function viewHabitos() {
  const hs = active(), arch = state.habits.filter(h => h.archived);
  return `<section class="card"><div class="row between"><h2>Seus hábitos</h2><button class="primary" data-act="newhabit">+ Novo</button></div>
    ${hs.length ? hs.map((h, i) => `<div class="habit">${emojiBox(h)}<div class="grow"><div class="name">${esc(h.name)}</div><small class="muted">${freqLabel(h)}${h.kind === 'count' ? ' · ' + (h.source ? fmtVal(h, targetAt(h, today())) : num(targetAt(h, today())) + ' ' + esc(h.unit)) : ''}${h.source ? ' · via ' + SOURCES[h.source].app : ''} · desde ${fmtDate(h.start)}</small></div>
      <button class="ghost" data-act="up" data-h="${h.id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button><button class="ghost" data-act="down" data-h="${h.id}" ${i === hs.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button><button data-act="edithabit" data-h="${h.id}">Editar</button></div>`).join('') : '<p class="empty">Nenhum hábito ativo ainda.</p>'}
    ${!hs.length ? `<div class="chips" style="margin-top:8px">${TEMPLATES.map((t, i) => `<button data-act="tpl" data-i="${i}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>` : ''}</section>
  ${arch.length ? `<p class="section-title">Arquivados</p><section class="card">${arch.map(h => `<div class="habit">${emojiBox(h)}<div class="grow"><div class="name">${esc(h.name)}</div><small class="muted">O histórico continua guardado</small></div><button data-act="restore" data-h="${h.id}">Reativar</button><button class="danger" data-act="delhabit" data-h="${h.id}">Excluir</button></div>`).join('')}</section>` : ''}
  <section class="card"><h3>Backup</h3><p class="muted" style="margin-top:6px">Seus dados ficam na nuvem. Se quiser, guarde também uma cópia em arquivo.</p>
    <div class="row" style="margin-top:10px"><button data-act="export">⇩ Baixar cópia</button><button data-act="import">⇧ Restaurar cópia</button><input type="file" id="importfile" accept=".json,application/json" hidden></div>
    <p class="muted" style="margin-top:12px">Conectada como ${esc(user?.email || '')}</p></section>`;
}

/* ---------- ações ---------- */
$('content').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, h = b.dataset.h ? habit(b.dataset.h) : null, d = b.dataset.d;
  if (a === 'toggle') setVal(h, d, doneOn(h, d) ? 0 : 1);
  else if (a === 'inc') setVal(h, d, val(h, d) + 1);
  else if (a === 'dec') setVal(h, d, val(h, d) - 1);
  else if (a === 'cell') { if (h.kind === 'check') setVal(h, d, doneOn(h, d) ? 0 : 1); else setVal(h, d, val(h, d) >= targetAt(h, d) ? 0 : val(h, d) + 1); }
  else if (a === 'day') { const n = addDays(day, +b.dataset.n); if (n <= today()) { day = n; render(); } }
  else if (a === 'today') { day = today(); render(); }
  else if (a === 'week') { weekRef = addDays(weekRef, 7 * b.dataset.n); render(); }
  else if (a === 'month') { month = shiftMonth(month, +b.dataset.n); render(); }
  else if (a === 'newhabit') habitForm();
  else if (a === 'tpl') habitForm(null, TEMPLATES[+b.dataset.i]);
  else if (a === 'edithabit') habitForm(h);
  else if (a === 'up' || a === 'down') commit(s => { const list = s.habits, i = list.findIndex(x => x.id === h.id); const act = list.filter(x => !x.archived); const j = act.findIndex(x => x.id === h.id) + (a === 'up' ? -1 : 1); const other = act[j]; if (!other) return; const k = list.findIndex(x => x.id === other.id); [list[i], list[k]] = [list[k], list[i]]; });
  else if (a === 'restore') commit(s => { s.habits.find(x => x.id === h.id).archived = false; });
  else if (a === 'delhabit') { if (confirm(`Excluir "${h.name}" e todo o histórico dele? Isso não pode ser desfeito.`)) commit(s => { s.habits = s.habits.filter(x => x.id !== h.id); for (const k of Object.keys(s.log)) { delete s.log[k][h.id]; if (!Object.keys(s.log[k]).length) delete s.log[k]; } s.goals.forEach(g => { if (g.habit === h.id) g.habit = null; }); }); }
  else if (a === 'newgoal') goalForm();
  else if (a === 'editgoal') goalForm(state.goals.find(g => g.id === b.dataset.g));
  else if (a === 'addentry') entryForm(state.goals.find(g => g.id === b.dataset.g));
  else if (a === 'export') exportData();
  else if (a === 'import') $('importfile').click();
});
$('content').addEventListener('change', e => {
  if (e.target.id === 'dayinput') { const v = e.target.value; if (DATE.test(v) && v <= today()) day = v; render(); }
  if (e.target.id === 'importfile') importData(e.target.files[0]);
});

/* ---------- formulários ---------- */
const modal = $('modal');
function openModal(html, onsubmit) {
  modal.innerHTML = `<form method="dialog" id="mform">${html}</form>`;
  modal.showModal();
  const f = $('mform');
  f.querySelectorAll('[data-close]').forEach(b => b.onclick = () => modal.close());
  f.onsubmit = e => { e.preventDefault(); const err = onsubmit(new FormData(f), f); if (err) { f.querySelector('.error').textContent = err; } else modal.close(); };
  return f;
}

function habitForm(h, tpl) {
  const x = h ? { ...h, ...(() => { const c = at(h, today()); return { target: h.kind === 'count' ? c.target : h.target, times: c.times }; })() } : { name: '', emoji: '✅', color: COLORS[0], kind: 'check', target: 8, unit: 'vezes', freq: 'daily', days: [1, 2, 3, 4, 5], times: 3, start: today(), ...(tpl || {}) };
  const f = openModal(`<h2>${h ? 'Editar hábito' : 'Novo hábito'}</h2>
    <label for="f-source">Preencher automaticamente</label><select id="f-source" name="source"><option value="">Não, eu marco aqui</option>${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}" ${x.source === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
    <label for="f-name">Nome</label><input id="f-name" name="name" required maxlength="60" value="${esc(x.name)}" placeholder="Ex.: Treinar, Ler, Beber água">
    <label for="f-emoji">Emoji</label><input id="f-emoji" name="emoji" maxlength="8" value="${esc(x.emoji)}" style="width:80px;font-size:20px;text-align:center">
    <div class="chips" style="margin-top:6px">${EMOJIS.map(e => `<button type="button" class="ghost" data-emoji="${e}" style="font-size:20px;padding:4px">${e}</button>`).join('')}</div>
    <label>Cor</label><div class="swatches">${COLORS.map(c => `<label style="background:${c}"><input type="radio" name="color" value="${c}" ${c === x.color ? 'checked' : ''}></label>`).join('')}</div>
    <div id="manualbox"><label>Tipo</label><div class="chips"><label><input type="radio" name="kind" value="check" ${x.kind === 'check' ? 'checked' : ''}>Feito / não feito</label><label><input type="radio" name="kind" value="count" ${x.kind === 'count' ? 'checked' : ''}>Quantidade por dia</label></div>
    <div id="countbox" class="grid2"><div><label for="f-target">Meta por dia</label><input id="f-target" name="target" type="number" min="1" max="100000" step="1" value="${x.target}"></div><div><label for="f-unit">Unidade</label><input id="f-unit" name="unit" maxlength="20" value="${esc(x.unit)}"></div></div></div>
    <div id="autobox"><label for="f-auto">Meta por dia</label><input id="f-auto" name="auto" inputmode="decimal" value="${x.source === 'gota-agua' ? num(x.target / 1000) : x.source === 'pausa-sono' ? Math.floor(x.target / 60) + ':' + pad(x.target % 60) : ''}"><small class="muted" id="autohint"></small></div>
    <label>Frequência</label><div class="chips"><label><input type="radio" name="freq" value="daily" ${x.freq === 'daily' ? 'checked' : ''}>Todo dia</label><label><input type="radio" name="freq" value="days" ${x.freq === 'days' ? 'checked' : ''}>Dias da semana</label><label><input type="radio" name="freq" value="weekly" ${x.freq === 'weekly' ? 'checked' : ''}>Vezes por semana</label></div>
    <div id="daysbox" class="chips" style="margin-top:8px">${WEEK_ORDER.map(d => `<label><input type="checkbox" name="days" value="${d}" ${x.days.includes(d) ? 'checked' : ''}>${WD[d]}</label>`).join('')}</div>
    <div id="timesbox"><label for="f-times">Quantas vezes por semana</label><input id="f-times" name="times" type="number" min="1" max="7" value="${x.times}"></div>
    <div id="frombox" hidden><label for="f-from">A nova meta vale a partir de</label><input id="f-from" name="from" type="date"><small class="muted">O que veio antes continua sendo avaliado pela meta antiga.</small></div>
    ${h && planOf(h).length > 1 ? `<p class="section-title">Mudanças de meta</p>${periods(h).map((p, i) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid #eee2d2"><span>${p.trend} ${esc(metaLabel(h, p))} · desde ${fmtDate(p.from)}</span>${i ? `<button type="button" class="ghost" data-delplan="${p.from}">Desfazer</button>` : ''}</div>`).join('')}` : ''}
    <label for="f-start">Começa em</label><input id="f-start" name="start" type="date" value="${x.start}" required>
    <p class="error"></p>
    <div class="row" style="margin-top:14px"><button class="primary grow">Salvar</button><button type="button" data-close class="grow">Cancelar</button></div>
    ${h ? `<div class="row" style="margin-top:10px"><button type="button" id="archivebtn" class="grow">Arquivar</button></div>` : ''}`, (fd) => {
    const name = String(fd.get('name')).trim(); if (!name) return 'Dê um nome ao hábito.';
    const source = fd.get('source') || null;
    let kind = fd.get('kind'), freq = fd.get('freq'), days = fd.getAll('days').map(Number), target = parseInt(fd.get('target')), times = parseInt(fd.get('times')), start = fd.get('start'), unit = String(fd.get('unit')).trim() || 'vezes';
    if (source) {
      const base = SOURCES[source].habit; kind = base.kind; unit = base.unit; target = 1;
      const a = String(fd.get('auto') || '').trim().replace(',', '.');
      if (source === 'gota-agua') { target = Math.round(Number(a) * 1000); if (!(target >= 100)) return 'Informe a meta de água em litros, por exemplo 2,5.'; }
      if (source === 'pausa-sono') { const m = a.match(/^(\d{1,2})(?:[:hH](\d{1,2}))?/); target = m ? (+m[1]) * 60 + (+(m[2] || 0)) : 0; if (!(target >= 60 && target < 24 * 60)) return 'Informe as horas de sono, por exemplo 5:30.'; }
    }
    if (kind === 'count' && !(target >= 1)) return 'A meta por dia precisa ser 1 ou mais.';
    if (freq === 'days' && !days.length) return 'Escolha pelo menos um dia da semana.';
    if (freq === 'weekly' && !(times >= 1 && times <= 7)) return 'Escolha de 1 a 7 vezes por semana.';
    if (!DATE.test(start)) return 'Data de início inválida.';
    // histórico de metas
    const from = fd.get('from');
    let plan = h ? planOf(h) : [];
    if (h) {
      const cur = at(h, today()), nt = kind === 'count' ? target : 1, ntimes = times >= 1 && times <= 7 ? times : 3;
      if (nt !== cur.target || ntimes !== cur.times) {
        let eff = DATE.test(from || '') ? from : today(); if (freq === 'weekly') eff = weekStart(eff); if (eff < start) eff = start;
        plan = plan.filter(x => x.from < eff); plan.push({ from: eff, target: nt, times: ntimes });
      }
      if (plan.length) plan[0].from = start;
    }
    const data = { name, emoji: String(fd.get('emoji')).trim() || '✅', color: COLORS.includes(fd.get('color')) ? fd.get('color') : COLORS[0], kind, target: kind === 'count' ? target : 1, unit, freq, days: days.length ? days : [1, 2, 3, 4, 5], times: times >= 1 && times <= 7 ? times : 3, start, source };
    if (plan.length > 1) { data.plan = plan; const c = plan.filter(x => x.from <= today()).pop() || plan[0]; data.target = kind === 'count' ? c.target : 1; data.times = c.times; } else if (h) data.plan = undefined;
    commit(s => { if (h) { const y = s.habits.find(z => z.id === h.id); Object.assign(y, data); if (!data.plan) delete y.plan; } else { if (!data.plan) delete data.plan; s.habits.push({ id: uid(), archived: false, ...data }); } });
    if (!h && tab === 'hoje') day = today();
    if (source) loadExternal();
  });
  let lastSource = $('f-source').value;
  const sync = () => {
    const src = $('f-source').value;
    if (src !== lastSource && src) {
      const b = SOURCES[src].habit;
      if (!$('f-name').value.trim() || Object.values(SOURCES).some(v => v.habit.name === $('f-name').value)) $('f-name').value = b.name;
      $('f-emoji').value = b.emoji;
      f.querySelector(`[name=freq][value=${b.freq}]`).checked = true; if (b.times) $('f-times').value = b.times;
      const c = f.querySelector(`[name=color][value="${b.color}"]`); if (c) c.checked = true;
      $('f-auto').value = src === 'gota-agua' ? num(b.target / 1000) : src === 'pausa-sono' ? Math.floor(b.target / 60) + ':' + pad(b.target % 60) : '';
    }
    lastSource = src;
    const k = f.querySelector('[name=kind]:checked').value, q = f.querySelector('[name=freq]:checked').value;
    $('manualbox').hidden = !!src; $('countbox').hidden = !!src || k !== 'count';
    $('autobox').hidden = !src || src === 'ritmo-musculacao';
    $('autohint').textContent = src === 'gota-agua' ? 'Em litros (ex.: 2,5).' : src === 'pausa-sono' ? 'Em horas:minutos (ex.: 5:30).' : '';
    $('daysbox').hidden = q !== 'days'; $('timesbox').hidden = q !== 'weekly';
    if (h) {
      const a2 = String($('f-auto').value).trim().replace(',', '.'); let nt = parseInt($('f-target').value);
      if (src === 'gota-agua') nt = Math.round(Number(a2) * 1000);
      if (src === 'pausa-sono') { const m = a2.match(/^(\d{1,2})(?:[:hH](\d{1,2}))?/); nt = m ? (+m[1]) * 60 + (+(m[2] || 0)) : 0; }
      const cur = at(h, today()), changed = (k === 'count' || src && src !== 'ritmo-musculacao') ? nt !== cur.target : false;
      const changedTimes = q === 'weekly' && parseInt($('f-times').value) !== cur.times;
      $('frombox').hidden = !(changed || changedTimes);
      if (!$('f-from').value) $('f-from').value = q === 'weekly' ? weekStart(today()) : today();
    }
  };
  f.addEventListener('input', sync);
  f.addEventListener('change', sync); sync();
  f.querySelectorAll('[data-emoji]').forEach(b => b.onclick = () => { $('f-emoji').value = b.dataset.emoji; });
  f.querySelectorAll('[data-delplan]').forEach(b => b.onclick = () => { if (!confirm('Desfazer essa mudança de meta? A meta anterior volta a valer nesse período.')) return; commit(s => { const y = s.habits.find(z => z.id === h.id); y.plan = planOf(y).filter(x => x.from !== b.dataset.delplan); const c = y.plan.filter(x => x.from <= today()).pop() || y.plan[0]; if (y.kind === 'count') y.target = c.target; y.times = c.times; if (y.plan.length < 2) delete y.plan; }); modal.close(); });
  if (h) $('archivebtn').onclick = () => { if (confirm(`Arquivar "${h.name}"? Ele sai da rotina, mas o histórico fica guardado.`)) { commit(s => { s.habits.find(y => y.id === h.id).archived = true; }); modal.close(); } };
}

function goalForm(g) {
  const y = new Date().getFullYear();
  const x = g || { name: '', emoji: '🎯', target: 12, unit: 'vezes', start: today(), deadline: y + '-12-31', habit: null, entries: [] };
  const hs = active();
  const f = openModal(`<h2>${g ? 'Editar meta' : 'Nova meta'}</h2>
    <label for="g-name">Meta</label><input id="g-name" name="name" required maxlength="80" value="${esc(x.name)}" placeholder="Ex.: Ler 12 livros, Treinar 150 vezes">
    <div class="grid2"><div><label for="g-emoji">Emoji</label><input id="g-emoji" name="emoji" maxlength="8" value="${esc(x.emoji)}"></div><div><label for="g-habit">Contar pelo hábito</label><select id="g-habit" name="habit"><option value="">Não, registro à mão</option>${hs.map(h => `<option value="${h.id}" ${x.habit === h.id ? 'selected' : ''}>${esc(h.emoji + ' ' + h.name)}</option>`).join('')}</select></div></div>
    <div class="grid2"><div><label for="g-target">Quanto</label><input id="g-target" name="target" type="number" min="0.1" step="any" value="${x.target}" required></div><div><label for="g-unit">Unidade</label><input id="g-unit" name="unit" maxlength="20" value="${esc(x.unit)}"></div></div>
    <div class="grid2"><div><label for="g-start">De</label><input id="g-start" name="start" type="date" value="${x.start}" required></div><div><label for="g-deadline">Até</label><input id="g-deadline" name="deadline" type="date" value="${x.deadline}" required></div></div>
    <p class="muted" id="g-hint" style="margin-top:8px"></p>
    ${g && g.entries.length ? `<p class="section-title">Registros</p><div>${[...g.entries].sort((a, b) => b.date.localeCompare(a.date)).map(e => `<div class="row between" style="padding:6px 0;border-bottom:1px solid #eee2d2"><span>${fmtDate(e.date)} · ${num(e.amount)} ${esc(x.unit)}</span><button type="button" class="ghost" data-delentry="${e.id}">Remover</button></div>`).join('')}</div>` : ''}
    <p class="error"></p>
    <div class="row" style="margin-top:14px"><button class="primary grow">Salvar</button><button type="button" data-close class="grow">Cancelar</button></div>
    ${g ? '<div class="row" style="margin-top:10px"><button type="button" class="danger grow" id="delgoal">Excluir meta</button></div>' : ''}`, fd => {
    const name = String(fd.get('name')).trim(), target = Number(fd.get('target')), start = fd.get('start'), deadline = fd.get('deadline'), hid = fd.get('habit') || null;
    if (!name) return 'Dê um nome à meta.';
    if (!(target > 0)) return 'O valor da meta precisa ser maior que zero.';
    if (!DATE.test(start) || !DATE.test(deadline) || deadline < start) return 'Confira as datas: o prazo precisa ser depois do início.';
    const data = { name, emoji: String(fd.get('emoji')).trim() || '🎯', target, unit: String(fd.get('unit')).trim() || 'vezes', start, deadline, habit: hid && habit(hid) ? hid : null };
    commit(s => { if (g) Object.assign(s.goals.find(z => z.id === g.id), data); else s.goals.push({ id: uid(), entries: [], ...data }); });
  });
  const hint = () => { const h = habit($('g-habit').value); $('g-hint').textContent = h ? (h.kind === 'check' ? `Cada dia em que você marcar "${h.name}" soma 1.` : `Soma as ${h.unit} registradas em "${h.name}".`) : 'Você registra o avanço na aba Metas, com o botão "+ Registrar".'; if (h && !g && $('g-unit').value === 'vezes' && h.kind === 'count') $('g-unit').value = h.unit; };
  $('g-habit').onchange = hint; hint();
  f.querySelectorAll('[data-delentry]').forEach(b => b.onclick = () => { commit(s => { const z = s.goals.find(q => q.id === g.id); z.entries = z.entries.filter(e => e.id !== b.dataset.delentry); }); b.parentElement.remove(); });
  if (g) $('delgoal').onclick = () => { if (confirm(`Excluir a meta "${g.name}"?`)) { commit(s => { s.goals = s.goals.filter(z => z.id !== g.id); }); modal.close(); } };
}

function entryForm(g) {
  openModal(`<h2>${esc(g.emoji + ' ' + g.name)}</h2><p class="muted" style="margin-top:4px">${num(goalProgress(g))} de ${num(g.target)} ${esc(g.unit)}</p>
    <div class="grid2"><div><label for="e-amount">Quanto avançou</label><input id="e-amount" name="amount" type="number" step="any" value="1" required></div><div><label for="e-date">Quando</label><input id="e-date" name="date" type="date" value="${today()}" max="${today()}" required></div></div>
    <p class="error"></p><div class="row" style="margin-top:14px"><button class="primary grow">Registrar</button><button type="button" data-close class="grow">Cancelar</button></div>`, fd => {
    const amount = Number(fd.get('amount')), date = fd.get('date');
    if (!amount || !isFinite(amount)) return 'Informe um valor.';
    if (!DATE.test(date)) return 'Data inválida.';
    commit(s => { s.goals.find(z => z.id === g.id).entries.push({ id: uid(), date, amount }); });
  });
}

/* ---------- backup ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `degrau-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importData(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!valid(data)) { alert('Esse arquivo não é um backup válido do Degrau. Nada foi alterado.'); return; }
    if (!confirm(`Restaurar ${data.habits.length} hábitos e ${data.goals.length} metas? Os dados atuais serão substituídos.`)) return;
    commit(s => { Object.keys(s).forEach(k => delete s[k]); Object.assign(s, structuredClone(data)); });
  } catch { alert('Não consegui ler esse arquivo. Nada foi alterado.'); }
  finally { const i = $('importfile'); if (i) i.value = ''; }
}

/* ---------- início ---------- */
// Se o app ficou aberto de um dia para o outro, volta para o dia de hoje ao reabrir
let lastToday = today();
document.addEventListener('visibilitychange', () => { if (document.hidden || !user) return; loadExternal(); const t = today(); if (t !== lastToday) { if (day === lastToday) day = t; lastToday = t; if (!modal.open) render(); } });
(async () => {
  if (!sb) { $('login').hidden = false; $('loginmsg').textContent = 'Não foi possível carregar o Supabase. Confira sua conexão.'; return; }
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') setTimeout(askNewPassword, 300);
    if ((ev === 'SIGNED_IN' || ev === 'PASSWORD_RECOVERY') && session?.user && !user) load(session.user);
  });
  const { data } = await sb.auth.getSession();
  if (data.session?.user) await load(data.session.user); else $('login').hidden = false;
})();
