const $ = (s) => document.querySelector(s)
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const money = (p) =>
  p.price
    ? new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: p.currency,
        maximumFractionDigits: 2,
      }).format(p.price / 100)
    : 'Free'
const button = (cmd, label, id = '', cls = 'outline') =>
  '<button type="button" data-do="' +
  cmd +
  '" data-id="' +
  id +
  '" class="' +
  cls +
  '">' +
  label +
  '</button>'
const input = (name, label, value = '', type = 'text', extra = '') =>
  '<label>' +
  label +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  ' required></label>'
const options = (a, x) =>
  a
    .map(
      (v) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (v === x ? 'selected' : '') +
        '>' +
        esc(cap(v)) +
        '</option>',
    )
    .join('')
const select = (name, label, values, x) =>
  '<label>' + label + '<select name="' + name + '">' + options(values, x) + '</select></label>'
const kinds = ['chair', 'desk', 'table', 'sofa', 'bed', 'shelf', 'lamp', 'cabinet', 'other']
const currencies = [
  'USD',
  'INR',
  'GBP',
  'EUR',
  'CAD',
  'AUD',
  'SGD',
  'JPY',
  'NZD',
  'CHF',
  'ZAR',
  'AED',
  'BRL',
  'MXN',
]
const icons = {
  chair: 'M5 13V6q0-3 3-3h8q3 0 3 3v7M4 13h16v4H4zm2 4-1 4m13-4 1 4',
  desk: 'M2 7h20v4H2zm2 4v10m16-10v10m-7-10v5h7',
  table: 'M2 8h20v3H2zm5 3L4 21m13-10 3 10',
  sofa: 'M5 11V8q0-3 3-3h8q3 0 3 3v3M6 14h12v-3h4v7H2v-7h4zM5 18v2m14-2v2',
  bed: 'M2 5v15m20-9v9M2 12h20v4H2m2-4V8h6v4',
  shelf: 'M5 3h14v18H5zM5 9h14M5 15h14M8 5v4m8 3v3',
  lamp: 'M8 3h8l4 10H4zM12 13v8m-5 0h10',
  cabinet: 'M4 3h16v17H4zM12 3v17m-3-9v2m6-2v2',
  other: 'm3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 15a9 9 0 1 1-11-11A9 9 0 0 0 20 15Z',
}
const icon = (k) =>
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6"><path d="' +
  icons[k] +
  '"/></svg>'
const panel = $('#panel')
let state = { entries: [] },
  city = '',
  page = 0,
  filter = '',
  term = '',
  pending,
  scope = 0,
  lastRequest = 0
const view = () =>
  ['giving', 'receiving', 'volunteer'].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'market'
