import { planLoads } from '/van.js'
import { orderStops, km } from '/roads.js'
export async function map(box, entries, select) {
  const L = await import('/leaflet.js')
  if (!box.isConnected) return
  const pins = entries.filter((p) => p.area)
  if (!pins.length) {
    box.textContent = 'No one has shared a neighbourhood pin for these listings.'
    return
  }
  const view = L.map(box, { scrollWheelZoom: false })
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(view)
  const bounds = []
  for (const item of pins) {
    const pos = [item.area.lat, item.area.lon]
    const el = document.createElement('span')
    el.textContent = item.title
    L.circleMarker(pos, { color: '#163980', fillColor: '#5585eb', fillOpacity: 0.8, radius: 9 })
      .addTo(view)
      .bindTooltip(el)
      .on('click', () => select(item.id))
    bounds.push(pos)
  }
  view.fitBounds(bounds, { maxZoom: 13, padding: [20, 20] })
  return () => view.remove()
}
export async function preview(box, p) {
  const T = await import('/three.module.js')
  if (!box.isConnected) return
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  const w = box.clientWidth,
    h = 212
  renderer.setSize(w, h)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  box.append(renderer.domElement)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(35, w / h, 0.05, 12000)
  const shape = new T.BoxGeometry(p.width, p.height, p.depth)
  const mesh = new T.Mesh(shape, new T.MeshStandardMaterial({ color: 0x4262a2, roughness: 0.75 }))
  mesh.add(new T.LineSegments(new T.EdgesGeometry(shape), new T.LineBasicMaterial({ color: 0xd8e3ff })))
  scene.add(mesh, new T.HemisphereLight(0xffffff, 0x928f85, 1.55))
  const light = new T.DirectionalLight(0xfffbee, 2)
  light.position.set(2, 4, 3)
  scene.add(light)
  const size = Math.max(p.width, p.height, p.depth)
  const grid = new T.GridHelper(size * 2, 12, 0x999999, 0x888888)
  grid.position.y = -p.height / 2
  scene.add(grid)
  const rotate = () => {
    const a = (Number(document.querySelector('#angle').value) * Math.PI) / 180
    cam.position.set(Math.sin(a) * size * 2.7, size * 1.45, Math.cos(a) * size * 2.7)
    cam.lookAt(0, 0, 0)
    renderer.render(scene, cam)
  }
  document.querySelector('#angle').oninput = rotate
  rotate()
  return () => {
    scene.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
    renderer.dispose()
  }
}
const coordinates = (s) => {
  const m = s?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
  return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2] } : null
}
export function plan(jobs, v, esc) {
  const result = planLoads(jobs, v),
    lookup = (id) => jobs.find((j) => j.id === id)
  let html = result.rejected
    .map((x) => '<p>' + esc(lookup(x.id).title) + ' · ' + esc(x.reason) + '</p>')
    .join('')
  result.trips.forEach(({ ids, kg }, index) => {
    const list = ids.map(lookup)
    const destinations = list.map((j) => ({ ...coordinates(j.destination), address: j.destination }))
    const start = coordinates(list.at(-1).pickup)
    const canOrder = start && destinations.every((p) => p.lat != null)
    const drops = canOrder ? orderStops(start, destinations) : destinations
    const stops = [...list.map((j) => j.pickup), ...drops.map((j) => j.address)]
    html +=
      '<section class="trip"><h3>Trip ' +
      (index + 1) +
      ' · ' +
      kg +
      ' kg</h3><p>' +
      list.map((j) => esc(j.title)).join(', ') +
      '</p><ol>' +
      stops
        .map((s, i) => '<li>' + (i < list.length ? 'Collect at ' : 'Deliver to ') + esc(s) + '</li>')
        .join('') +
      '</ol><small>' +
      (canOrder
        ? 'Drop-offs ordered by approximate distance.'
        : 'Stops follow pickup times. Enter coordinates as meeting points to optimise drop-offs.') +
      '</small>'
    for (let i = 0; i < stops.length - 1; i += 4) {
      const part = stops.slice(i, i + 5)
      const params = new URLSearchParams({
        api: '1',
        origin: part[0],
        destination: part.at(-1),
        travelmode: 'driving',
      })
      if (part.length > 2) params.set('waypoints', part.slice(1, -1).join('|'))
      html +=
        '<a class="inline" target="_blank" rel="noreferrer" href="https://www.google.com/maps/dir/?' +
        esc(params.toString()) +
        '">Google Maps · stops ' +
        (i + 1) +
        '–' +
        (i + part.length) +
        ' ↗</a>'
    }
    html += '</section>'
  })
  return html || '<p>Join a delivery to plan a trip.</p>'
}
