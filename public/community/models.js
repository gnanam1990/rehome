import { env, pipeline } from '/transformers.js'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
env.backends.onnx.wasm.wasmPaths = {
  mjs: location.origin + '/ort.mjs',
  wasm: location.origin + '/ort.wasm',
}
const cache = {}
async function model(task, name, revision, notify) {
  notify('Loading the model on this device…')
  if (!cache[name])
    cache[name] = pipeline(task, 'Xenova/' + name, {
      revision,
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (e) => {
        if (e.status === 'progress' && e.file.endsWith('.onnx') && e.total)
          notify('Downloading model · ' + Math.min(100, Math.round(e.progress)) + '%')
      },
    }).catch((err) => {
      delete cache[name]
      throw err
    })
  const session = await cache[name]
  notify('Comparing on this device…')
  return session
}

export async function identify(blob, notify) {
  const classify = await model(
    'zero-shot-image-classification',
    'clip-vit-base-patch32',
    '6b7c523703ae26e39be4b03774966f8571c7f523',
    notify,
  )
  const choices = [
    'armchair',
    'upholstered lounge chair',
    'dining chair',
    'office chair',
    'writing desk',
    'dining table',
    'sofa',
    'bed',
    'bookshelf',
    'lamp',
    'cabinet',
    'non-furniture object',
  ]
  const url = URL.createObjectURL(blob)
  try {
    const ranking = await classify(url, choices)
    const best = ranking.find((x) => x.label !== 'non-furniture object')
    return best.score < 0.14 || (ranking[0].score > 0.65 && ranking[0].label === 'non-furniture object')
      ? 'other'
      : {
          'upholstered lounge chair': 'chair',
          armchair: 'chair',
          'dining chair': 'chair',
          'office chair': 'chair',
          'writing desk': 'desk',
          'dining table': 'table',
          bookshelf: 'shelf',
          'non-furniture object': 'other',
        }[best.label] || best.label
  } finally {
    URL.revokeObjectURL(url)
  }
}

const help = [
  [
    'How do I donate furniture or upload a photo?',
    'Choose List furniture, upload a clear photo and enter the dimensions. Set the price to zero to donate it.',
  ],
  [
    'How can I volunteer or drive a delivery?',
    'Ask the donor or recipient for a private invitation. Open Volunteer and paste the code to see your assigned route.',
  ],
  [
    'How can I find furniture that fits my room and budget?',
    'Save a search with your city, category, available width and depth, currency and spending limit. You’ll see matches in My requests.',
  ],
  [
    'Where is my order, approval or pickup?',
    'Open My listings if you’re giving something away, or My requests if you’re collecting it. Once you both agree on a time, you can invite a driver.',
  ],
  [
    'What addresses are public? How do I protect my privacy?',
    'Your city is public. Your street address stays private. Do not include private details in photos or descriptions. Only the assigned volunteer sees both addresses.',
  ],
]
export async function ask(question, entries, jobs, notify) {
  const embed = await model(
    'feature-extraction',
    'all-MiniLM-L6-v2',
    '751bff37182d3f1213fa05d7196b954e230abad9',
    notify,
  )
  const query = question.toLowerCase()
  const active = jobs.filter((j) => !['complete', 'damaged', 'cancelled'].includes(j.phase))
  const options = [
    ...help.map(([key, reply]) => ({ key, reply })),
    ...active.map((j) => ({
      key: 'My ' + j.title + ' delivery pickup status ' + j.phase,
      reply: j.title + ' · ' + j.phase + (j.slot ? ' · ' + new Date(j.slot).toLocaleString() : ''),
    })),
  ]
  const free = /\b(free|donated|donation|no cost)\b/.test(query)
  const width = query.match(/(\d+)\s*cm\b/)
  const cap = query
    .replace(/\d+\s*cm\b/g, '')
    .match(/(?:up to|under|less than|max(?:imum)?)\s*([$€£₹]?)\s*(\d+(?:\.\d+)?)/)
  const currency = { $: 'USD', '€': 'EUR', '£': 'GBP', '₹': 'INR' }[cap?.[1]]
  const items = entries.filter(
    (p) =>
      (!free || !p.price) &&
      (!cap ||
        !p.price ||
        ((!currency || p.currency === currency) && p.price <= Number(cap[2]) * 100)) &&
      (!width || p.width <= Number(width[1])),
  )
  for (const p of items)
    options.push({
      key: [p.title, p.kind, p.condition, p.city, p.notes, p.price ? 'resale' : 'free'].join(' '),
      piece: p,
    })
  const strings = [question, ...options.map((o) => o.key.slice(0, 160))]
  const vectors = []
  for (let i = 0; i < strings.length; i += 6)
    vectors.push(
      ...(await embed(strings.slice(i, i + 6), { pooling: 'mean', normalize: true })).tolist(),
    )
  const q = vectors.shift()
  options.forEach((o, i) => {
    o.score = vectors[i].reduce((a, v, k) => a + v * q[k], 0)
  })
  options.sort((a, b) => b.score - a.score)
  const found = options.filter((o) => o.piece && o.score >= 0.22).slice(0, 4)
  const best = options[0]
  if (best.reply && best.score >= 0.43 && !cap && !width && !free)
    return { reply: best.reply, items: [] }
  return {
    reply: found.length
      ? 'Here’s what I found in the exchange. Check the measurements before you request a piece.'
      : 'No close match in the exchange. Try another category or save a search for later.',
    items: found.map((o) => o.piece),
  }
}

export async function wear(file, kind, notify) {
  const { inspect } = await import('/signals.js')
  const classify = await model(
    'zero-shot-image-classification',
    'clip-vit-base-patch32',
    '6b7c523703ae26e39be4b03774966f8571c7f523',
    notify,
  )
  return inspect(file, kind, classify)
}
