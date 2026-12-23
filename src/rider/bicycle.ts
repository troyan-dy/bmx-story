import * as T from 'three'
import { TAU, clamp } from '../core/math.ts'
import { TIRE } from '../core/ride.ts'
import type { Ride } from '../core/ride.ts'
import { batch, box, grid, hoop, hose, node, oval, part, pbr, tube, vec } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { print } from '../gfx/assets.ts'

const rubber = pbr(0x161719,.89)
const tread = pbr(0x232324,.77)
const alloy = pbr(0x292f34,.32,.78)
const steel = pbr(0xbcc4cc,.26,.88)
const brushed = pbr(0x777776,.41,.76)
const brass = pbr(0xe4a544,.3,.64)
const tan = pbr(0x996c42,.72)
const piston = pbr(0x4d4441,.23,.73)
const leather = pbr(0x202126,.57)
const red = pbr(0xec3e1b,.2,.3,{emissive:0xff2e0d,emissiveIntensity:1.55})
const darkRed = pbr(0x9b1609,.3,.3)
export const CRANK = .169
export const REAR = -.46
export const FRONT = .666
export const AXLE = .329
export const GRIP = .314

function makeWheel(parent:T.Object3D,center:XYZ) {
  const g = node(parent,center)
  // The wheel rotates around the axle. Tyre lettering and staggered tread travel with it.
  hoop(g,.304,.031,rubber,[0,0,0],96,18)
  hoop(g,.272,.0095,alloy,[0,0,0],96)
  hoop(g,.264,.006,rubber,[0,0,0],96)
  for(const sign of [-1,1]) {
    const x = .027*sign
    const stripe = grid(96,5,(u,v)=>{
      const r = .291+.0145*v
      return vec(sign*(Math.sqrt(.031**2-(r-.304)**2)+.00045),r*Math.cos(u*TAU),r*Math.sin(u*TAU))
    },true,sign===1)
    part(g,stripe,tan)
    hoop(g,.277,.0015,steel,[x*.26,0,0],72,5)
    hoop(g,.023,.005,alloy,[x*1.35,0,0],24)
  }
  for (let i=0;i<36;i++) {
    const a=TAU*i/36, s=i%2===0 ? -1 : 1
    const b=a+(i%4<2 ? .98 : -.98)
    const p0: XYZ = [s*.037,.023*Math.cos(b),.023*Math.sin(b)]
    const p1: XYZ = [0,.266*Math.cos(a),.266*Math.sin(a)]
    tube(g,p0,p1,.00102,brushed,.0011,5)
    tube(g,[0,.256*Math.cos(a),.256*Math.sin(a)],p1,.00177,steel,.00177,6)
  }
  const padGeometry = new T.BoxGeometry(.012,.0038,.012,1)
  for(let i=0;i<84;i++) {
    for(let k=-1;k<=1;k++) {
      const a = (i+(k!==0?.48:0))*TAU/84
      const r = k===0 ? .335 : .33
      const pad = part(g,padGeometry,tread,[k*.016,Math.cos(a)*r,Math.sin(a)*r])
      pad.rotation.set(a,(i%2?.28:-.28)+k*.22,-k*.5)
    }
  }
  tube(g,[-.055,0,0],[.055,0,0],.017,alloy)
  tube(g,[-.069,0,0],[.069,0,0],.008,steel)
  tube(g,[0,-.268,0],[0,-.231,0],.0034,brass)
  hoop(g,.082,.005,brushed,[.049,0,0],52)
  hoop(g,.073,.004,steel,[.049,0,0],52)
  for(let j=0;j<6;j++) {
    const a=j*TAU/6,b=a+.33
    tube(g,[.049,.02*Math.cos(a),.02*Math.sin(a)],[.049,.079*Math.cos(b),.079*Math.sin(b)],.0037,steel,.005,5)
  }
  return batch(g)
}

