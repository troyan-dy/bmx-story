import * as T from 'three'
import { print } from '../gfx/assets.ts'
import { batch, box, grid, hoop, hose, loft, node, oval, part, pbr, tube, vec } from '../gfx/shape.ts'
import type { Mat, Section } from '../gfx/shape.ts'
import { clamp, random, TAU } from '../core/math.ts'

const nylon = pbr(0x171e29,.91)
const stitching = pbr(0x343d49,.84)
const black = pbr(0x11151a,.58)
const shell = pbr(0x24292d,.29,.26)
const sole = pbr(0xc3b89c,.81)
const cotton = pbr(0xf2eee1,.98)
const hair = pbr(0x1e1511,.94)
const laces = pbr(0xdddbc9,.9)
const shoe = pbr(0xe4ddcd,.7)
const logo = pbr(0xffbf22,.47)
const lenses = pbr(0x16292e,.095,.8)

export const KITS = [
  {name:'Carioca',top:'#ffbc16',ink:'#073c35', edge:'#fff0af', frame:0x00a29c},
  {name:'Maré',top:'#0877ba',ink:'#fffdf0',edge:'#102a4b',frame:0xe9871e},
  {name:'Pitanga',top:'#f24939',ink:'#241933',edge:'#ffc58b',frame:0xffcc34},
  {name:'Noite',top:'#1d2330',ink:'#fff5da',edge:'#de694d',frame:0xdee3eb},
]

function fabric() {
  const t = print(256,256,(c,w,h)=>{
    const rng = random(52)
    c.fillStyle='#777'
    c.fillRect(0,0,w,h)
    for (let j=0;j<h;j+=3) for(let i=0;i<w;i+=3) {
      c.fillStyle='rgba(255,255,255,'+rng(.3,.85)+')'
      c.fillRect(i+(j%2),j,1.3,1.7)
      c.fillStyle='rgba(0,0,0,'+rng(.3,.65)+')'
      c.fillRect(i+1+(j%2),j+1,1.3,1.5)
    }
  },true)
  t.colorSpace=T.NoColorSpace
  t.repeat.set(3.5,2)
  return t
}

function clothMap(id:number) {
  const kit=KITS[id]
  return print(1536,768,(c,w,h)=>{
    c.fillStyle=kit.top
    c.fillRect(0,0,w,h)
    const rng=random(842)
    for(let i=0;i<36;i++) {
      c.beginPath()
      for(let x=0;x<=w;x+=4) {
        const y = i*21 + 10*Math.sin(x*TAU/143+i*.26)+13*Math.cos(x*TAU/239)
        if (!x) c.moveTo(x,y)
        else c.lineTo(x,y)
      }
      c.lineWidth=rng(2,7)
      c.globalAlpha=.07
      c.strokeStyle=kit.edge
      c.stroke()
    }
    c.globalAlpha=1
    for(const x of [w*.25,w*.75]) {
      c.fillStyle=kit.ink
      c.fillRect(x-21,0,42,h)
      c.fillStyle=kit.edge
      c.fillRect(x-24,0,4,h)
      c.fillRect(x+22,0,4,h)
    }
    c.fillStyle=kit.ink
    c.fillRect(0,h-27,w,12)
    c.fillRect(0,h-8,w,5)
    c.textAlign='center'
    c.lineJoin='round'
    c.save()
    c.translate(w*.5,0)
    // An athletic number with a double keyline, aligned to the back UV seam.
    c.font='900 60px Arial'
    c.fillText('O R L A',0,211)
    c.font='900 321px Arial'
    c.scale(.88,1)
    c.lineWidth=19
    c.strokeStyle=kit.ink
    c.strokeText('21',0,492)
    c.lineWidth=11
    c.strokeStyle=kit.top
    c.strokeText('21',0,492)
    c.fillText('21',0,492)
    c.font='bold 24px Arial'
    c.fillText('R I O   D E   J A N E I R O',0,555)
    c.restore()
    c.font='italic 900 48px Arial'
    c.fillText('ORLA',w-145,221)
    c.fillStyle=kit.ink
    c.beginPath()
    c.moveTo(150,178);c.lineTo(198,190);c.lineTo(191,245);c.lineTo(150,271)
    c.lineTo(109,245);c.lineTo(102,190);c.closePath()
    c.fill()
    c.fillStyle=kit.top
    c.font='900 47px Arial'
    c.fillText('21',150,234)
    for(let i=0;i<30000;i++) {
      c.fillStyle=i%2?'#ffffff0d':'#140e160f'
      c.fillRect(rng(0,w),rng(0,h),1.2,1.2)
    }
    for (let i=0;i<9;i++) {
      const x=rng(0,w)
      const grad=c.createLinearGradient(x-28,0,x+28,0)
      grad.addColorStop(0,'#00000000')
      grad.addColorStop(.4,'#35210015')
      grad.addColorStop(.6,'#ffffff0c')
      grad.addColorStop(1,'#ffffff00')
      c.fillStyle=grad
      c.fillRect(x-30,0,60,h)
    }
  })
}

