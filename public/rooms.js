import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// A room cutaway, modelled in metres. The opening between side units is measured in cm.
export function roomView(canvas,i){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-2,2,2,-2,.1,40)
 const room=new T.Group();scene.add(room)
 const colors=[0xadc7b8,0xe4ad88,0x9abacd]
 const dark=[0x305e50,0x98472c,0x395979][i]
 const pale=0xfff3d9,oak=0xd39861
 const materials=new Map()
 function form(p,g,c,x,y,z){
   if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.8}))
   const m=new T.Mesh(g,materials.get(c));m.position.set(x,y,z)
   m.castShadow=m.receiveShadow=true;p.add(m);return m
 }
 const box=(p,c,x,y,z,w,h,d,r)=>form(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
 const pot=(p,c,x,y,z,r,h,b=r)=>form(p,new T.CylinderGeometry(r,b,h,20),c,x,y,z)
 function orb(p,c,x,y,z,a,b,d){
   const m=form(p,new T.SphereGeometry(1,16,10),c,x,y,z);m.scale.set(a,b,d);return m
 }
 scene.add(new T.HemisphereLight(0xfff8ee,0xffe7c9,1.88))
 const sun=new T.DirectionalLight(0xfff8e8,2.21)
 sun.position.set(3,6,3);scene.add(sun)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.4,far:16})
 sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0003;sun.shadow.normalBias=.006;sun.shadow.radius=3
 function plant(p,x,y,z,s){
   pot(p,0xc66943,x,y+s*.12,z,s*.14,s*.24,s*.1)
   pot(p,0x563b28,x,y+s*.237,z,s*.129,.02)
   for(let n=0;n<9;n++){
     const k=n*2.4
     const radius=(n%3+1)*.05
     const leaf=orb(p,[0x354e32,0x487149,0x86a658][n%3],x+s*radius*Math.cos(k),y+s*(.44+.08*Math.sin(n*5)),z+s*radius*Math.sin(k),s*.072,s*.24,s*.047)
     leaf.rotation.order='YXZ';leaf.rotation.y=-k;leaf.rotation.z=-radius*6
   }
 }
 box(room,0xb88b5e,0,-.105,0,2.83,.19,2.1,.045)
 for(let n=0;n<12;n++)box(room,[0xf1ce99,0xe8bd87,0xf2c58b][n%3],0,0,-.96+n*.174,2.82,.024,.171)
 box(room,colors[i],0,1.04,-1,2.82,2.08,.105)
 box(room,0xefe6d4,-1.36,1.04,0,.105,2.08,2.1)
 box(room,pale,0,.07,-.93,2.66,.12,.06)
 box(room,pale,-1.29,.07,0,.05,.12,2)
 // Window and two views of the same neighbourhood.
 box(room,0xeff9fd,-1.295,1.27,-.05,.028,1.12,1.14)
 for(const z of [-.62,-.05,.52])box(room,pale,-1.27,1.27,z,.048,1.18,.045)
 for(const y of [.71,1.28,1.83])box(room,pale,-1.26,y,-.05,.07,.055,1.2)
 box(room,oak,-1.24,.68,-.05,.18,.04,1.26)
 for(const z of [-.75,.65])for(let k=0;k<4;k++)
   pot(room,0xfaf1d6,-1.205,1.18,z+k*.047,.037,1.42,.044)
 const clear=[1.4,1.2,1][i]
 for(const side of [-1,1]){
   const x=side*(clear/2+.18)
   const h=side===1?.6:.91
   box(room,0xe4bc89,x,h/2,-.65,.35,h,.5,.014)
   for(let n=0;n<3;n++){
     box(room,pale,x,h*(n+.5)/3,-.39,.328,h/3-.018,.03,.009)
     orb(room,0x704e33,x,h*(n+.5)/3,-.36,.024,.024,.024)
   }
   if(side===1)plant(room,x,h,-.63,.88)
   else for(let n=0;n<4;n++)box(room,[dark,0xc65b38,0xffebbc,0x597d7d][n],x-.115+n*.07,h+.134,-.62,.06,.26+.025*(n%2),.2)
 }
 box(room,dark,.08,.026,.36,1.58,.02,.97,.009)
 for(const n of [-1,1])for(let j=0;j<2;j++)box(room,0xf4ce96,.08+n*(.68+.045*j),.038,.36,.018,.005,.96)
 box(room,pale,0,1.53,-.922,.71,.68,.044)
 box(room,dark,0,1.53,-.894,.63,.6,.012)
 orb(room,0xffcf71,.077,1.59,-.881,.144,.144,.008)
 orb(room,colors[i],-.076,1.395,-.869,.224,.108,.009)
 box(room,pale,.82,1.48,-.847,.58,.043,.19)
 pot(room,dark,.89,1.59,-.84,.064,.19,.092)
 plant(room,.68,1.5,-.84,.41)
 plant(room,-1.04,.012,.73,1.08)
 const desk=new T.Group(); room.add(desk)
 let last='',angle=.55
 function build(item){
   while(desk.children.length){
     const child=desk.children[0];desk.remove(child);child.geometry.dispose()
   }
   if(!item)return
   const w=item.width/100,d=item.depth/100,z=-.89+d/2,c={L:0x985232,M:0xc58848,S:0xe3ba80}[item.id]
   box(desk,c,0,.749,z,w,.076,d,.016)
   box(desk,c,0,.66,z,w-.06,.12,d-.045,.014)
   for(const side of [-1,1]){
     box(desk,c,side*w*.233,.66,z+d/2-.015,w*.45,.095,.028,.009)
     orb(desk,0xf7d38e,side*w*.233,.66,z+d/2+.006,.015,.015,.014)
     for(const back of [-1,1])pot(desk,c,side*(w/2-.055),.32,z+back*(d/2-.055),.036,.62,.024)
   }
   const x=w*.31
   pot(desk,0x343b39,x,.8,z,.068,.025)
   pot(desk,0xd9a851,x,.94,z,.012,.28)
   pot(desk,0xffdfa1,x,1.055,z,.064,.116,.104)
   box(desk,dark,-w*.21,.801,z,.205,.027,.146,.008).rotation.y=.15
   box(desk,0xfff4de,-w*.21,.82,z,.195,.018,.135,.005).rotation.y=.15
   for(const side of [-1,1])for(const back of [-1,1])
     pot(desk,0x885233,.11+side*.16,.25,.1+back*.15,.023,.45,.017)
   box(desk,dark,.11,.47,.1,.45,.086,.43,.035)
   box(desk,dark,.11,.68,.284,.414,.383,.073,.035).rotation.x=.13
 }
 function draw(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false)
   const size=Math.max(3.75,3.88*h/w)/2
   Object.assign(camera,{top:size,bottom:-size,left:-size*w/h,right:size*w/h})
   camera.position.set(7*Math.sin(angle),5,7*Math.cos(angle));camera.lookAt(0,.92,0)
   camera.updateProjectionMatrix();renderer.render(scene,camera)
 }
 let start
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start={x:e.clientX,angle}}
 canvas.onpointermove=e=>{if(start){angle=Math.max(.06,Math.min(1.32,start.angle+(start.x-e.clientX)*.009));draw()}}
 canvas.onlostpointercapture=()=>start=null
 new ResizeObserver(draw).observe(canvas)
 return {show(item){
   const key=JSON.stringify(item??null)
   if(last!==key){last=key;build(item);draw()}
 }}
}
