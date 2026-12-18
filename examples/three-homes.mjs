import { planChain } from '../src/chain.mjs'

const homes = [
  { id: 'Lou', need: null, item: { id: 'wide-chair', width: 100, depth: 85 } },
  {
    id: 'Mira',
    need: { width: 115, depth: 88 },
    item: { id: 'reading-chair', width: 68, depth: 85 },
  },
  { id: 'Jo', need: { width: 70, depth: 88 }, item: null },
]

console.log(JSON.stringify(planChain(homes), null, 2))
