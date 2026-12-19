import { catalog } from './catalog.js'
import { selectPieces, roomFit } from './match.js'
import { planLoads } from '/van.js'

const $ = (s) => document.querySelector(s)
const dialog = $('#panel')
const inside = $('#inside')
const lookup = (id) => catalog.find((p) => p.id === Number(id))
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const money = (p) =>
  p.price === 0
    ? 'Free'
    : new Intl.NumberFormat('en', {
        style: 'currency',
        currency: p.currency,
        maximumFractionDigits: 0,
      }).format(p.price)
const size = (p) => [p.width, p.depth, p.height].join(' × ') + ' cm'
const pic = (p) =>
  '<span class="photo grid' +
  Math.ceil(p.id / 9) +
  ' pos' +
  ((p.id - 1) % 9) +
  '" role="img" aria-label="' +
  esc(p.title) +
  '"></span>'
const stages = ['Pickup arranged', 'On the way', 'At the door', 'Received']
const vans = [
  { name: 'City car', width: 80, depth: 110, height: 78, kg: 70 },
  { name: 'Small van', width: 135, depth: 190, height: 145, kg: 350 },
  { name: 'Moving van', width: 220, depth: 320, height: 210, kg: 800 },
]
const storage = 'rehome.practice.1'
const saved = new Set()
const trips = new Map()
const filter = {}
let savedOnly = false,
  current = null,
  release = null,
  lastFocus,
  theme
try {
  theme = localStorage.getItem('rehome.theme')
  const data = JSON.parse(sessionStorage.getItem(storage) || '{}')
  for (const id of data.saved || []) if (lookup(id)?.id === id) saved.add(id)
  for (const t of data.trips || [])
    if (
      lookup(t?.id)?.id === t.id &&
      [0, 1].includes(t.slot) &&
      [0, 1, 2].includes(t.van) &&
      [0, 1, 2, 3].includes(t.stage)
    )
      trips.set(t.id, { id: t.id, slot: t.slot, van: t.van, stage: t.stage })
} catch {}
function persist() {
  try {
    sessionStorage.setItem(storage, JSON.stringify({ saved: [...saved], trips: [...trips.values()] }))
  } catch {}
}
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  $('#theme').setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' mode')
  $('#theme').innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">' +
    (dark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>'
      : '<path d="M20 15A9 9 0 019 4a9 9 0 1011 11z"/>') +
    '</svg>'
}
setTheme(theme ? theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches)
$('#theme').onclick = () => setTheme(document.documentElement.dataset.theme !== 'dark')
for (const city of [...new Set(catalog.map((p) => p.city))].sort())
  $('#place').add(new Option(city, city))
$('#cats').innerHTML = ['', ...new Set(catalog.map((p) => p.category))]
  .map((c) => '<button data-cat="' + esc(c) + '">' + esc(c || 'All pieces') + '</button>')
  .join('')
const fitLabel = {
  fits: 'Fits your space',
  rotate: 'Fits turned sideways',
  large: 'Too wide or deep',
  tall: 'Too tall',
  invalid: 'Check all three measurements',
}
function card(p) {
  const trip = trips.get(p.id)
  const line = trip
    ? stages[trip.stage]
    : filter.space
      ? fitLabel[roomFit(p, filter.space)]
      : p.windows[0]
  return (
    '<article class="tile"><button class="view" data-item="' +
    p.id +
    '">' +
    pic(p) +
    '<span class="meta"><b>' +
    esc(p.title) +
    '</b><strong>' +
    money(p) +
    '</strong></span><span class="sub">' +
    p.city +
    ' · ' +
    size(p) +
    '</span><span class="slot">' +
    line +
    '</span></button><button class="heart" aria-label="Save ' +
    esc(p.title) +
    '" aria-pressed="' +
    saved.has(p.id) +
    '" data-save="' +
    p.id +
    '"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21 3.7 13C-2 6 6 0 12 6c6-6 14 0 8.3 7Z"/></svg></button></article>'
  )
}
function render() {
  const list = selectPieces(catalog, filter).filter((p) => !savedOnly || saved.has(p.id))
  for (const b of document.querySelectorAll('[data-cat]'))
    b.setAttribute('aria-pressed', b.dataset.cat === (filter.category || ''))
  $('#free').setAttribute('aria-pressed', !!filter.free)
  $('#saved').setAttribute('aria-pressed', savedOnly)
  $('#saved').textContent = 'Saved (' + saved.size + ')'
  $('#room').textContent = filter.space ? size(filter.space) : 'Room size'
  $('#clear').hidden = !(Object.values(filter).some(Boolean) || savedOnly)
  $('#count').textContent = list.length + ' sample ' + (list.length === 1 ? 'piece' : 'pieces')
  $('#results').innerHTML = list.length
    ? list.map(card).join('')
    : '<div class="blank"><h2>' +
      (savedOnly && !saved.size ? 'No saved pieces yet' : 'No pieces match') +
      '</h2><p>' +
      (savedOnly && !saved.size
        ? 'Use the heart to keep a piece here.'
        : 'Try a wider space or a different city.') +
      '</p><button class="outline" id="all">Show all pieces</button></div>'
  $('#history').hidden = !trips.size
  $('#history').innerHTML = [...trips.values()]
    .reverse()
    .map(
      (t) =>
        '<button class="tripRow" data-item="' +
        t.id +
        '"><strong>' +
        lookup(t.id).title +
        '</strong><span>' +
        stages[t.stage] +
        ' ↗</span></button>',
    )
    .join('')
}
function clear() {
  for (const k of Object.keys(filter)) delete filter[k]
  savedOnly = false
  $('#place').value = $('#query').value = ''
  render()
}
$('#query').oninput = (e) => {
  filter.query = e.target.value
  render()
}
$('#place').onchange = (e) => {
  filter.city = e.target.value
  render()
}
$('#free').onclick = () => {
  filter.free = !filter.free
  render()
}
$('#saved').onclick = () => {
  savedOnly = !savedOnly
  render()
}
$('#clear').onclick = clear
$('#room').onclick = () => {
  current = null
  measure()
}
$('#reset').onclick = () =>
  show(
    'Reset demo?',
    '<p>Clear your saved pieces, filters and practice deliveries in this tab. Your live account stays unchanged.</p>' +
      act('resetAll', 'Clear demo') +
      act('close', 'Keep exploring', false),
  )
