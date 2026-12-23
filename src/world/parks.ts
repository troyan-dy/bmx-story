import * as T from 'three'
import { coast, elevation, RAMPS } from '../core/map.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { smooth, random, pick } from '../core/math.ts'
import { pbr } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { print } from '../gfx/assets.ts'
import type { Textures } from '../gfx/assets.ts'
import { Build, paintBoxAt, Visibility } from './build.ts'
import { bench, bin, contact, contactMaterial, solidMat } from './props.ts'
import type { Signs } from './signs.ts'
import { card } from './signs.ts'

function skatePark(scene:T.Scene,maps:Textures,sign:Signs,world:Obstacles) {
  const structures=new Build(),hardware=new Build(),graphics=new Build(),posters=new Build(),ao=new Build()
  const honey=0xf5b534,petrol=0x143e47,iron=0x323d40
  for(const ramp of RAMPS) {
    const {u,z,h,width:w,dir}=ramp
    const end=z+dir*ramp.length*.5
    const y=elevation(u,end)+(u<0?.035:0)
    const yaw=Math.atan((coast(end+.5)-coast(end-.5)))+(dir===1 ? 0 : Math.PI)
    const {point:p}=paintBoxAt(graphics,coast(end)+u,y,end,yaw)
    card(graphics,p,0,h*.53,.065,Math.min(w*.64,2.4),.52,sign.uv(26))
  }
  for(const s of [-1,1]) {
    const u=-67+s*26.6
    for(const z of [-489,-479,-429,-418]) {
      const x=coast(z)+u,y=elevation(u,z)+.035
      const a=s>0?-Math.PI*.5:Math.PI*.5
      bench(hardware,x,y,z,a)
      contact(ao,x,z,1.05,1.8,.063)
      world.box(x,z,2.16,.63,a,.94)
      bin(hardware,x,y,z-1.566,s===1?honey:petrol)
      world.disc(x,z-1.566,.268,.87)
    }
    const edge=-67.3+s*28
    const z=-468
    const x=coast(z)+edge,y=elevation(edge,z)
    const angle=Math.atan(coast(z+.5)-coast(z-.5))-s*Math.PI*.5
    const {point:p,box}=paintBoxAt(structures,x,y,z,angle)
    box(0,1.23,0,16.3,3.8,.42,petrol)
    box(0,3.23,0,16.59,.18,.61,honey)
    card(posters,p,0,1.595,.224,16,2.976)
    world.box(x,z,16.3,.44,angle,3.4)
    for(const z of [-490,-405]) {
      const x=coast(z)-67+s*19.72
      const y=elevation(-67+s*19.72,z)
      structures.rod([x,y-.35,z],[x,y+8.23,z],.086,iron)
      structures.box([x,y+8.024,z],[.2,.52,2.82],iron)
      structures.box([x-s*.11,y+8.024,z],[.063,.379,2.709],0xf1eddd)
      world.disc(x,z,.101,8.35)
    }
    for(const z of [-471,-430]){
      const u=-67+s*5.61,x=coast(z)+u,y=elevation(u,z)+.036
      const a=Math.atan(coast(z+.5)-coast(z-.5))
      const {box,rod}=paintBoxAt(hardware,x,y,z,a)
      box(0,.176,0,.91,.39,7.2,petrol)
      box(0,.39,0,.97,.08,7.24,0x899191)
      rod([0,.825,-3.35],[0,.825,3.35],.044,honey)
      for(let j=0;j<4;j++)rod([0,.37,j*2.2-3.3],[0,.826,j*2.2-3.3],.038,iron)
      world.box(x,z,.994,7.26,a,.826)
    }
    for(const z of [-501,-395]) {
      for(let i=0;i<5;i++){
        const u=-67+s*(7.2+i*4.68)
        const x=coast(z)+u,y=elevation(u,z)
        if(i===1 || i===2)continue
        const pane=paintBoxAt(structures,x,y,z,z<-450?0:Math.PI)
        pane.box(0,.58,0,4.52,1.23,.164,iron)
        card(graphics,pane.point,0,.62,.096,4.34,1,sign.uv(i===0?30:26))
        world.box(x,z,4.54,.18,0,1.25)
      }
    }
  }
  const mainX=coast(-448)-67,y=elevation(-67,-448)
  const badge=print(768,768,(c,w,h)=>{
    c.fillStyle='#ffcb3e'
    c.textAlign='center'
    c.save()
    c.translate(w*.5,h*.5)
    c.transform(1,0,-.18,1,0,0)
    c.font='900 167px Arial'
    c.fillText('ORLA',0,24)
    c.fillStyle='#f9fff9'
    c.font='900 48px Arial'
    c.fillText('B I K E   P A R K',0,105)
    c.restore()
  })
  const logo=new T.Mesh(new T.PlaneGeometry(8,8),pbr(0xffffff,.64,0,{map:badge,alphaTest:.49}))
  logo.position.set(mainX,y+.051,-448)
  logo.rotation.set(-Math.PI*.5,-.181,0,'YXZ')
  logo.receiveShadow=true
  scene.add(logo)
  structures.mesh(scene,solidMat())
  hardware.mesh(scene,solidMat())
  posters.mesh(scene,pbr(0xffffff,.76,0,{vertexColors:true,map:maps.mural}))
  ao.mesh(scene,contactMaterial(),false)
  graphics.mesh(scene,sign.mat,false)
}