const setTheme = (mode) => {
  document.documentElement.dataset.theme = mode
  $('#mode').innerHTML = icon(mode === 'dark' ? 'sun' : 'moon')
  $('#mode').setAttribute('aria-label', 'Switch to ' + (mode === 'dark' ? 'light' : 'dark') + ' mode')
}
setTheme(
  localStorage.getItem('rehome.theme') ||
    (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'),
)
$('#mode').onclick = () => {
  const mode = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  setTheme(mode)
  localStorage.setItem('rehome.theme', mode)
}
function popup(name, html) {
  scope++
  $('#heading').textContent = name
  $('#error').textContent = ''
  $('#inside').innerHTML = html
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}
panel.onclose = () => {
  scope++
  $('#inside').replaceChildren()
}
const say = (s) => {
  $('#status').textContent = s
}
const fail = (e) => {
  if (panel.open) $('#error').textContent = e.message
  else say(e.message)
}
async function api(path, data) {
  const res = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Rehome': '1' },
          body: JSON.stringify(data),
        }
      : {},
  )
  const body = await res.json()
  if (!res.ok) throw Error(body.error || 'Unable to load. Try again.')
  return body
}
async function refresh() {
  const seq = ++lastRequest
  try {
    const r = await api('board?city=' + encodeURIComponent(city) + '&page=' + page)
    if (seq !== lastRequest) return
    state = r
    render()
  } catch {
    $('#browse').innerHTML =
      '<h2>Cannot reach the exchange</h2><p>Check your connection and try again.</p>' +
      button('reload', 'Try again')
  }
}
function empty(title, info, action = '') {
  return '<div class="empty"><h3>' + title + '</h3><p>' + info + '</p>' + action + '</div>'
}
function listing(p, mine = false) {
  const cmd = mine ? 'edit' : 'detail'
  return (
    '<article class="piece ' +
    p.kind +
    '"><button class="open" data-do="' +
    cmd +
    '" data-id="' +
    p.id +
    '"><div class="frame"><img loading="lazy" src="/photo/' +
    p.id +
    '" alt=""><span>↗</span></div><div class="row"><strong>' +
    esc(p.title) +
    '</strong><b>' +
    money(p) +
    '</b></div><p>' +
    esc(p.city) +
    ' · ' +
    p.width +
    ' × ' +
    p.depth +
    ' × ' +
    p.height +
    ' cm</p></button>' +
    (mine ? button('retire', 'Remove listing', p.id, 'link') : '') +
    '</article>'
  )
}
function results() {
  const filtered = state.entries.filter(
    (p) =>
      (filter === '' || p.kind === filter) &&
      [p.title, p.kind, p.city, p.notes].join(' ').toLowerCase().includes(term.toLowerCase().trim()),
  )
  $('#results').innerHTML = filtered.length
    ? '<div class="pieces">' + filtered.map((p) => listing(p, p.mine)).join('') + '</div>'
    : empty(
        city
          ? 'No listings in ' + esc(city) + ' yet.'
          : filter || term || page
            ? 'No matching pieces on this page.'
            : 'No furniture listed yet.',
        'Tell us what you need and how much room you have. We’ll check for a fit each time you visit.',
        button('need', 'Save a search') +
          (city || filter || term || page ? button('clear', 'Clear filters', '', 'link') : ''),
      )
}
function market() {
  $('#browse').innerHTML =
    '<div class="row marketHead"><h2>Available furniture</h2><form data-action="city" class="search"><input type="search" name="city" maxlength="64" placeholder="All cities" aria-label="City" value="' +
    esc(city) +
    '"><button>Find</button></form></div>' +
    '<div class="filters" role="group" aria-label="Category">' +
    ['', ...kinds]
      .map(
        (k) =>
          '<button data-do="filter" data-id="' +
          k +
          '" aria-pressed="' +
          (filter === k) +
          '">' +
          (k ? icon(k) + cap(k) : 'All pieces') +
          '</button>',
      )
      .join('') +
    '</div>' +
    '<input class="find" type="search" id="term" placeholder="Search names and descriptions" aria-label="Search this market page" value="' +
    esc(term) +
    '"><div id="results" aria-live="polite"></div>' +
    '<div class="row">' +
    (page ? button('prev', '← Previous') : '') +
    (state.more ? button('next', 'Next →') : '') +
    '</div>'
  results()
  $('#term').oninput = (e) => {
    term = e.target.value
    results()
  }
}
const actionNames = {
  expired: 'Reservation expired',
  request: 'Requested',
  offer: 'Pickup proposed',
  accept: 'Confirmed',
  invite: 'Invitation created',
  claim: 'Volunteer joined',
  pickup: 'Picked up',
  arrive: 'Dropped off',
  miss: 'Pickup missed',
  retry: 'Delivery delayed',
  damage: 'Damaged',
  cancel: 'Cancelled',
  confirm: 'Received',
}
function job(j) {
  const d = j.role === 'donor',
    r = j.role === 'recipient',
    v = j.role === 'volunteer',
    phase = j.phase
  const allowed = (...a) => a.includes(phase)
  const b = (cmd, label) => button(cmd, label, j.id)
  let controls = ''
  if (d && allowed('requested', 'missed')) controls += b('offer', 'Suggest a time')
  if (r && allowed('offered')) controls += b('accept', 'Accept pickup time')
  if (!v && allowed('ready')) controls += b('invite', 'Invite volunteer')
  if (v && allowed('assigned', 'moving')) {
    const from = encodeURIComponent(j.pickup),
      to = encodeURIComponent(j.destination)
    controls +=
      '<a class="solid" rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/dir/?api=1&origin=' +
      from +
      '&destination=' +
      to +
      '&travelmode=driving">Route in Google Maps ↗</a>'
    controls +=
      phase === 'assigned'
        ? b('pickup', 'Confirm pickup')
        : b('arrive', 'Confirm drop-off') + b('retry', 'Report delay')
  }
  if (r && allowed('arrived')) controls += b('confirm', 'Confirm receipt')
  if (allowed('assigned', 'ready', 'offered')) controls += b('miss', 'Reschedule')
  if (!v && allowed('requested', 'offered', 'ready', 'assigned', 'missed')) {
    if (d) controls += b('damage', 'Report damage')
    controls += b('cancel', 'Cancel handoff')
  }
  if (r && allowed('damaged', 'cancelled'))
    controls +=
      '<a class="inline" href="#browse">Browse replacements ↗</a>' + b('need', 'Find a replacement')
  return (
    '<article class="job"><div class="row"><div class="jobTitle">' +
    (allowed('cancelled', 'damaged') ? '' : '<img src="/photo/' + j.piece + '" alt="">') +
    '<div><h3>' +
    esc(j.title) +
    '</h3><p>' +
    esc(j.city) +
    ' · ' +
    j.width +
    ' × ' +
    j.depth +
    ' × ' +
    j.height +
    ' cm</p></div></div><strong>' +
    money(j) +
    '</strong></div><p class="phase">' +
    {
      requested: d ? 'Choose a pickup time' : 'Waiting for a pickup time',
      offered: r ? 'Does this time work for you?' : 'Waiting for the recipient',
      ready: 'Ready for a volunteer',
      assigned: 'Driver confirmed',
      moving: 'On the way',
      arrived: 'Waiting for receipt',
      complete: 'Received',
      cancelled: 'Cancelled',
      damaged: 'Unavailable due to damage',
      missed: 'A new time is needed',
    }[phase] +
    (j.slot && !allowed('complete', 'cancelled', 'damaged', 'missed')
      ? ' · ' + new Date(j.slot).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : '') +
    '</p>' +
    (j.pickup ? '<p>Pick up at ' + esc(j.pickup) + '</p>' : '') +
    (j.destination ? '<p>Deliver to ' + esc(j.destination) + '</p>' : '') +
    (j.note ? '<p>' + esc(j.note) + '</p>' : '') +
    '<div class="actions">' +
    controls +
    '</div><details><summary>Activity</summary>' +
    j.history
      .map(
        (x) => '<p>' + esc(actionNames[x.action]) + ' · ' + new Date(x.time).toLocaleString() + '</p>',
      )
      .join('') +
    '</details></article>'
  )
}
function workspace() {
  const role = view()
  const titles = { giving: 'My listings', receiving: 'My requests', volunteer: 'Deliveries' }
  const el = $('#browse')
  if (!state.user) {
    el.innerHTML = empty(
      titles[role],
      'Sign in to see requests, pickup times and delivery details.',
      button('auth', 'Sign in or join', '', 'solid'),
    )
    return
  }
  const giving = role === 'giving',
    getting = role === 'receiving'
  const jobs = state.jobs.filter(
    (j) => j.role === (giving ? 'donor' : getting ? 'recipient' : 'volunteer'),
  )
  const mine = state.mine.filter((p) => p.status === 'available')
  el.innerHTML =
    '<div class="row"><h1>' +
    titles[role] +
    '</h1>' +
    (giving
      ? button('list', 'List furniture ↗', '', 'solid')
      : getting
        ? button('need', 'Save a search', '', 'solid')
        : button('claim', 'Join with code', '', 'solid')) +
    '</div>' +
    '<div class="subnav">' +
    Object.entries(titles)
      .map(
        ([k, v]) =>
          '<a href="#' + k + '" ' + (k === role ? 'aria-current="page"' : '') + '>' + v + '</a>',
      )
      .join('') +
    button('reload', 'Refresh', '', 'link') +
    '</div>' +
    (jobs.length
      ? '<h2>Pickup and delivery</h2>' + jobs.map(job).join('')
      : empty(
          giving ? 'No requests yet.' : getting ? 'Nothing requested yet.' : 'No deliveries yet.',
          giving
            ? 'When a neighbour asks for your furniture, you can agree on a time here.'
            : getting
              ? 'Choose a piece on the exchange, then send a request.'
              : 'Ask the person giving or receiving the furniture for an invitation code.',
        )) +
    (giving && mine.length
      ? '<h2>Still available</h2><div class="pieces">' +
        mine.map((p) => listing(p, true)).join('') +
        '</div>'
      : '') +
    (getting && state.needs.length
      ? '<h2>Saved searches</h2>' +
        state.needs
          .map(
            (n) =>
              '<section class="need"><div class="row"><strong>' +
              cap(n.kind) +
              ' · ' +
              esc(n.city) +
              ' · ' +
              n.width +
              ' × ' +
              n.depth +
              ' cm · ' +
              money({ ...n, price: n.budget }) +
              '</strong>' +
              button('forget', 'Remove', n.id, 'link') +
              '</div><div class="pieces">' +
              n.matches.map((p) => listing(p)).join('') +
              '</div>' +
              (n.matches.length ? '' : '<p>No matches yet. Refresh to check again.</p>') +
              '</section>',
          )
          .join('')
      : '')
}
function render() {
  const marketPage = view() === 'market'
  $('#hero').hidden = !marketPage
  $('#session').textContent = state.user ? '@' + state.user.handle : 'Sign in'
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === '#' + (view() === 'receiving' ? 'giving' : view()))
      a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  })
  if (marketPage) market()
  else workspace()
}
window.addEventListener('hashchange', () => {
  say('')
  render()
  if (location.hash === '#browse') $('#browse').scrollIntoView()
  else window.scrollTo(0, 0)
  refresh()
})
const form = (act, content, submit, id = '') =>
  '<form data-action="' +
  act +
  '" data-id="' +
  id +
  '">' +
  content +
  '<button class="solid">' +
  submit +
  '</button></form>'