function wrinkled(p:T.Vector3,t:number,v:number) {
  const creases = .004*Math.cos(8*t+3*v) + .0021*Math.sin(16*t-2*v) +
    .008*Math.cos(30*v+4*Math.sin(t*2+v)+1.4*Math.cos(6*t))*(1-v)
  const k = .45+.55*Math.abs(Math.sin(t))
  p.x += k*creases*Math.sin(t)
  p.z += k*creases*Math.cos(t)
  p.y += .005*Math.sin(t*4+v*1.5)*Math.max(0,1-v*1.4)
}

export function top(parent:T.Group) {
  const g = node(parent)
  const bump = fabric()
  const material = pbr(0xffffff,.91,0,{map:clothMap(0),bumpMap:bump,bumpScale:.00115,side:T.DoubleSide})
  const sleeveMat = pbr(KITS[0].top,.91,0,{bumpMap:bump,bumpScale:.00115,side:T.DoubleSide})
  const trim = pbr(KITS[0].ink,.81)
  const shape: Section[] = [
    [.013,.107,.079,0],[.044,.114,.091,0],[.067,.133,.107,0],
    [.077,.146,.114,-.01],[.086,.164,.128,-.016],[.11,.151,.126,-.012],
    [.18,.149,.124,-.01],[.235,.159,.119,-.012],[.306,.178,.128,-.005],
    [.375,.192,.133,.001],[.412,.2,.13,.004],[.45,.214,.12,0],
    [.477,.219,.108,-.005],[.501,.211,.098,-.008],[.524,.182,.091,-.008],
    [.539,.142,.082,-.006],[.552,.086,.073,.001],[.554,.073,.064,.004]
  ]
  const cloth=loft(shape,80,4,(p,t,v)=>{
    wrinkled(p,t,v)
    p.y += Math.min(0,Math.cos(t))*.023*clamp(1-v*4)
  })
  part(g,cloth,material)
  part(g,loft([[.542,.087,.078,.002],[.554,.084,.073,.002],[.562,.075,.069,.004],[.559,.064,.061,.004]],48),trim)
  function sleeve() {
    const s = node(parent)
    part(s,loft([[-.182,.078,.079],[-.173,.079,.08],[-.145,.077,.081],[-.087,.078,.085],[-.012,.084,.09],
      [.03,.079,.08],[.057,.06,.062],[.073,.028,.03],[.075,0,0]],36,3,wrinkled),sleeveMat)
    part(s,loft([[-.185,.08,.082],[-.183,.085,.087],[-.171,.085,.087],[-.168,.078,.079]],36),trim)
    return batch(s)
  }
  const sleeves = [sleeve(),sleeve()]
  function setKit(id:number) {
    material.map?.dispose()
    material.map=clothMap(id)
    sleeveMat.color.set(KITS[id].top)
    trim.color.set(KITS[id].ink)
  }
  return {shirt:g,sleeves,setKit}
}

export function shorts(parent:T.Group) {
  const g=node(parent)
  part(g,loft([[-.107,.12,.069,-.041],[-.083,.154,.105,-.035],[-.04,.166,.127,-.02],
    [.011,.168,.126,-.018],[.076,.152,.113,0],[.104,.13,.1,.005]],52,3,wrinkled),nylon)
  part(g,loft([[.04,.164,.124,-.014],[.062,.159,.121,-.011]],48),black)
  return g
}
export function thigh(parent:T.Group, s:number) {
  const g = node(parent)
  const parts:Section[] = [[-.327,.086,.094],[-.319,.088,.095],[-.284,.083,.093],[-.247,.084,.094],
    [-.168,.087,.104],[-.094,.088,.109],[-.035,.087,.113],[.025,.082,.107],[.066,.054,.084],[.074,.003,.003]]
  part(g,loft(parts,42,3,wrinkled),nylon)
  part(g,loft([[-.328,.088,.095],[-.32,.089,.096]],36),stitching)
  hose(g,[[s*.069,-.04,.051],[s*.078,-.127,.05],[s*.078,-.212,.042],[s*.077,-.29,.041]],.00125,stitching)
  box(g,[.011,.089,.104],black,[.083*s,-.202,-.002],.005)
  box(g,[.013,.018,.112],nylon,[.085*s,-.164,-.002],.005)
  box(g,[.014,.008,.031],logo,[.0855*s,-.178,-.019])
  return batch(g)
}

export function sock(parent:T.Group) {
  const g=node(parent)
  part(g,loft([[-.012,.04,.044],[.049,.039,.043],[.108,.043,.05,-.004],[.14,.046,.054,-.006],
    [.175,.049,.059,-.009],[.182,.05,.058,-.009],[.183,.038,.045,-.009]],28,2),cotton)
  for(const [h,mat] of [[.142,black],[.158,logo]] as [number,Mat][]) {
    part(g,loft([[h,.049,.059,-.008],[h+.008,.05,.061,-.008]],28),mat)
  }
  return batch(g)
}