function dispose() {
  release?.()
  release = null
}
function show(title, html) {
  dispose()
  if (!dialog.open) lastFocus = document.activeElement
  $('#heading').textContent = title
  inside.innerHTML = html
  if (!dialog.open) dialog.showModal()
  $('#close').focus({ preventScroll: true })
  dialog.scrollTop = 0
}
$('#close').onclick = () => dialog.close()
dialog.onclose = () => {
  dispose()
  inside.replaceChildren()
  const target = lastFocus?.isConnected
    ? lastFocus
    : lastFocus?.dataset?.item
      ? document.querySelector('[data-item="' + lastFocus.dataset.item + '"]')
      : null
  ;(target || $('#query')).focus({ preventScroll: true })
}
function act(name, label, primary = true) {
  return (
    '<button type="button" data-act="' +
    name +
    '" class="' +
    (primary ? 'solid' : 'outline') +
    '">' +
    label +
    '</button>'
  )
}
function detail() {
  const p = current
  if (trips.has(p.id)) return progress()
  show(
    p.title,
    '<div class="product">' +
      pic(p) +
      '<div><strong>' +
      money(p) +
      '</strong><p>' +
      p.city +
      ' · ' +
      p.condition +
      '</p><p>' +
      size(p) +
      '<br>' +
      p.kg +
      ' kg</p></div></div><p>' +
      p.notes +
      '</p><p>Pickup · ' +
      p.windows.join(' or ') +
      '</p><p class="hint">Demo listing. No one will be contacted.</p><div class="actions">' +
      act('book', 'Try a pickup') +
      act('measure', 'Check room fit', false) +
      '</div>',
  )
}
function dims(space = {}) {
  return (
    '<div class="sizes">' +
    ['width', 'depth', 'height']
      .map(
        (k) =>
          '<label>' +
          k[0].toUpperCase() +
          k.slice(1) +
          ' (cm)<input required name="' +
          k +
          '" type="number" min="1" max="9999" value="' +
          (space[k] || '') +
          '"></label>',
      )
      .join('') +
    '</div>'
  )
}
async function measure() {
  const p = current
  show(
    p ? 'Will it fit?' : 'Match my space',
    (p
      ? '<p>' +
        p.title +
        ' · ' +
        size(p) +
        '</p><div id="model"></div><label id="angleLabel">Rotate the measured box<input type="range" id="angle" value="32" min="0" max="360"></label>'
      : '<p>Enter the usable space. We check both ways round.</p>') +
      '<form id="measure">' +
      dims(filter.space) +
      '<div class="actions"><button class="solid">' +
      (p ? 'Check fit' : 'Show matches') +
      '</button>' +
      (p ? act('detail', 'Back', false) : filter.space ? act('removeSpace', 'Remove size', false) : '') +
      '</div></form><div aria-live="polite" id="fit"></div>',
  )
  if (!p) return
  const box = $('#model')
  try {
    const { preview } = await import('/studio.js')
    if (box.isConnected) release = await preview(box, p)
  } catch {
    if (box.isConnected) {
      box.textContent = '3D preview unavailable. You can still check the measurements.'
      $('#angleLabel').hidden = true
    }
  }
}
function applySpace(s) {
  filter.space = s
  render()
  dialog.close()
}
function book() {
  const p = current
  show(
    'Plan a practice pickup',
    '<p>' +
      p.title +
      ' · ' +
      size(p) +
      ' · ' +
      p.kg +
      ' kg</p><form id="booking"><label>Sample pickup time<select name="slot">' +
      p.windows.map((w, i) => '<option value="' + i + '">' + w + '</option>').join('') +
      '</select></label><label>Vehicle<select name="van">' +
      vans
        .map((v, i) => '<option value="' + i + '">' + v.name + ' · ' + size(v) + '</option>')
        .join('') +
      '</select></label><p id="capacity" role="status"></p><div class="actions"><button class="solid">Schedule demo</button>' +
      act('detail', 'Back', false) +
      '</div></form>',
  )
  $('#booking').onchange = capacity
  capacity()
}
function capacity() {
  const van = vans[Number($('#booking').elements.van.value)]
  const fail = planLoads([{ ...current, slot: '2026-01-01T10:00:00Z' }], van).rejected[0]
  $('#capacity').textContent = fail
    ? 'This load is ' + fail.reason + '. Choose a larger vehicle.'
    : 'One trip · ' + current.kg + ' kg of ' + van.kg + ' kg payload'
  $('#booking .solid').disabled = !!fail
  return !fail
}
function progress() {
  const t = trips.get(current.id)
  show(
    'Practice delivery',
    '<div class="product">' +
      pic(current) +
      '<div><strong>' +
      current.title +
      '</strong><p>' +
      current.windows[t.slot] +
      '<br>' +
      vans[t.van].name +
      '</p></div></div><ol>' +
      stages
        .map(
          (s, i) =>
            '<li' +
            (i === t.stage ? ' aria-current="step"' : '') +
            '>' +
            (i < t.stage ? '✓ ' : '') +
            s +
            '</li>',
        )
        .join('') +
      '</ol><p class="hint">Simulation only. No driver or payment is involved.</p><div class="actions">' +
      (t.stage === 3
        ? act('close', 'Done')
        : act('advance', ['Simulate pickup', 'Simulate drop-off', 'Confirm receipt'][t.stage])) +
      act('release', t.stage === 3 ? 'Try again' : 'Cancel practice', false) +
      '</div>',
  )
}
dialog.onsubmit = (e) => {
  e.preventDefault()
  const f = e.target
  const values = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, Number(v)]))
  if (f.id === 'measure') {
    if (!current) return applySpace(values)
    const fit = roomFit(current, values)
    const fits = ['fits', 'rotate'].includes(fit)
    $('#fit').innerHTML =
      '<p><strong>' +
      fitLabel[fit] +
      '</strong> · Check doorways separately.</p>' +
      (fits ? act('book', 'Try a pickup') : act('matches', 'See pieces that fit'))
    $('#fit').scrollIntoView({ block: 'nearest' })
    f.oninput = () => $('#fit').replaceChildren()
  } else if (f.id === 'booking' && capacity()) {
    trips.set(current.id, { id: current.id, stage: 0, ...values })
    persist()
    render()
    progress()
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.id === 'all') {
    clear()
    $('#query').focus()
    return
  }
  const { item, save, cat, act: action } = b.dataset
  if (cat !== undefined) {
    filter.category = cat
    render()
    return
  }
  if (item) {
    current = lookup(item)
    detail()
    return
  }
  if (save) {
    const id = Number(save)
    if (saved.has(id)) saved.delete(id)
    else saved.add(id)
    persist()
    if (savedOnly) {
      render()
      ;(document.querySelector('[data-save]') || $('#saved')).focus({ preventScroll: true })
    } else {
      b.setAttribute('aria-pressed', saved.has(id))
      $('#saved').textContent = 'Saved (' + saved.size + ')'
    }
    return
  }
  switch (action) {
    case 'resetAll':
      trips.clear()
      saved.clear()
      persist()
      clear()
      dialog.close()
      break
    case 'measure':
      measure()
      break
    case 'removeSpace':
      applySpace(null)
      break
    case 'matches': {
      const s = Object.fromEntries([...new FormData($('#measure'))].map(([k, v]) => [k, Number(v)]))
      clear()
      applySpace(s)
      break
    }
    case 'book':
      book()
      break
    case 'advance': {
      const t = trips.get(current.id)
      if (t.stage < 3) t.stage++
      persist()
      render()
      progress()
      break
    }
    case 'release':
      trips.delete(current.id)
      persist()
      render()
      detail()
      break
    case 'detail':
      detail()
      break
    case 'close':
      dialog.close()
      break
  }
})
render()