function streetcar() {
  const body=new Build(),rail=new Build(),glass=new Build(),lit=new Build()
  const gold=0xf0af14,iron=0x2d3539,timber=0x704126
  const {box,rod}=paintBoxAt(body,0,0,0,0)
  box(0,.59,0,2.43,.34,8.7,iron)
  box(0,.844,0,2.354,.192,8.42,timber)
  box(0,1.16,0,2.41,.626,8.37,gold)
  box(0,3.021,0,2.61,.192,8.77,0x653c2d)
  box(0,3.19,0,2.21,.17,8.44,0xd4cab3)
  for(const s of [-1,1]){
    for(const k of [-1,1]) {
      box(s*1.14,2.12,k*4.12,.121,1.86,.107,gold)
      box(s*1.18,1.91,k*3.072,.081,2.2,.073,gold)
      rail.rod([s*.91,.38,k*2.771],[s*.64,.38,k*2.771],.349,iron,.349,12)
      rail.rod([s*.879,.24,k*2.771],[s*.626,.24,k*2.771],.211,0xb6b1a3)
    }
    for(let i=0;i<=7;i++){
      const z=-3+i*.854
      box(s*1.14,2.21,z,.094,1.54,.067,gold)
      rail.rod([s*1.19,1.76,z],[s*1.19,2.9,z],.023,0xc0ad63)
      box(0,1.48,z,1.85,.56,.091,timber)
    }
    glass.box([s*1.091,2.2,0],[.025,1.214,6.081],0x275360)
    glass.box([0,2.141,s*4.06],[2.179,1.306,.04],0x27424b)
    box(0,2.17,s*4.132,.084,1.541,.055,gold)
    box(0,.58,s*4.452,2.438,.236,.153,0x5c514b)
    lit.rings([0,1.128,s*4.239],.116,.233,0xffcb58)
    rod([s*.24,3.25,.04],[s*.24,4.817,-1.742],.034,iron)
    rod([s*1.212,1.49,-4.13],[s*1.212,1.49,4.13],.023,0x984f2b)
  }
  const g=new T.Group()
  body.mesh(g,solidMat())
  rail.mesh(g,solidMat())
  glass.mesh(g,pbr(0xffffff,.15,.546,{vertexColors:true}))
  lit.mesh(g,pbr(0xffffff,.15,0,{vertexColors:true,emissive:0xffe399,emissiveIntensity:3.26}),false)
  return g
}

