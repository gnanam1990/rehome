function validate(rows,max){
  if(!Array.isArray(rows)||rows.length>max)throw Error('Out of range')
  const ids=new Set()
  for(const {id,width,depth} of rows){
    if(typeof id!=='string'||!id.trim()||ids.has(id))throw Error('Invalid ID')
    if(![width,depth].every(n=>Number.isSafeInteger(n)&&n>0&&n<=10000))throw Error('Invalid size')
    ids.add(id)
  }
  return ids
}

const fits=(home,item)=>item.width<=home.width&&item.depth<=home.depth
export function solve(homes,items,locked=[]){
  const keys=validate(homes,7)
  validate(items,8)
  if(!homes.length||!Array.isArray(locked)||new Set(locked).size!==locked.length||
     locked.some(id=>!keys.has(id)))throw Error('Invalid households')
  const owned=new Set()
  for(const home of homes){
    if(home.current===null)continue
    const item=items.find(d=>d.id===home.current)
    if(!item||owned.has(item.id)||!fits(home,item))throw Error('Invalid ownership')
    owned.add(item.id)
  }
  const memo=new Map()
  function visit(i,mask){
    if(i===homes.length)return {allocation:[],served:0,swaps:0,slack:0}
    const key=i*256+mask
    if(memo.has(key))return memo.get(key)
    const home=homes[i]
    let best=null
    for(let j=0;j<=items.length;j++){
      const d=items[j],id=d?.id??null
      if(locked.includes(home.id)&&id!==home.current)continue
      if(d?((mask&(1<<j))||!fits(home,d)):home.current!==null)continue
      const tail=visit(i+1,d?mask|(1<<j):mask)
      if(!tail)continue
      const next={allocation:[id,...tail.allocation],served:tail.served+Number(!!d),
        swaps:tail.swaps+Number(home.current!==null&&home.current!==id),
        slack:tail.slack+(d?home.width-d.width:0)}
      if(!best||next.served>best.served||
          (next.served===best.served&&(next.swaps<best.swaps||
          (next.swaps===best.swaps&&next.slack<best.slack))))best=next
    }
    memo.set(key,best)
    return best
  }
  return visit(0,0)
}