export function trainer(parent:T.Group,s:number) {
  const g=node(parent)
  const shoeShape = (height:number,width:number,depth:number,offset:number,mat:Mat, y:number) => {
    const m=oval(g,[width,height,depth],mat,[0,y,offset],26)
    m.rotation.x=-.044
  }
  shoeShape(.034,.06,.148,.061,sole,-.069)
  shoeShape(.031,.062,.148,.061,cotton,-.057)
  shoeShape(.05,.057,.127,.064,shoe,-.032)
  shoeShape(.052,.055,.082,.005,shoe,-.008)
  shoeShape(.041,.059,.074,.119,shoe,-.042)
  shoeShape(.025,.055,.064,-.002,nylon,.026)
  for(let i=0;i<6;i++) {
    const z=.042+i*.012
    tube(g,[-.031,.036-.006*i,z],[.031,.033-.006*i,z+.006],.0037,laces,.0035,6)
  }
  hose(g,[[s*.05,-.02,-.023],[s*.057,-.04,.023],[s*.058,-.024,.083],[s*.052,-.02,.119]],.006,black)
  box(g,[.055,.044,.009],nylon,[0,-.015,-.07],.004)
  box(g,[.044,.014,.011],logo,[0,-.017,-.071],.004)
  return batch(g)
}

export function glove(parent:T.Group,side:number) {
  const g=node(parent)
  oval(g,[.051,.032,.06],nylon,[0,.027,-.015])
  tube(g,[0,.039,-.04],[0,.049,-.083],.041,black,.038,18)
  tube(g,[0,.048,-.077],[0,.051,-.087],.04,stitching,.039,18)
  for(let i=0;i<4;i++) {
    const x=(i-1.6)*.021*side
    hose(g,[[x,.03,.004],[x,.028,.026],[x,.011,.036],[x,-.017,.026],[x,-.024,.004]],.0118,leatherFinger(i),12)
    box(g,[.013,.011,.027],stitching,[x,.04,.012],.005)
  }
  hose(g,[[-.032*side,.019,-.041],[-.043*side,-.004,-.027],[-.034*side,-.024,-.006],[-.017*side,-.023,.017]],.014,black)
  box(g,[.039,.006,.009],logo,[0,.059,-.023],.002)
  return batch(g)
}
function leatherFinger(i:number) { return i%2 ? black : nylon }

export function helmet(parent:T.Group) {
  const g=node(parent)
  oval(g,[.092,.089,.107],hair,[0,.055,-.012])
  const rng=random(912)
  for(let i=0;i<104;i++) {
    const t=rng(.31,TAU-.31)
    const h=rng(-.004,.074)
    if (Math.cos(t)>.05 && h<.052 || Math.cos(t)>.64) continue
    const r=rng(.005,.012)
    oval(g,[r,r*1.26,r],hair,[Math.sin(t)*.083,h,Math.cos(t)*.098-.009],7)
  }
  // Multi-piece EPS liner, hard shell ribs, rear dial, straps and polarised glasses.
  oval(g,[.111,.095,.15],black,[0,.085,.003])
  for(let i=-3;i<=3;i++) {
    const center=i*.413
    const rib=grid(10,26,(u,v)=>{
      const a=center+(u-.5)*(.305+.098*Math.cos(v*TAU*1.8))
      const b=-1.945+3.46*v
      const offset=1-.075*Math.pow(2*u-1,4)
      return vec(.116*offset*Math.sin(a),.084+.106*offset*Math.cos(a)*Math.cos(b),.004+.159*offset*Math.cos(a)*Math.sin(b))
    },false,true)
    part(g,rib,shell)
  }
  for(const k of [-1,1]) {
    const x=k*.084
    hose(g,[[x,.061,.048],[x*.96,-.004,.03],[x*.77,-.064,.028],[x*.33,-.105,.056],[0,-.107,.061]],.005,black)
    hose(g,[[x,.05,-.066],[x*1.03,-.007,-.027],[x*.77,-.064,.028]],.0055,black)
    const lens=oval(g,[.044,.026,.014],lenses,[k*.037,.035,.109])
    lens.rotation.y=k*.34
    hose(g,[[0,.046,.128],[x*.65,.05,.118],[x,.044,.086],[x,.029,-.004]],.0048,black)
    tube(g,[x*.94,.092,-.088],[x*.71,.081,-.125],.0046,logo)
  }
  hoop(g,.018,.006,black,[0,.015,-.11],20).rotation.y=0
  box(g,[.057,.017,.014],stitching,[0,.046,-.131],.005)
  box(g,[.033,.008,.015],logo,[0,.046,-.134],.004)
  return batch(g)
}
