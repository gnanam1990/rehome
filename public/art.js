// Small isometric catalogue drawings. Geometry is illustrative, the measurements are authoritative.
const swatches={
 D1:['#b86640','#84432c','#70402c','#f3e3d6'], D2:['#e1ab6a','#b88148','#89502d','#f3ecdb'],
 D3:['#d9a264','#b67648','#965939','#e0eae4'], C1:['#c78c50','#875132','#673a27','#e4ebe1'],
 C2:['#7396ae','#416886','#2b4865','#e3ebee'], S1:['#668571','#456954','#274637','#dfeae3'],
 S2:['#d4a363','#b48147','#815731','#f2e6d7'], L1:['#de8941','#c26132','#a44424','#faeacd'],
 L2:['#7d9472','#55744b','#284c3f','#e3ead9']
}
const fallback={desk:'D1',chair:'C2',shelf:'S2',lamp:'L1'}
export function picture(item){
 const [top,front,side,bg]=swatches[item.id]||swatches[fallback[item.kind]]
 let drawing=''
 function coord(x,y,z){return [95+x*.9-z*.56,104+x*.22+z*.38-y]}
 function face(vertices,color){
   drawing+='<polygon fill="'+color+'" stroke="'+color+'" stroke-width=".6" stroke-linejoin="round" points="'+vertices.map(p=>coord(...p).join(',')).join(' ')+'"/>'
 }
 function box(x,y,z,w,h,d,a=top,b=front,c=side){
   const X=x+w,Y=y+h,Z=z+d
   face([[x,y,z],[x,y,Z],[x,Y,Z],[x,Y,z]],c)
   face([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],b)
   face([[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]],a)
 }
 function book(x,y,z,w,h,d,color){box(x,y,z,w,h,d,color,color,'#71523d')}
 if(item.kind==='desk'){
   for(const z of [-21,17])for(const x of [52,-57])box(x,0,z,4,55,4)
   box(-58,44,-21,116,12,42)
   for(const x of [-57,1]){
     box(x,45,21,55,10,1,top,top,side)
     book(x+24,49,22,9,2,2,'#573622')
   }
   box(-62,56,-25,124,5,50)
   book(-42,61,-7,25,3,17,'#254e40')
   book(-44,64,-6,25,2,17,'#fff3c7')
   box(32,61,-10,9,11,9,'#f9ede1','#efcd98','#d3a670')
   for(let k=0;k<3;k++)book(33+3*k,72,-7,1,6+k,1,['#af4b29','#343434','#fff8d8'][k])
 }else if(item.kind==='chair'){
   for(const z of [-18,15])for(const x of [18,-22])box(x,0,z,4,z<0?81:39,4)
   for(const x of [-13,-6,1,8,15])box(x,39,-17,2,38,2)
   box(-22,76,-19,44,8,5)
   box(-24,36,-21,48,6,44)
 }else if(item.kind==='shelf'){
   const h=item.height>100?82:51,w=h>55?66:92
   box(-w/2,0,-15,w,h,2,side,side,side)
   box(w/2-4,0,-15,4,h,30)
   for(let y=0;y<h-4;y+=26){
     box(-w/2,y,-15,w,4,30)
     if(y+23<h){
       const colors=['#f7de9b','#bf5e42','#f9eed3','#8ca6b7','#d4a477']
       colors.forEach((c,j)=>book(-w/2+10+j*5,y+4,-6,4,13+(j*5+y)%8,15,c))
       box(w/2-24,y+4,-5,15,11,14,'#f8ebce','#ddc592','#b79762')
     }
   }
   box(-w/2,0,-15,4,h,30)
   box(-w/2-1,h,-16,w+2,4,32)
 }else{
   drawing+='<ellipse cx="95" cy="104" rx="22" ry="7" fill="'+side+'"/><ellipse cx="95" cy="101" rx="22" ry="7" fill="'+front+'"/><path d="M95 101V47" stroke="#855c36" stroke-width="5"/><ellipse cx="95" cy="62" rx="32" ry="9" fill="#fff3ce"/><path d="M63 62a32 32 0 0 1 64 0Q95 74 63 62" fill="'+front+'"/><path d="M65 62Q70 29 96 31Q75 42 76 65" fill="'+top+'"/><circle cx="95" cy="30" r="4" fill="'+side+'"/><path d="M114 66v14" stroke="#86562c"/><circle cx="114" cy="80" r="2" fill="#835537"/>'
 }
 return '<div class="art" style="--tint:'+bg+'"><svg viewBox="0 0 190 135" aria-hidden="true"><ellipse cx="95" cy="105" rx="'+(item.kind==='desk'?71:44)+'" ry="12" transform="rotate(9 95 105)" fill="#442b1617"/>'+drawing+'</svg></div>'
}

export function streetMap(homes,trips,index){
 const ink=['#155444','#b95130','#3f64a0','#7c548f']
 const xy=h=>[310+h.x*50,225-h.y*45]
 const byId=id=>homes.find(h=>h.id===id)
 const depot={x:0,y:0}
 let roads='',buildings='',lines='',labels=''
 for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
   const [x,y]=xy({x:i,y:j})
   const green=(i*11+j*7)%9===2
   buildings+='<rect x="'+(x-44)+'" y="'+(y-39)+'" width="38" height="33" rx="5" fill="'+(green?'#c7dbc1':'#e3dfd3')+'"/>'
   if(!green)buildings+='<path d="M'+(x-38)+' '+(y-14)+'v-18h24" stroke="#efebe1" stroke-width="7" fill="none"/>'
 }
 for(let i=0;i<11;i++)roads+='<path d="M'+(60+i*50)+' 0v450" stroke="#fffaf2" stroke-width="8"/>'
 for(let i=0;i<9;i++)roads+='<path d="M0 '+(45+i*45)+'h620" stroke="#fffaf2" stroke-width="8"/>'
 trips.forEach((t,i)=>{
   if(i===index)return
   lines+=path(t,i,.21)
 })
 function path(t,i,opacity){
   let d='M310 225'
   for(const h of [...t.order.map(byId),depot]){
     const [x,y]=xy(h);d+=' H'+x+' V'+y
   }
   return '<path d="'+d+'" fill="none" stroke="'+ink[i%4]+'" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="'+opacity+'"/>'
 }
 const chosen=trips[index]
 if(chosen)lines+=path(chosen,index,1)
 for(const h of homes){
   const [x,y]=xy(h)
   const n=chosen?.order.indexOf(h.id)??-1
   const color=n<0?'#79817b':ink[index%4]
   labels+='<g transform="translate('+x+' '+y+')"><circle r="16" fill="'+color+'" stroke="#fff" stroke-width="3"/><text y="5" fill="white" font-size="15">'+(n<0?'·':n+1)+'</text><rect x="-47" y="-42" rx="7" width="94" height="23" fill="#fff"/><text y="-26" font-size="13" fill="#173b32">'+h.name.slice(0,11).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</text></g>'
 }
 return '<svg viewBox="0 0 620 450" role="img" aria-label="Oak Park delivery grid. Stop order is listed below." style="background:#efede4">'+buildings+roads+lines+'<g text-anchor="middle" font-weight="bold">'+labels+'<rect x="276" y="210" width="68" height="30" rx="9" fill="#163f38"/><text x="310" y="230" fill="white" font-size="14">Depot</text></g></svg>'
}
