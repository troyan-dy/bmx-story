import { AVENUES, BRANCHES, CITY, coast, CROSS, LOOKOUTS, SAND, beachEdge, ridge } from '../core/map.ts'
import { TAU, random } from '../core/math.ts'
import type { Point, Pose } from '../core/math.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { lineBetween, SPOTS } from '../core/routes.ts'
import type { Course } from '../core/routes.ts'

const gold='#ffd34c',ink='#0d2327',light='#f9fff3'
const range=1.9
const baseW=1470,baseH=1850,baseX=1010
type Ctx=CanvasRenderingContext2D
function street(c:Ctx,u:number,r:number,color:string) {
  c.beginPath()
  for(let z=-925;z<=925;z+=4)c.lineTo(coast(z)+u,z)
  c.lineWidth=r
  c.strokeStyle=color
  c.stroke()
}
function ribbon(c:Ctx,x:(z:number)=>number,color:string) {
  c.beginPath()
  c.moveTo(baseW,-925)
  for(let z=-925;z<=925;z+=4)c.lineTo(coast(z)+x(z),z)
  c.lineTo(baseW,925)
  c.fillStyle=color
  c.fill()
}

function atlas(world:Obstacles) {
  const bg=document.createElement('canvas')
  bg.width=baseW*range
  bg.height=baseH*range
  const c=bg.getContext('2d')!
  c.scale(range,range)
  c.translate(baseX,baseH*.5)
  c.fillStyle='#284d45'
  c.fillRect(-baseX,-925,baseW,baseH)
  ribbon(c,()=>CITY,'#344345')
  c.fillStyle='#485658'
  for(const item of world.footprints) {
    c.save()
    c.translate(item.x,item.z)
    c.rotate(-Math.atan2(item.s,item.c))
    c.fillRect(-item.w,-item.d,2*item.w,2*item.d)
    c.restore()
  }
  for(const [u,z] of [[-257,-64],[-352,448],[-68,-448]]){
    c.fillStyle='#37725b'
    c.fillRect(u-32+coast(z),z-51,64,102)
  }
  const grey='#86908c'
  for(const u of AVENUES)street(c,u,u===AVENUES[0]?21:10,grey)
  for(const z of CROSS){
    c.fillStyle=grey
    c.fillRect(CITY+coast(z),z-4.9,-CITY-13,9.8)
  }
  c.strokeStyle=grey
  c.lineWidth=11
  c.beginPath()
  for(let z=-844;z<=844;z+=2)c.lineTo(coast(z)+ridge(z),z)
  c.stroke()
  for(const z of BRANCHES){
    c.fillRect(ridge(z)+coast(z),z-4.9,CITY-ridge(z)+1,9.8)
  }
  street(c,AVENUES[0],1.7,'#405054')
  street(c,0,6,'#ed9377')
  ribbon(c,()=>3.1,'#76847f')
  ribbon(c,()=>SAND,'#b3a68a')
  ribbon(c,beachEdge,'#307584')
  ribbon(c,z=>beachEdge(z)+6,'#245f70')
  ribbon(c,z=>beachEdge(z)+19,'#174658')
  const rng=random(0xccfff)
  for(let j=0;j<1750;j++) {
    c.fillStyle='#4aaaba29'
    c.fillRect(rng(80,400)+coast(j-855),j-855,.84,rng(1,12))
  }
  c.fillStyle='#0a1c2186'
  c.fillRect(-baseX,-925,baseW,110)
  c.fillRect(-baseX,815,baseW,110)
  return bg
}

function riderIcon(c:Ctx,x:number,y:number,angle:number,r:number) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.lineWidth=3
  c.lineJoin='round'
  c.fillStyle=light
  c.strokeStyle=ink
  c.beginPath()
  c.moveTo(0,-r)
  c.lineTo(r*.73,r*.78)
  c.lineTo(0,r*.39)
  c.lineTo(-r*.73,r*.78)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}
const dot=(c:Ctx,x:number,y:number,r:number,fill:string,stroke=ink,width=1)=>{
  c.fillStyle=fill
  c.strokeStyle=stroke
  c.lineWidth=width
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  c.fill()
  c.stroke()
}

function mapLayer(c:Ctx,bg:HTMLCanvasElement,center:Point,angle:number,scale:number,course?:Course|null,idx=0) {
  const {width:w,height:h}=c.canvas
  c.fillStyle='#153341'
  c.fillRect(0,0,w,h)
  c.save()
  c.translate(w*.5,h*.5)
  c.scale(scale,scale)
  c.rotate(angle)
  c.translate(-center.x,-center.z)
  c.drawImage(bg,-baseX,-baseH/2,baseW,baseH)
  if(course?.gates.length) {
    const points=[course.start,...course.gates]
    c.beginPath()
    c.moveTo(points[idx].x,points[idx].z)
    for(let i=idx;i<points.length-1;i++) {
      for(const q of lineBetween(points[i],points[i+1]))c.lineTo(q.x,q.z)
    }
    c.lineJoin='round'
    c.strokeStyle=ink
    c.lineWidth=11/scale
    c.stroke()
    c.strokeStyle=gold
    c.lineWidth=6.9/scale
    c.stroke()
    for(let i=idx;i<course.gates.length;i++){
      const g=course.gates[i]
      dot(c,g.x,g.z,(i===idx?10:6)/scale,i===idx?gold:light,ink,2/scale)
    }
  }
  c.restore()
  const cos=Math.cos(angle)*scale,sin=Math.sin(angle)*scale
  return (p:Point)=>({x:w*.5+cos*(p.x-center.x)-sin*(p.z-center.z), y:h*.5+sin*(p.x-center.x)+cos*(p.z-center.z)})
}

