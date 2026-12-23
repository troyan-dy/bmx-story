import * as T from 'three'
import { pbr, vec } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { radial } from '../gfx/assets.ts'
import { elevation, coast } from '../core/map.ts'
import { TAU } from '../core/math.ts'
import { Build, paintBoxAt } from './build.ts'

/** Geometry-aligned ambient contact patches also work on machines with no SSAO. */
export function contactMaterial() {
  const blob=radial([[0,'#000c'],[.27,'#0009'],[.65,'#0004'],[1,'#0000']])
  return new T.MeshBasicMaterial({map:blob,transparent:true,opacity:.76,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-2,polygonOffsetUnits:-2,vertexColors:true})
}
export function contact(layer:Build,x:number,z:number,r:number,d=r,offset=.032,angle=0) {
  const c=Math.cos(angle),s=Math.sin(angle)
  const p=(a:number,b:number):XYZ=>{
    const i=x+c*a+s*b, j=z-s*a+c*b
    return [i,elevation(i-coast(j),j)+offset,j]
  }
  layer.face(p(-r,d),p(r,d),p(r,-d),p(-r,-d),0x241d0f)
}

export function bench(layer:Build,x:number,y:number,z:number,angle:number) {
  const {box,rod}=paintBoxAt(layer,x,y,z,angle)
  for(const s of [-1,1]){
    box(s*.78,.187,.014,.15,.46,.54,0x69716e,.49)
    rod([s*.82,.3,-.155],[s*.82,.89,-.304],.043,0x495151)
  }
  for(let i=0;i<4;i++)box(0,.465,i*.125-.164,2,.057,.118,0xad6e46,.75)
  for(let j=0;j<3;j++)box(0,.614+.121*j,-.183-j*.026,2,.112,.053,0xad714b,.7)
}

export function bin(layer:Build,x:number,y:number,z:number,color=0xe57727) {
  layer.rod([x,y-.027,z],[x,y+.77,z],.204,color,.264,12)
  layer.rings([x,y+.78,z],.27,.064,0x43403d,12)
  layer.rings([x,y+.818,z],.205,.013,0x1b201d,12)
  layer.rings([x,y+.33,z],.241,.065,0xfcf3d9,12)
}

export const solidMat=()=>pbr(0xffffff,.71,.04,{vertexColors:true,side:T.DoubleSide})

/** Segmented cloth with a second curve at the skirt, instead of a rigid cone. */
export function umbrella(solid:Build,cloth:Build,x:number,y:number,z:number,scale:number,color:number,second=0xfff0d7,angle=0) {
  const top = y+scale*2.35
  solid.rod([x,y-.17,z],[x,top+.035,z],.026,0xe5d6b7,.023,7)
  const ring=(t:number,r:number,h:number):XYZ=>[x+Math.sin(t+angle)*r*scale,top+h*scale,z+Math.cos(t+angle)*r*scale]
  for(let i=0;i<10;i++) {
    const a=TAU*i/10, b=TAU*(i+1)/10
    const dye=i%2 ? second : color
    cloth.face(ring(a,.69,-.198),ring(b,.69,-.198),ring(b,.012,0),ring(a,.012,0),dye,[0,0,1,1],.91)
    cloth.face(ring(a,1.18,-.46),ring(b,1.18,-.46),ring(b,.69,-.198),ring(a,.69,-.198),dye)
    cloth.face(ring(a,1.165,-.588),ring(b,1.165,-.588),ring(b,1.18,-.46),ring(a,1.18,-.46),dye,[0,0,1,1],.61)
  }
}
export function chair(solid:Build,cloth:Build,x:number,y:number,z:number,yaw:number,color:number) {
  const {point:p,rod}=paintBoxAt(solid,x,y,z,yaw)
  for(const s of [-.261,.261]) {
    rod([s,-.04,.24],[s,.81,-.377],.015,0xe2e1d4)
    rod([s,-.047,-.274],[s,.34,.215],.016,0xe2e1d4)
  }
  cloth.face(p(-.263,.325,.215),p(.263,.325,.215),p(.263,.295,-.115),p(-.263,.295,-.115),color)
  cloth.face(p(-.263,.295,-.115),p(.263,.295,-.115),p(.263,.792,-.371),p(-.263,.792,-.371),color)
}

export function stoneGeometry(seed:number) {
  const geo=new T.IcosahedronGeometry(1,1)
  const v=geo.getAttribute('position')
  for(let i=0;i<v.count;i++) {
    const p=vec().fromBufferAttribute(v,i)
    const n=Math.sin(6.7*p.x+4.5*p.y+p.z*6.37+seed)*.097+Math.cos(p.z*11.41+seed)*.084
    p.multiplyScalar(.94+n)
    p.y = Math.sign(p.y)*Math.pow(Math.abs(p.y),.87)
    v.setXYZ(i,p.x,p.y,p.z)
  }
  geo.computeVertexNormals()
  return geo
}
