// nutrition — a food diary on your pod. Food data from Open Food Facts (open,
// crowd-sourced, free, keyless, CORS) — search + barcode. Your diary, goals and
// custom foods live privately on YOUR pod (/private/nutrition/), not a closed
// silo. Per-day file <date>.jsonld; goals.jsonld. Calories + macros vs goal.

const appEl = document.getElementById('app')
const NUT = new URL('../../../private/nutrition/', location.href)
const authFetch = (url, opts) => ((window.xlogin && window.xlogin.authFetch) || fetch)(url, opts)
const loggedIn = () => !!(window.xlogin && window.xlogin.id)
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const r0 = (n) => Math.round(n || 0)
const r1 = (n) => Math.round((n || 0) * 10) / 10

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack']
const pad2 = (n) => String(n).padStart(2, '0')
const ds = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const today = ds(new Date())
let DATE = today
let DAY = { entries: [] }
let GOAL = { kcal: 2000, protein: 120, carbs: 250, fat: 65 }

// --- pod I/O ---
async function loadDoc(url, fallback) { try { const r = await authFetch(url, { headers: { Accept: 'application/ld+json' } }); if (r.ok) return await r.json() } catch { /* none */ } return fallback }
async function saveDoc(url, doc) {
  const put = () => authFetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/ld+json' }, body: JSON.stringify(doc, null, 2) })
  let r = await put()
  if (!r.ok && (r.status === 404 || r.status === 409)) { await authFetch(NUT, { method: 'PUT', headers: { 'Content-Type': 'text/turtle' }, body: '' }).catch(() => {}); r = await put() }
  if (!r.ok) throw new Error('save ' + r.status)
}
const dayUrl = () => new URL(DATE + '.jsonld', NUT).href
const goalUrl = () => new URL('goals.jsonld', NUT).href
async function loadDay() {
  const g = await loadDoc(goalUrl(), null); if (g && g.kcal) GOAL = { kcal: g.kcal, protein: g.protein, carbs: g.carbs, fat: g.fat }
  const d = await loadDoc(dayUrl(), null); DAY = (d && Array.isArray(d.entries)) ? { entries: d.entries } : { entries: [] }
}
async function saveDay() { await saveDoc(dayUrl(), { '@context': { schema: 'https://schema.org/' }, '@id': '#this', '@type': 'schema:Dataset', date: DATE, entries: DAY.entries }) }
async function saveGoal() { await saveDoc(goalUrl(), { '@context': { schema: 'https://schema.org/' }, '@id': '#this', ...GOAL }) }

// --- Open Food Facts ---
const kcalOf = (nut) => nut['energy-kcal_100g'] != null ? +nut['energy-kcal_100g'] : (nut['energy-kj_100g'] != null ? +nut['energy-kj_100g'] / 4.184 : 0)
function fromOFF(p) {
  const n = p.nutriments || {}
  return { name: [p.product_name, p.brands ? '(' + p.brands.split(',')[0] + ')' : ''].filter(Boolean).join(' ') || 'Food', code: p.code, per100: { kcal: kcalOf(n), protein: +n.proteins_100g || 0, carbs: +n.carbohydrates_100g || 0, fat: +n.fat_100g || 0 } }
}
async function searchFood(q) {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,brands,nutriments`)
    if (!r.ok) return []
    return ((await r.json()).products || []).map(fromOFF).filter((f) => f.per100.kcal)
  } catch { return [] }
}
async function lookupBarcode(code) {
  try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,brands,nutriments`); if (!r.ok) return null; const d = await r.json(); return d.status === 1 ? fromOFF(d.product) : null } catch { return null }
}

// --- state helpers ---
const totals = () => DAY.entries.reduce((t, e) => ({ kcal: t.kcal + (+e.kcal || 0), protein: t.protein + (+e.protein || 0), carbs: t.carbs + (+e.carbs || 0), fat: t.fat + (+e.fat || 0) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
function toast(m) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t) } t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2000) }
const fmtDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) }

async function render() {
  if (!loggedIn()) { appEl.innerHTML = '<h1>Nutrition</h1><div class="signin-note">Sign in (login pill, bottom-right) to keep a food diary on your pod.</div>'; return }
  appEl.innerHTML = '<p class="sub muted">Loading…</p>'
  await loadDay()
  paint()
}

function bar(label, val, goal, unit) {
  const pct = goal ? Math.min(100, Math.round(val / goal * 100)) : 0
  return `<div class="macro"><div class="macro-h"><span>${label}</span><span>${r0(val)}<small>/${r0(goal)}${unit}</small></span></div><div class="track"><div class="fill" style="width:${pct}%"></div></div></div>`
}

function paint() {
  const t = totals()
  appEl.innerHTML = `
    <div class="dnav"><button class="prev">‹</button><span class="date">${DATE === today ? 'Today' : fmtDate(DATE)}</span><button class="next">›</button></div>
    <div class="summary card">
      <div class="kcal"><span class="kbig">${r0(t.kcal)}</span><span class="kgoal">/ ${r0(GOAL.kcal)} kcal</span><button class="goal-edit ghost" title="Edit goals">⚙</button></div>
      ${bar('Protein', t.protein, GOAL.protein, 'g')}${bar('Carbs', t.carbs, GOAL.carbs, 'g')}${bar('Fat', t.fat, GOAL.fat, 'g')}
    </div>
    ${MEALS.map((m) => {
      const items = DAY.entries.filter((e) => e.meal === m)
      const mk = items.reduce((s, e) => s + (+e.kcal || 0), 0)
      return `<div class="meal"><div class="meal-h"><span class="meal-n">${m}</span><span class="meal-k">${r0(mk)} kcal</span><button class="add" data-m="${m}">+</button></div>
        ${items.map((e) => `<div class="entry" data-id="${e.id}"><span class="e-name">${esc(e.name)}</span><span class="e-amt">${e.grams ? r0(e.grams) + 'g · ' : ''}${r0(e.kcal)}</span><button class="e-x" data-id="${e.id}">×</button></div>`).join('') || '<div class="empty">—</div>'}</div>`
    }).join('')}`
  appEl.querySelector('.prev').onclick = () => shiftDay(-1)
  appEl.querySelector('.next').onclick = () => shiftDay(1)
  appEl.querySelector('.goal-edit').onclick = editGoals
  appEl.querySelectorAll('.add').forEach((b) => { b.onclick = () => addFlow(b.dataset.m) })
  appEl.querySelectorAll('.e-x').forEach((b) => { b.onclick = async () => { DAY.entries = DAY.entries.filter((e) => e.id !== b.dataset.id); await saveDay(); paint() } })
}