/** Two tiers of arched masonry cross the Lapa garden. Every lower arch can be ridden through. */
function lapa(scene:T.Scene,maps:Textures,world:Obstacles,detail:Visibility) {
  const layer=new Build(),details=new Build()
  const center=coast(-64)-255,h=elevation(-255,-64),w=10.4
  const mint=0xeadfc9,bright=0xfff6e5
  const bridgeY=h+17.28
  for(let i=-5;i<=5;i++){
    const z=-64+i*w
    for(let k=0;k<2;k++){
      const start=h+k*8.46,base=start+3.26,top=start+8.56
      const x= k===0?2:1.55
      const radius=k===0?4.08:4.34
      const gap=w-radius*2
      const foot=k===0?start-4.1:start-.033
      for(const s of [-1,1]){
        if(s<0 && i!==-5)continue
        const a=z+s*w/2
        layer.box([center,(base+foot)*.5,a],[x*2,base-foot,gap],mint,0,.55,[0,0,1,2])
        layer.box([center,base,a],[x*2+.18,.289,gap+.221],bright)
        if(k===0) {
          world.box(center,a,x*2,gap,0,18,true)
          layer.box([center,start-.57,a],[x*2+.346,2.5,gap+.35],0xbdb7a5)
        }
      }
      for(let j=0;j<22;j++){
        const a=j/22*Math.PI,b=(j+1)/22*Math.PI
        const p=(s:number,angle:number,flat=false):XYZ=>[center+s*x,flat?top:base+radius*Math.sin(angle),z+radius*Math.cos(angle)]
        for(const s of [-1,1]) {
          const A=p(s,a),B=p(s,b),C=p(s,b,true),D=p(s,a,true)
          const u=j/22,v=(j+1)/22
          layer.face(A,B,C,D,mint,[u*2,0,v*2,1],.78)
        }
        layer.face(p(-1,a),p(1,a),p(1,b),p(-1,b),0xbab9af)
      }
      for(const s of [-1,1]){
        layer.box([center,(base+top)*.5,z+s*(radius+gap*.25)],[x*2,top-base,gap*.5],mint)
      }
      layer.box([center,top,z],[2*x+.47,.342,w+.015],bright)
    }
    for(const s of [-1,1]){
      details.box([center+.71*s,bridgeY,z],[.082,.141,w+.025],0x564f42)
      details.box([center+1.48*s,bridgeY+.65,z],[.071,.074,w+.02],0x514f47)
      for(let j=0;j<7;j++)details.box([center+s*1.48,bridgeY+.278,z+(j/7-.5)*w],[.046,.826,.046],0x4c4941)
    }
    if(i%2===0) {
      details.rod([center+1.519,bridgeY,z],[center+1.519,bridgeY+5.4,z],.063,0x4b4746)
      details.rod([center+1.52,bridgeY+4.989,z],[center-.3,bridgeY+4.989,z],.041,0x4b4746)
    }
  }
  details.rod([center,bridgeY+4.927,-121],[center,bridgeY+4.927,-7],.027,0x343d43)
  const limewash=pbr(0xffffff,.834,0,{map:maps.wall,vertexColors:true,side:T.DoubleSide})
  limewash.color.setRGB(2.94,3.1,3.9)
  layer.mesh(scene,limewash)
  detail.register(details.mesh(scene,solidMat()),240)
  const tram=streetcar()
  scene.add(tram)
  const rng=random(0xe303)
  for(let i=0;i<8;i++){
    const z=-110+i*12.44,u=-235,x=coast(z)+u
    const y=elevation(u,z)
    const seat=new Build()
    bench(seat,x,y,z,-Math.PI/2)
    if(i%2===0)bin(seat,x,y,z-2,pick(rng,[0x637876,0x526555,0xb17b37]))
    detail.register(seat.mesh(scene,solidMat()),120)
    world.box(x,z,2.03,.58,-Math.PI/2,.84)
  }
  return (time:number)=>{
    const phase=(time/24)%2
    const s=phase<1?phase:2-phase
    tram.position.set(center,bridgeY+.064,-114+100*smooth(0,1,s))
  }
}
export function parks(scene:T.Scene,maps:Textures,detail:Visibility,world:Obstacles,sign:Signs) {
  skatePark(scene,maps,sign,world)
  return lapa(scene,maps,world,detail)
}
