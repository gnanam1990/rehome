// Re-renders rebuild their markup with innerHTML or replaceChildren, which drops keyboard focus to the page.
// keepFocus remembers the focused control and, if it was rebuilt, puts focus on its new twin.
// aria-label tells apart same-text controls, such as one Report unavailable button per item.
const KEYS=['data-action','data-index','data-tab','data-filter','name','aria-label']

function describe(el){
 if(!el||el===document.body||el===document.documentElement)return null
 return {
   id:el.id,tag:el.tagName,text:el.textContent.trim(),
   attrs:KEYS.map(k=>[k,el.getAttribute(k)]).filter(([,v])=>v!==null),
   scope:el.parentElement?.closest('[id]')?.id??''
 }
}

function twin(d){
 if(d.id){const el=document.getElementById(d.id);if(el)return el}
 const root=(d.scope&&document.getElementById(d.scope))||document
 const same=[...root.querySelectorAll(d.tag)].filter(el=>d.attrs.every(([k,v])=>el.getAttribute(k)===v))
 return d.attrs.length?same.find(el=>el.textContent.trim()===d.text)??same[0]:same.find(el=>el.textContent.trim()===d.text)
}

export function keepFocus(draw){
 const before=describe(document.activeElement)
 draw()
 const now=document.activeElement
 if(!before||(now&&now!==document.body&&now.isConnected))return
 const el=twin(before)
 if(el&&!el.disabled)el.focus({preventScroll:true})
}