function shiftDay(n) { const [y, m, d] = DATE.split('-').map(Number); DATE = ds(new Date(y, m - 1, d + n)); render() }

async function editGoals() {
  const k = prompt('Daily calorie goal (kcal)', GOAL.kcal); if (k == null) return
  GOAL.kcal = +k || GOAL.kcal
  GOAL.protein = +prompt('Protein goal (g)', GOAL.protein) || GOAL.protein
  GOAL.carbs = +prompt('Carbs goal (g)', GOAL.carbs) || GOAL.carbs
  GOAL.fat = +prompt('Fat goal (g)', GOAL.fat) || GOAL.fat
  try { await saveGoal(); paint() } catch (e) { toast(String(e.message || e)) }
}

async function addEntry(meal, food, grams) {
  const f = grams / 100
  DAY.entries.push({ id: 'e' + Date.now() + Math.random().toString(36).slice(2, 5), meal, name: food.name, grams, code: food.code,
    kcal: r0(food.per100.kcal * f), protein: r1(food.per100.protein * f), carbs: r1(food.per100.carbs * f), fat: r1(food.per100.fat * f) })
  try { await saveDay(); paint() } catch (e) { toast(String(e.message || e)) }
}

function addFlow(meal) {
  const ov = document.createElement('div'); ov.className = 'add-ov'
  const hasBC = 'BarcodeDetector' in window
  ov.innerHTML = `<div class="add-md">
    <div class="add-h"><b>Add to ${meal}</b><button class="add-close ghost">✕</button></div>
    <div class="add-row"><input class="add-q" placeholder="Search foods (Open Food Facts)…">${hasBC ? '<button class="add-bc" title="Scan barcode">▣</button>' : ''}</div>
    <div class="add-results"></div>
    <button class="add-manual ghost">Quick add (name + kcal)</button>
  </div>`
  document.body.appendChild(ov)
  const close = () => ov.remove()
  ov.onclick = (e) => { if (e.target === ov) close() }
  ov.querySelector('.add-close').onclick = close
  const q = ov.querySelector('.add-q'), res = ov.querySelector('.add-results')
  let tmr = null
  q.oninput = () => { clearTimeout(tmr); const v = q.value.trim(); if (v.length < 2) { res.innerHTML = ''; return } res.innerHTML = '<div class="muted" style="padding:8px">Searching…</div>'; tmr = setTimeout(async () => showResults(res, meal, await searchFood(v), close), 400) }
  ov.querySelector('.add-manual').onclick = async () => {
    const name = prompt('Food name'); if (!name) return
    const kcal = +prompt('Calories (kcal)', '100'); if (!kcal) return
    close(); await addEntry(meal, { name, per100: { kcal, protein: 0, carbs: 0, fat: 0 } }, 100)
  }
  const bc = ov.querySelector('.add-bc'); if (bc) bc.onclick = () => scanBarcode(meal, close)
  q.focus()
}

function showResults(res, meal, foods, close) {
  if (!foods.length) { res.innerHTML = '<div class="muted" style="padding:8px">No matches.</div>'; return }
  res.innerHTML = ''
  foods.forEach((f) => {
    const row = document.createElement('button'); row.className = 'res'
    row.innerHTML = `<span class="res-n">${esc(f.name)}</span><span class="res-k">${r0(f.per100.kcal)} kcal/100g</span>`
    row.onclick = () => { const g = +prompt(`Grams of "${f.name}"?`, '100'); if (g > 0) { close(); addEntry(meal, f, g) } }
    res.appendChild(row)
  })
}

async function scanBarcode(meal, closeAdd) {
  const ov = document.createElement('div'); ov.className = 'bc-ov'
  ov.innerHTML = '<video class="bc-vid" playsinline></video><div class="bc-hint">Point at a barcode…</div><button class="bc-cancel">Cancel</button>'
  document.body.appendChild(ov)
  const video = ov.querySelector('.bc-vid')
  let stream, raf, stop = false
  const cleanup = () => { stop = true; if (raf) cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); ov.remove() }
  ov.querySelector('.bc-cancel').onclick = cleanup
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    video.srcObject = stream; await video.play()
    const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    const loop = async () => {
      if (stop) return
      try { const codes = await det.detect(video); if (codes.length) { const code = codes[0].rawValue; cleanup(); const f = await lookupBarcode(code); if (f) { closeAdd(); const g = +prompt(`Grams of "${f.name}"?`, '100'); if (g > 0) addEntry(meal, f, g) } else toast('Not found in Open Food Facts'); return } } catch { /* keep trying */ }
      raf = requestAnimationFrame(loop)
    }
    loop()
  } catch { toast('Camera unavailable'); cleanup() }
}

render()
document.addEventListener('xlogin', render)
document.addEventListener('xlogout', render)