function auth(act = 'login') {
  const login = act === 'login',
    register = act === 'register'
  popup(
    login ? 'Sign in to Rehome' : register ? 'Join Rehome' : 'Reset password',
    form(
      act,
      input('handle', 'Username', '', 'text', 'autocomplete="username" minlength="3" maxlength="30"') +
        (register ? input('city', 'City', '', 'text', 'maxlength="64"') : '') +
        (act === 'recover' ? input('code', 'Recovery key', '', 'password', 'maxlength="64"') : '') +
        input(
          'password',
          login ? 'Password' : 'Password · at least 12 characters',
          '',
          'password',
          'minlength="12" maxlength="128" autocomplete="' +
            (login ? 'current-password' : 'new-password') +
            '"',
        ),
      login ? 'Sign in' : register ? 'Create account' : 'Reset password',
    ) +
      (login
        ? button('register', 'Create account', '', 'link') +
          button('recover', 'Forgot password?', '', 'link')
        : button('login', 'Sign in instead', '', 'link')),
  )
}
function piece(id) {
  return [
    ...state.entries,
    ...(state.mine || []),
    ...(state.needs || []).flatMap((n) => n.matches),
  ].find((p) => p.id === id)
}
function details(id) {
  const p = piece(id)
  if (!p) return
  popup(
    p.title,
    '<img class="detail" src="/photo/' +
      p.id +
      '" alt=""><div class="row"><strong>' +
      money(p) +
      '</strong>' +
      esc(p.city) +
      '</div><p>' +
      esc(p.condition) +
      ' · ' +
      p.width +
      ' × ' +
      p.depth +
      ' × ' +
      p.height +
      ' cm</p><p>' +
      esc(p.notes) +
      '</p><p>A request holds this piece until the donor replies. Any payment is handled separately.</p>' +
      button('request', 'Request this piece', id, 'solid') +
      button('report', 'Report listing', id, 'link'),
  )
}
function editor(p = {}, need = false) {
  const number = (key, label) => input(key, label, p[key], 'number', 'min="1" max="500"')
  const action = need ? 'need' : p.id ? 'edit' : 'publish'
  popup(
    need ? 'What would fit?' : p.id ? 'Edit listing' : 'List furniture',
    form(
      action,
      (need
        ? ''
        : '<label class="file">Furniture photo<input accept="image/png,image/jpeg,image/webp" type="file" name="image" ' +
          (p.id ? '' : 'required') +
          '></label><img id="preview" alt="Selected furniture" hidden>' +
          button('identify', 'Suggest a category', '', 'outline') +
          '<small>Photo suggestions run on this device. The first download is about 154 MB. Please measure the furniture yourself.</small><p id="analysis" role="status"></p>' +
          input('title', 'Listing title', p.title, 'text', 'maxlength="72" minlength="3"')) +
        '<div class="pair">' +
        select('kind', 'Category', kinds, p.kind) +
        input(
          'city',
          'City',
          p.city || city || state.user.city,
          'text',
          'minlength="2" maxlength="64"',
        ) +
        '</div>' +
        '<div class="pair">' +
        number('width', need ? 'Max width (cm)' : 'Width (cm)') +
        number('depth', need ? 'Max depth (cm)' : 'Depth (cm)') +
        '</div>' +
        (need
          ? ''
          : '<div class="pair">' +
            number('height', 'Height (cm)') +
            select(
              'condition',
              'Condition',
              ['Excellent', 'Good', 'Used', 'Needs repair'],
              p.condition,
            ) +
            '</div>') +
        '<div class="pair">' +
        input(
          'amount',
          need ? 'Max price' : 'Price (0 for free)',
          (p.price || 0) / 100,
          'number',
          'min="0" max="1000000" step="0.01"',
        ) +
        select('currency', 'Currency', currencies, p.currency) +
        '</div>' +
        (need
          ? '<p>Open My requests to see what fits your space and budget.</p>'
          : '<label>Condition notes<textarea name="notes" maxlength="450">' +
            esc(p.notes) +
            '</textarea></label><small>Your photo and description are public. Remove faces, labels, addresses and contact details.</small>'),
      need ? 'Save search' : p.id ? 'Save changes' : 'Publish listing',
      p.id,
    ),
  )
}
const prompts = {
  offer: ['Propose a pickup', 'Confirm time'],
  accept: ['Confirm the handoff', 'Accept pickup time'],
  claim: ['Join a handoff', 'Join delivery'],
  invite: ['Invite a volunteer', 'Generate private code'],
  miss: ['Reschedule pickup', 'Ask for a new time'],
  retry: ['Report a delay', 'Save delivery note'],
  report: ['Report this listing', 'Send report'],
  retire: ['Remove this listing?', 'Remove listing'],
  damage: ['Mark as damaged?', 'Mark as damaged'],
  cancel: ['Cancel this handoff?', 'Release this piece'],
  pickup: ['Collected this piece?', 'Yes, picked up'],
  arrive: ['Delivered to the address?', 'Confirm drop-off'],
  confirm: ['Did you receive this piece?', 'Confirm receipt'],
  request: ['Hold this piece?', 'Send request'],
  forget: ['Remove saved search?', 'Remove search'],
}
function confirmAction(cmd, id) {
  let body = ''
  if (cmd === 'offer' || cmd === 'accept') {
    body =
      input(
        'address',
        cmd === 'offer' ? 'Pickup address' : 'Delivery address',
        '',
        'text',
        'minlength="6" maxlength="230" autocomplete="off"',
      ) +
      (cmd === 'offer'
        ? input('slot', 'Pickup date and time · your local time', '', 'datetime-local')
        : '') +
      '<p>Choose a public meeting point when possible. The volunteer invited by either party can see both addresses. Google Maps receives the route when opened.</p>'
  } else if (cmd === 'claim')
    body = input(
      'code',
      'Private invitation code',
      '',
      'text',
      'maxlength="64" minlength="64" autocomplete="off"',
    )
  else if (cmd === 'invite')
    body =
      '<p>Share this single-use code only with a trusted driver. They will see both addresses. A new code replaces the previous one.</p>'
  else if (cmd === 'request') {
    const p = piece(id)
    if (!p) {
      panel.close()
      say('This listing is no longer available.')
      return refresh()
    }
    body =
      '<p>' +
      esc(p.title) +
      ' · ' +
      money(p) +
      ' · ' +
      esc(p.city) +
      '</p><p>The owner has 24 hours to suggest a pickup time. You can cancel until the driver collects the piece.</p>'
  } else if (['miss', 'retry', 'report'].includes(cmd))
    body = input(
      cmd === 'report' ? 'reason' : 'note',
      'Reason · no personal information',
      '',
      'text',
      'minlength="4" maxlength="150"',
    )
  else if (cmd === 'damage')
    body =
      '<p>This removes the listing and cancels pickup. The recipient will see why it’s no longer available.</p>'
  popup(prompts[cmd][0], form(cmd, body, prompts[cmd][1], id))
}
function keyScreen(name, description, key) {
  popup(
    name,
    '<p>' +
      description +
      '</p><textarea readonly aria-label="Private code" id="code">' +
      key +
      '</textarea>' +
      button('copy', 'Copy code') +
      button('continue', 'Done', '', 'solid'),
  )
}
function askScreen() {
  popup(
    'Ask Rehome',
    form(
      'ask',
      input(
        'question',
        'What would you like to know?',
        '',
        'text',
        'maxlength="300" placeholder="Any free desks under 120 cm?"',
      ) +
        '<small>Ask about furniture on this page or a pickup. Your question stays on this device. First use downloads about 23 MB.</small>',
      'Ask',
    ) + '<div id="answer" aria-live="polite"></div>',
  )
}
let previewURL
panel.addEventListener('close', () => {
  if (previewURL) URL.revokeObjectURL(previewURL)
})
panel.addEventListener('change', (e) => {
  if (e.target.name !== 'image') return
  if (previewURL) URL.revokeObjectURL(previewURL)
  const file = e.target.files[0]
  $('#preview').hidden = true
  $('#analysis').textContent = ''
  if (!file) return
  if (file.size > 12000000) {
    e.target.value = ''
    return fail(Error('Choose a photo smaller than 12 MB.'))
  }
  previewURL = URL.createObjectURL(file)
  $('#preview').src = previewURL
  $('#preview').hidden = false
})
async function pack(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1440 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  const c = canvas.getContext('2d')
  c.fillStyle = 'white'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return canvas.toDataURL('image/jpeg', 0.84)
}
async function runAI(cmd, question) {
  const current = scope,
    target = cmd === 'ask' ? $('#answer') : $('#analysis')
  const show = (s) => {
    if (scope === current) target.textContent = s
  }
  const file = panel.querySelector('[name="image"]')?.files[0]
  if (cmd === 'identify' && !file) return fail(Error('Add a photo first.'))
  const btn = panel.querySelector(cmd === 'ask' ? 'form button.solid' : '[data-do=identify]')
  btn.disabled = true
  show('Loading…')
  $('#error').textContent = ''
  try {
    const models = await import('/models.js')
    if (cmd === 'ask') {
      const answer = await models.ask(question, state.entries, state.jobs || [], show)
      if (current === scope)
        target.innerHTML =
          '<p>' +
          esc(answer.reply) +
          '</p>' +
          answer.items.map((p) => button('detail', esc(p.title) + ' · ' + money(p), p.id)).join('')
    } else {
      const kind = await models.identify(file, show)
      if (current !== scope || file !== panel.querySelector('[name="image"]').files[0]) return
      if (kind === 'other') show('No clear match. Choose a category manually.')
      else {
        panel.querySelector('[name="kind"]').value = kind
        show('Suggested category · ' + cap(kind) + '. Check before publishing.')
      }
    }
  } catch {
    show(
      'The local model could not load. Check your connection and available memory, or continue manually.',
    )
  } finally {
    btn.disabled = false
  }
}
function proceed() {
  const next = pending
  pending = null
  if (next) doAction(...next)
  else panel.close()
}
async function doAction(cmd, id = '', node) {
  $('#error').textContent = ''
  switch (cmd) {
    case 'close':
      panel.close()
      return
    case 'auth':
      if (!state.user) {
        pending = null
        return auth()
      }
      return popup(
        '@' + state.user.handle,
        '<p>' + esc(state.user.city) + '</p>' + button('logout', 'Sign out'),
      )
    case 'register':
    case 'login':
    case 'recover':
      return auth(cmd)
    case 'logout':
      await api('account', { action: 'logout' })
      state = { entries: [] }
      pending = null
      panel.close()
      location.hash = 'market'
      render()
      return refresh()
    case 'continue':
      return proceed()
    case 'copy':
      await navigator.clipboard.writeText($('#code').value)
      node.textContent = 'Copied'
      return
    case 'how':
      return popup(
        'How it works',
        '<h3>List a piece or find one</h3><p>Add a photo, measurements and a city. Save a search with your space and budget to see what fits.</p><h3>Agree on a pickup</h3><p>An unanswered request holds the piece for 24 hours. The person offering the piece suggests a time. The person collecting it can accept or ask for another.</p><h3>Bring it home</h3><p>Invite a trusted volunteer with a private code. They open the route and record each stop. The recipient confirms arrival.</p>' +
          button('list', 'List furniture', '', 'solid'),
      )
    case 'privacy':
      return popup(
        'Privacy & safety',
        '<p>Listings are public. Include a city, not your home address. Photos are resized and metadata is stripped. Check the visible background before publishing.</p><p>Only the volunteer who claims a private code sees both meeting points. Addresses are cleared from the handoff after receipt, rescheduling or cancellation. History and listing details remain on file.</p><p>Rehome does not screen members, handle payments or guarantee transport. Use trusted drivers, meet in public and inspect the piece in person. Use Report listing to flag a concern.</p><p>The photo and search tools download models from Hugging Face. Opening a route shares the pickup and destination with Google Maps. A session cookie keeps you signed in for up to 14 days.</p><p><a href="/source-license.txt">Source Sans 3 font licence</a></p>',
      )
    case 'ask':
      return askScreen()
    case 'identify':
      return runAI('identify')
    case 'detail':
      return details(id)
    case 'filter':
      filter = id
      document
        .querySelectorAll('[data-do=filter]')
        .forEach((n) => n.setAttribute('aria-pressed', String(n === node)))
      return results()
    case 'prev':
    case 'next':
      page += cmd === 'next' ? 1 : -1
      await refresh()
      $('#browse').scrollIntoView()
      return
    case 'clear':
      term = filter = city = ''
      page = 0
      return refresh()
    case 'reload':
      say('')
      return refresh()
  }
  if (!state.user) {
    pending = [cmd, id]
    return auth()
  }
  if (cmd === 'list' || cmd === 'need' || cmd === 'edit')
    return editor(cmd === 'edit' ? piece(id) : {}, cmd === 'need')
  if (Object.hasOwn(prompts, cmd)) return confirmAction(cmd, id)
}
document.addEventListener('click', (e) => {
  const node = e.target.closest('[data-do]')
  if (!node) return
  e.preventDefault()
  doAction(node.dataset.do, node.dataset.id, node).catch(fail)
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target,
    act = f.dataset.action
  if (f.dataset.busy) return
  const b = Object.fromEntries(new FormData(f))
  const submit = f.querySelector('button.solid,button:not([type=button])')
  const version = scope
  $('#error').textContent = ''
  if (act === 'ask') return runAI('ask', b.question)
  if (act === 'city') {
    page = 0
    city = b.city.trim()
    return refresh()
  }
  f.dataset.busy = '1'
  submit.disabled = true
  try {
    if (['login', 'register', 'recover'].includes(act)) {
      const result = await api('account', { ...b, action: act })
      await refresh()
      if (version !== scope) return
      if (result.recovery)
        return keyScreen(
          'Save your recovery key',
          'Keep this private. You need it to reset your password. It is shown only once.',
          result.recovery,
        )
      return proceed()
    }
    if (b.image?.size) b.photo = await pack(b.image)
    delete b.image
    if (b.slot) b.slot = new Date(b.slot).toISOString()
    if ('amount' in b) b.amount = Math.round(Number(b.amount) * 100)
    for (const k of ['width', 'height', 'depth']) if (k in b) b[k] = Number(b[k])
    if (act === 'request') {
      const p = piece(f.dataset.id)
      if (!p) throw Error('Reload to check this listing.')
      b.price = p.price
      b.currency = p.currency
    }
    const changed = await api('change', { ...b, action: act, id: f.dataset.id })
    if (act === 'publish' || act === 'edit') location.hash = 'giving'
    if (act === 'need' || act === 'request') location.hash = 'receiving'
    await refresh()
    if (version !== scope) return
    if (changed.code)
      return keyScreen(
        'Volunteer invitation',
        'Only send this code to a trusted driver. It expires after one use or 24 hours.',
        changed.code,
      )
    panel.close()
    say(
      {
        publish: 'Listing published.',
        edit: 'Changes saved.',
        report: 'Report received.',
        need: 'Search saved.',
        request: 'Request sent. Check My requests for a pickup time.',
        forget: 'Search removed.',
        offer: 'Pickup time sent.',
        accept: 'Time confirmed. You can now invite a volunteer.',
        claim: 'Delivery added to your schedule.',
        retire: 'Listing removed.',
        damage: 'Listing removed due to damage.',
        cancel: 'Request cancelled.',
        pickup: 'Pickup recorded.',
        arrive: 'Drop-off recorded. The recipient can now confirm.',
        retry: 'Delay recorded.',
        confirm: 'Thanks for confirming.',
        miss: 'New pickup time requested.',
      }[act] || 'Updated.',
    )
  } catch (err) {
    if (scope === version) fail(err)
  } finally {
    delete f.dataset.busy
    submit.disabled = false
  }
})
refresh()