export function mapView(world:Obstacles) {
  const bg=atlas(world)
  const mini=document.querySelector<HTMLCanvasElement>('#minimap')!.getContext('2d')!
  function hud(p:Pose,v:number,seen:boolean[],course:Course|null,gate:number) {
    const scale=3.12-Math.min(1.33,v*.068)
    const c=mini
    const toScreen=mapLayer(c,bg,p,-p.yaw,scale,course,gate)
    if(!course)LOOKOUTS.forEach((s,i)=>{
      const f=toScreen(s)
      dot(c,f.x,f.y,10,seen[i]?'#83e3c9':gold,ink,3)
    })
    riderIcon(c,192,192,0,25)
    const n=toScreen({x:p.x,z:p.z-159/scale})
    dot(c,n.x,n.y,19,ink,'#fdfaf2',2)
    c.font='900 23px Arial'
    c.textAlign='center'
    c.fillStyle='#fcfcf3'
    c.fillText('N',n.x,n.y+8)
  }
  function full(canvas:HTMLCanvasElement,p:Pose,seen:boolean[],course:Course|null,index:number,selected:number) {
    const portrait=canvas.clientWidth<canvas.clientHeight*.82
    const dpr=2
    const w=canvas.width=canvas.clientWidth*dpr,h=canvas.height=canvas.clientHeight*dpr
    const c=canvas.getContext('2d')!
    const scale=Math.min(portrait?w/1048:w/1790,portrait?h/1790:h/997)
    const a=portrait?0:Math.PI*.5
    const toScreen=mapLayer(c,bg,{x:-286,z:0},a,scale,course,index)
    c.fillStyle='#b9e7ea91'
    c.textAlign='center'
    c.save()
    const o=toScreen({x:159,z:0})
    c.translate(o.x,o.y)
    if(portrait)c.rotate(Math.PI*.5)
    c.font='italic 700 22px Arial'
    c.fillText('A T L Â N T I C O',0,0)
    c.restore()
    const coords=SPOTS.map(s=>toScreen(s.pose))
    coords.forEach(({x,y},i)=>{
      const active=i===selected
      dot(c,x,y,active?26:21,active?gold:ink,active?ink:light,3)
      c.font='900 25px Arial'
      c.fillStyle=active?ink:light
      c.fillText(''+(i+1),x,y+8)
    })
    LOOKOUTS.forEach((s,i)=>{
      const q=toScreen(s)
      dot(c,q.x,q.y,11,seen[i]?'#93ffda':gold,'#152c2c',3)
    })
    const spot=toScreen(p)
    if(coords.every(v=>Math.hypot(v.x-spot.x,v.y-spot.y)>37))riderIcon(c,spot.x,spot.y,p.yaw+a,23)
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect()
      const x=(e.clientX-r.left)*dpr,y=(e.clientY-r.top)*dpr
      let nearest=-1,distance=62
      coords.forEach((q,i)=>{
        const d=Math.hypot(x-q.x,y-q.y)
        if(d<distance) {nearest=i;distance=d}
      })
      if(nearest>=0)document.querySelector<HTMLButtonElement>('[data-op="spot-'+nearest+'"]')?.click()
    }
  }
  function preview(canvas:HTMLCanvasElement,course:Course){
    if(canvas.clientWidth===0||canvas.clientHeight===0)return
    const w=canvas.width=canvas.clientWidth*2,h=canvas.height=canvas.clientHeight*2
    const ctx=canvas.getContext('2d')!
    const points=[course.start,...course.gates]
    const theta=Math.abs(points[0].z-points.at(-1)!.z)>250 ? Math.PI/2 : 0
    const xs=points.map(p=>p.x), zs=points.map(p=>p.z)
    const center={x:(Math.min(...xs)+Math.max(...xs))*.5,z:(Math.min(...zs)+Math.max(...zs))*.5}
    const dx=Math.max(80,Math.max(...xs)-Math.min(...xs))
    const dz=Math.max(148,Math.max(...zs)-Math.min(...zs))
    const zoom=Math.min(w/((theta?dz:dx)+81),h/((theta?dx:dz)+87))
    const toScreen=mapLayer(ctx,bg,center,theta,zoom,course)
    const p=toScreen(course.start)
    riderIcon(ctx,p.x,p.y,course.start.yaw+theta,20)
  }
  return {hud,full,preview}
}