function drivetrain(g:T.Group) {
  tube(g,[-.06,AXLE,0],[.06,AXLE,0],.032,alloy)
  for(let j=0;j<6;j++) {
    const r=.059-j*.006
    hoop(g,r,.0035,brushed,[-.038-.004*j,TIRE,REAR],32)
  }
  const chain:T.Vector3[] = []
  for(let j=0;j<=16;j++) {
    const a = Math.PI*j/16
    chain.push(vec(-.054,AXLE+.093*Math.cos(a),.093*Math.sin(a)))
  }
  for(let j=0;j<=16;j++) {
    const a = Math.PI*j/16
    chain.push(vec(-.054,TIRE-.04*Math.cos(a),REAR-.04*Math.sin(a)))
  }
  const line = new T.CurvePath<T.Vector3>()
  chain.forEach((v,i)=>line.add(new T.LineCurve3(v,chain[(i+1)%chain.length])))
  part(g,new T.TubeGeometry(line,160,.004,6,true),piston)
  for(let i=0;i<105;i++) {
    const p=line.getPoint(i/105)
    tube(g,[p.x-.004,p.y,p.z],[p.x+.004,p.y,p.z],.0023,steel,.0023,5)
  }
  const crank = node(g,[0,AXLE,0])
  hoop(crank,.089,.0062,alloy,[-.054,0,0])
  hoop(crank,.081,.0038,brushed,[-.054,0,0])
  for(let j=0;j<5;j++) {
    const a=j*TAU/5
    tube(crank,[-.054,0,0],[-.054,.084*Math.cos(a),.084*Math.sin(a)],.011,alloy,.007,6)
  }
  const platforms = []
  for(const s of [-1,1]) {
    box(crank,[.018,.031,CRANK+.026],alloy,[s*.072,0,s*CRANK/2],.009)
    tube(crank,[s*.057,0,s*CRANK],[s*.17,0,s*CRANK],.009,brushed)
    const ped=node(crank,[s*.126,0,s*CRANK])
    for(const k of [-1,1]) {
      box(ped,[.104,.015,.013],alloy,[0,0,k*.045])
      box(ped,[.012,.015,.092],alloy,[k*.046,0,0])
      box(ped,[.065,.009,.002],brass,[0,0,k*.052])
    }
    platforms.push(batch(ped))
  }
  return {crank:batch(crank),platforms}
}

function fork(g:T.Group,paint:T.MeshStandardMaterial) {
  const y=.876,z=.472
  const fork = node(g,[0,y,z])
  const front = makeWheel(fork,[0,TIRE-y,FRONT-z])
  const bars = node(fork)
  tube(bars,[0,-.15,.048],[0,.056,-.016],.018,alloy)
  tube(bars,[0,.047,-.017],[0,.054,.072],.024,alloy)
  tube(bars,[-.033,.054,.07],[.033,.054,.07],.024,brushed)
  hose(bars,[[-.38,.118,.053],[-.235,.118,.072],[-.147,.095,.082],[-.078,.058,.075],[0,.054,.073],
    [.078,.058,.075],[.147,.095,.082],[.235,.118,.072],[.38,.118,.053]],.013,alloy,36,14)
  const grips=[]
  for(const s of [-1,1]) {
    const x=.061*s
    tube(fork,[x,TIRE-y,FRONT-z],[x,-.31,.102],.024,paint,.022,18)
    tube(fork,[x,-.31,.102],[x,-.133,.044],.016,steel,.016,16)
    tube(fork,[x,-.324,.106],[x,-.30,.099],.023,alloy)
    tube(fork,[x,-.145,.05],[x,-.103,.035],.023,rubber)
    tube(fork,[x,-.13,.043],[0,-.126,.04],.022,alloy)
    tube(fork,[x,-.106,.037],[x,-.101,.035],.016,s>0 ? brass : darkRed)
    tube(bars,[s*.245,.118,.071],[s*.383,.118,.051],.0178,rubber)
    tube(bars,[s*.374,.118,.052],[s*.382,.118,.051],.0197,brass)
    tube(bars,[s*.231,.118,.072],[s*.25,.118,.07],.02,alloy)
    for(let i=0;i<15;i++) {
      tube(bars,[s*(.25+i*.008),.118,.07-i*.00114],[s*(.253+i*.008),.118,.0695-i*.00114],.0182,tread,.0182,8)
    }
    box(bars,[.029,.026,.057],alloy,[s*.221,.11,.086],.006)
    hose(bars,[[s*.219,.104,.1],[s*.242,.089,.143],[s*.293,.087,.134],[s*.309,.089,.133]],.0048,brushed)
    hose(fork,[[s*.214,.108,.107],[s*.16,.04,.22],[-s*.044,-.086,.203],[s*.05,-.16,.058]],.0029,rubber)
    grips.push(node(bars,[s*GRIP,.118,.061]))
  }
  hose(fork,[[-.058,-.307,.104],[-.047,-.213,.094],[0,-.199,.091],[.047,-.213,.094],[.058,-.307,.104]],.014,paint)
  box(fork,[.022,.052,.043],alloy,[.049,-.469,.155],.007)
  batch(fork)
  batch(bars)
  return { fork, front, bars, grips }
}

function frame(g:T.Group,paint:T.MeshStandardMaterial) {
  tube(g,[0,AXLE,0],[0,.734,.519],.029,paint,.034,22)
  tube(g,[0,AXLE,0],[0,.741,-.128],.024,paint,.021,18)
  tube(g,[0,.666,-.106],[0,.834,.486],.023,paint,.021,20)
  tube(g,[0,.711,.53],[0,.887,.469],.032,paint,.028,24)
  tube(g,[0,.853,.48],[0,.867,.475],.029,brass)
  tube(g,[0,.726,-.124],[0,.888,-.174],.016,piston)
  tube(g,[0,.725,-.123],[0,.746,-.129],.024,alloy)
  for(const s of [-1,1]) {
    hose(g,[[0,.666,-.105],[s*.041,.585,-.199],[s*.065,.415,-.368],[s*.065,TIRE,REAR]],.0118,paint)
    hose(g,[[s*.065,TIRE,REAR],[s*.066,.326,-.19],[s*.033,AXLE,0]],.013,paint)
    tube(g,[s*.063,TIRE,REAR],[s*.077,TIRE,REAR],.015,alloy)
    tube(g,[s*.068,.865,-.24],[s*.021,.883,-.088],.004,steel)
  }
  hose(g,[[.016,.87,.476],[.053,.759,.459],[.018,.515,.178],[-.011,.32,-.041],[-.057,.325,-.482]],.0033,rubber)
  box(g,[.027,.04,.05],alloy,[.05,.389,-.409],.008)
  oval(g,[.081,.029,.103],leather,[0,.907,-.218])
  oval(g,[.038,.023,.119],leather,[0,.903,-.114])
  oval(g,[.065,.019,.071],rubber,[0,.887,-.22])
  box(g,[.058,.031,.023],darkRed,[0,.858,-.233],.008)
  box(g,[.047,.015,.011],red,[0,.86,-.248],.005)
  const label = print(512,80,(c,w,h)=>{
    c.fillStyle='#fffbdf'
    c.font='italic 900 79px Arial'
    c.textAlign='center'
    c.fillText('O R L A',w/2,h-12)
  })
  const decal = pbr(0xffffff,.38,.16,{map:label,alphaTest:.4,side:T.DoubleSide})
  for(const s of [-1,1]) {
    const logo = part(g,new T.PlaneGeometry(.311,.045),decal,[.0342*s,.56,.297])
    logo.rotation.order='YXZ'
    logo.rotation.y=s*Math.PI/2
    logo.rotateZ(-s*.663)
  }
  batch(g)
}

export function bicycle(root:T.Group) {
  const paint = pbr(0x00898a,.28,.53)
  const frameGroup=node(root)
  const rear = makeWheel(frameGroup,[0,TIRE,REAR])
  const {crank,platforms}=drivetrain(frameGroup)
  const {fork:steering,front,bars,grips}=fork(frameGroup,paint)
  frame(frameGroup,paint)
  const hands = [vec(),vec()], feet = [vec(),vec()]
  function pose(b:Ride) {
    rear.rotation.x = front.rotation.x = b.wheel
    crank.rotation.x = b.phase
    const t=clamp(b.spin)
    bars.rotation.y=TAU*t*t*(3-2*t)
    steering.rotation.y=-b.steer*(.57-.4*clamp(Math.abs(b.speed)/8))
    steering.rotation.z=-steering.rotation.y*.23
    for(let i=0;i<2;i++) {
      platforms[i].rotation.x=-b.phase
      hands[i].copy(grips[i].position).applyQuaternion(bars.quaternion).applyQuaternion(steering.quaternion).add(steering.position)
      feet[i].copy(platforms[i].position).applyQuaternion(crank.quaternion).add(crank.position)
    }
  }
  return {pose,hands,feet,paint}
}
