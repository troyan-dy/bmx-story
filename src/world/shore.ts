import * as T from 'three'
import { coast, elevation, SEA, slope, toWorld } from '../core/map.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { pick, random, TAU } from '../core/math.ts'
import { print } from '../gfx/assets.ts'
import type { Textures } from '../gfx/assets.ts'
import { grid, pbr, vec, Y } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import type { Atmosphere } from '../gfx/sky.ts'
import { night } from '../gfx/night.ts'
import { Build, cylinderSector, paintBoxAt, Visibility } from './build.ts'
import { bin, chair, contact, contactMaterial, solidMat, stoneGeometry, umbrella } from './props.ts'
import { card } from './signs.ts'
import type { Signs } from './signs.ts'

function bandeira(sky:Atmosphere) {
  const cotton=print(512,352,(ctx,w,h)=>{
    ctx.fillStyle='#028c45'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#ffdc13'
    ctx.beginPath()
    ctx.moveTo(36,h/2);ctx.lineTo(w/2,31);ctx.lineTo(w-36,h/2);ctx.lineTo(w/2,h-31)
    ctx.fill()
    ctx.fillStyle='#133471'
    ctx.beginPath()
    ctx.arc(w/2,h/2,86,0,TAU)
    ctx.fill()
    ctx.clip()
    ctx.beginPath()
    ctx.lineWidth=15
    ctx.strokeStyle='#fffbec'
    ctx.arc(192,407,262,4.2,5.5)
    ctx.stroke()
    ctx.fillStyle='#f9ffff'
    const rand=random(2333)
    for(let i=0;i<27;i++) {
      ctx.beginPath()
      ctx.arc(rand(177,328),rand(161,250),rand(1.1,3.55),0,TAU)
      ctx.fill()
    }
    const label='ORDEM E PROGRESSO'
    ctx.save()
    ctx.translate(192,407)
    ctx.rotate(-.048)
    for (const char of label) {
      ctx.font='900 11px Arial'
      ctx.textAlign='center'
      ctx.fillStyle='#166132'
      ctx.fillText(char,0,-258)
      ctx.rotate(.0372)
    }
    ctx.restore()
  })
  const mat=pbr(0xffffff,.84,0,{map:cotton,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=sky.uniforms.clock
    shader.vertexShader='uniform float seconds;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.z+=uv.x*(.248*sin(uv.x*9.1-seconds*4.04+uv.y*1.7)
        +.091*cos(uv.x*13.8-seconds*5.87+uv.y*2.7));
      transformed.y+=uv.x*.12*sin(uv.x*6.28-seconds*2.+uv.y);
    `)
  }
  return {mat,geo:grid(20,8,(u,v)=>vec(u*2.174,v*1.49-.38*u*u,.064*Math.sin(u*TAU)),false)}
}

const colors=[0xfaba0b,0x039691,0xcf2e24,0x2559b1,0x24a463,0xff7849,0x32b4c3]
const kioskColors=[0x087068,0xf5b817,0x362a23,0x1571a6,0xb64c2d]
const kioskNames=[27,10,9,28,12,31]
const wood=0xb3855b,steel=0x9ca5a3
export function shore(scene:T.Scene,maps:Textures,detail:Visibility,obstacles:Obstacles,sky:Atmosphere,sign:Signs) {
  const solid=solidMat()
  const seating=pbr(0xffffff,.8,0,{side:T.DoubleSide,vertexColors:true})
  const beachShadow=contactMaterial()
  const cash=pbr(0xffffff,.7,0,{map:maps.lojas,emissiveMap:maps.lojas,emissive:0xffffff,
    emissiveIntensity:.29,vertexColors:true})
  cash.onBeforeCompile=shader=>{
    shader.uniforms.blueHour=night
    shader.fragmentShader='uniform float blueHour;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=1.+4.8*blueHour;
    `)
  }
  const awning=pbr(0xffffff,.46,0,{map:maps.dust,side:T.DoubleSide,vertexColors:true})
  const rand=random(3571)
  const flag=bandeira(sky)
  const netTex=print(256,128,(c,w,h)=>{
    c.strokeStyle='#111f31'
    c.lineWidth=4
    for(let i=0;i<=8;i++)c.strokeRect(i*32,0,32,h)
    for(let i=0;i<=4;i++)c.strokeRect(0,i*32,w,32)
  },true)
  const netMat=pbr(0x44484c,.8,0,{map:netTex,alphaTest:.4,vertexColors:true,side:T.DoubleSide})
  const allFlags=new Build()
  const panels=new Build(),glass=new Build(),roofs=new Build(),nets=new Build()
  let post=0
  for(let block=-7;block<7;block++) {
    const start=block*128
    const front=new Build(),small=new Build(),tiny=new Build(),seats=new Build(),cloth=new Build(),shadow=new Build()
    function flagPole(x:number,y:number,z:number,h:number) {
      allFlags.rod([x,y,z],[x,y+h,z],.05,0xe0ded3,.029)
      allFlags.ellipsoid([x,y+h,z],[.069,.069,.069],0xe8a346)
      const waving=new T.Mesh(flag.geo,flag.mat)
      waving.rotation.y=1.98
      waving.position.set(x,y+h-1.6,z)
      scene.add(waving)
      detail.register(waving,335)
    }
    function bar(u:number,z:number) {
      const {x}=toWorld(u,z)
      const y=elevation(u,z), yaw=Math.atan(slope(z))-Math.PI*.5
      const {point:p,box,rod}=paintBoxAt(front,x,y,z,yaw)
      const {box:smallBox}=paintBoxAt(small,x,y,z,yaw)
      const color=pick(rand,kioskColors)
      box(0,.15,0,10.48,.65,6.6,wood,.5)
      box(0,1.58,-.34,6.35,2.77,3.36,0x37362d)
      box(0,1.02,1.62,6.73,1.12,.51,color,.63)
      box(0,1.576,1.84,6.95,.116,1.016,0xe9c69c)
      for(let j=0;j<20;j++)smallBox(j*.334-3.17,1.01,1.88,.153,.96,.073,wood)
      for(const s of [-1,1]) {
        for(const k of [-1,1]) rod([3.72*s,.31,k*2.25],[3.72*s,3.43,k*2.25],.104,wood)
        box(3.21*s,1.78,-.31,.11,2.48,3.55,color)
        box(2.94*s,2.13,1.435,.125,1.74,.22,wood)
        const a=p(s*3.3,1.44,-1.92),b=p(s*3.3,1.44,1.04)
        const c=p(s*3.3,2.96,1.04),d=p(s*3.3,2.96,-1.92)
        if(s<0)glass.face(a,b,c,d,0xffffff,[.503,0,.998,1])
        else glass.face(b,a,d,c,0xffffff,[.003,0,.499,1])
      }
      card(glass,p,0,2.231,1.357,6.22,1.575,[0,.1,1,.96])
      // A low conical kiosk roof on a contrasting band.
      cylinderSector(front,[x,y+3.01,z],5.059,5.059,.344,[color],24)
      cylinderSector(roofs,[x,y+3.36,z],5.26,.52,1.19,[0xd8d4c5,0xb0a99a],24)
      front.rings([x,y+4.49,z],.68,.37,color)
      for(let j=0;j<18;j++) {
        const a=j*TAU/18
        const base:XYZ=[x+5.25*Math.cos(a),y+3.354,z+5.25*Math.sin(a)]
        small.rod(base,[x,y+4.713,z],.03,steel)
      }
      const id=pick(rand,kioskNames)
      for(const angle of [yaw,yaw+1.26,yaw-1.26]) {
        const m=paintBoxAt(front,x,y,z,angle)
        m.box(0,3.072,5.114,3.37,.7,.095,color)
        card(panels,m.point,0,3.073,5.17,3.34,.66,sign.uv(id))
      }
      for(let i=-2;i<=2;i++) {
        const v=p(i*1.079,.41,2.684)
        small.rings([v[0],y+.879,v[2]],.064,.87,steel)
        small.rings([v[0],y+1.26,v[2]],.257,.094,color)
        small.rings([v[0],y+.512,v[2]],.222,.09,0x312c29)
      }
      for(let j=0;j<17;j++) {
        const g=p(rand(.6,2.4),1.82+rand(-.068,.11),1.98)
        tiny.ellipsoid(g,[.12,.128,.116],pick(rand,[0x81a928,0x70783e,0x536d21]),8)
      }
      if(rand()<.52)flagPole(x,y+3.58,z,3.77)
      obstacles.box(x,z,10.49,6.65,yaw,4.8,true)
      contact(shadow,x,z,7.77,5.67,.126,yaw)
      for(const s of [-1,1]) {
        const cx=x+rand(-.93,1.86),cz=z+s*7.7,cy=elevation(cx-coast(cz),cz)
        umbrella(front,cloth,cx,cy,cz,1.28,color,0xfff5df)
        front.rings([cx,cy+.389,cz],.068,.87,steel)
        front.rings([cx,cy+.838,cz],.617,.066,wood)
        for(let j=0;j<3;j++){
          const a=j*TAU/3+.23
          chair(seats,cloth,cx+Math.sin(a),cy,cz+Math.cos(a),a+Math.PI,color)
        }
        contact(shadow,cx,cz,1.9)
        obstacles.disc(cx,cz,.64,.92)
      }
      const trash=p(-4.64,.01,4.19)
      bin(front,trash[0],0,trash[2])
      obstacles.disc(trash[0],trash[2],.269,.89)
    }

    function lifeguard(z:number,id:number) {
      const u=16.95,x=coast(z)+u,y=elevation(u,z)
      const a=Math.atan(slope(z))+Math.PI/2
      const {box,rod,point:p}=paintBoxAt(front,x,y,z,a)
      const {box:bars}=paintBoxAt(small,x,y,z,a)
      const ivory=0xebe2cd,red=0xc4462d
      box(0,1.33,0,3.1,3.1,3.42,ivory,.62)
      box(0,2.99,0,4.16,.34,4.69,ivory)
      box(0,3.63,-.69,3.06,1.09,2.83,red)
      box(0,4.65,-.69,3.036,1.42,2.806,0x274553)
      box(0,5.42,-.57,4.04,.356,4.21,ivory)
      box(0,5.63,-.57,4.17,.145,4.32,red)
      for(const s of [-1,1]) {
        for(const k of [-1,1]) {
          box(1.56*s,4.3,-.67+k*1.4,.136,2.2,.131,ivory)
          box(2*s,3.6,k*2.27,.09,1,.09,ivory)
        }
        for(const dy of [3.482,3.77,4.088]){
          bars(0,dy,s*2.27,4.06,.049,.049,ivory)
          bars(2*s,dy,0,.05,.05,4.55,ivory)
        }
        for(let j=0;j<5;j++) bars(s*1.534,4.69,-1.91+j*.59,.043,1.124,.043,ivory)
      }
      for(let i=0;i<13;i++) {
        bars(2.55,1.524-i*.109,-1.58+i*.294,1.1,3.032-i*.22,.31,ivory,.542)
      }
      rod([3.069,4.068,-1.684],[3.069,1.104,2.107],.036,ivory)
      for(let i=0;i<4;i++)rod([3.069,3.1-i,-1.68+1.25*i],[3.069,4.061-i,-1.68+1.25*i],.037,ivory)
      card(panels,p,0,3.635,.738,2.875,.776,sign.uv(38))
      card(panels,p,0,1.95,1.729,2.45,.82,sign.uv(32+id))
      panels.face(p(1.305,1.56,-1.735),p(-1.305,1.56,-1.735),p(-1.305,2.46,-1.735),p(1.305,2.46,-1.735),0xffffff,sign.uv(32+id))
      flagPole(x,y+5.5,z,4.2)
      obstacles.box(x,z,5.67,4.19,a,6,true)
      contact(shadow,x,z,4.2,4.4,.17)
    }
    const z0=start+67
    if(block%2===0)bar(16.72,z0)
    else lifeguard(z0,post++%6)
    if(block%3!==0) {
      const z=start+99
      const x=coast(z)+26,y=elevation(26,z)
      for(const s of [-1,1]) {
        const zz=z+s*4.56
        front.rod([x,y-.55,zz],[x,y+2.68,zz],.061,0xf2bc2d)
        obstacles.disc(x,zz,.096,2.74)
        front.rod([x,y+.05,zz],[x,y+1.24,zz],.116,0x087e8d)
        small.rod([x,y+2.353,zz],[x,y-.18,zz+s*1.67],.014,0xdedbc8)
      }
      front.box([x,y+2.474,z],[.05,.097,9.174],0xfff7dc)
      front.box([x,y+1.51,z],[.042,.059,9.174],0xfff5df)
      nets.face([x,y+1.51,z-4.54],[x,y+1.51,z+4.54],[x,y+2.45,z+4.54],[x,y+2.45,z-4.54],0xffffff,[0,0,12,2])
      for(const s of [-1,1]) {
        const u=26+s*4.24,t=z+2.61
        tiny.ellipsoid([coast(t)+u,elevation(u,t)+.101,t],[.107,.11,.11],0xffc634)
      }
    }
    // Families of umbrellas share a palette but vary in height and rotation.
    for(let i=0;i<11;i++) {
      const z=start+9.7+i*10.86+rand(-3,3)
      const u=(Math.abs(z-z0)<12 || i>6) ? rand(31.3,41) : rand(20.3,37.5)
      const color=pick(rand,colors)
      const n=rand()<.38?2:1
      for(let j=0;j<n;j++){
        const at=z+j*3.69,v=u+j*rand(-1.34,1.69)
        const x=coast(at)+v, y=elevation(v,at)
        const sc=rand(.87,1.15)
        umbrella(front,cloth,x,y,at,sc,color,rand()<.6?0xfff8d7:color,rand(0,TAU))
        obstacles.disc(x,at,.069,2.15)
        for(const k of [-1,1]) {
          const a=rand(1.13,1.92)
          const b=at+.599*k
          const t=x+rand(.35,.94)
          chair(seats,cloth,t,elevation(t-coast(b),b),b,a,pick(rand,[0xeee7d6,color,0x27a59e]))
        }
        contact(shadow,x,at,2.03,1.96,.138)
      }
      const tx=coast(z)+u+3.81
      const p=(a:number,b:number):XYZ=>[tx+a,elevation(tx+a-coast(z+b),z+b)+.05,z+b]
      seats.face(p(-.89,.356),p(.89,.356),p(.89,-.356),p(-.89,-.356),pick(rand,colors))
    }
    detail.register(front.mesh(scene,solid),352)
    detail.register(small.mesh(scene,solid),176)
    detail.register(tiny.mesh(scene,solid),66)
    detail.register(seats.mesh(scene,seating),135)
    detail.register(cloth.mesh(scene,seating),334)
    detail.register(shadow.mesh(scene,beachShadow,false),144)
  }
  roofs.mesh(scene,awning)
  panels.mesh(scene,sign.mat,false)
  glass.mesh(scene,cash,false)
  nets.mesh(scene,netMat,false)
  allFlags.mesh(scene,solid)
  const rocks=new Build()
  const rocky=pbr(0xffffff,.94,0,{map:maps.rock,vertexColors:true})
  const shapes=[1,2,3,4,5].map(stoneGeometry)
  for(const s of [-1,1])for(let i=0;i<92;i++){
    const u=rand(-47,186)
    const z=s*(864+rand(-17,88)+Math.sin(u*.042)*16)
    const pos=vec(coast(z)+u,SEA-1.27,z)
    const h=(u>20?13:29)*rand(.23,1.09)
    rocks.stamp(pick(rand,shapes),new T.Matrix4().compose(pos,new T.Quaternion().setFromAxisAngle(Y,rand(0,TAU)),vec(rand(12,39),h,rand(6,23))),0x919a9f,[0,0,2,1])
  }
  rocky.fog=false
  rocky.onBeforeCompile=shader=>{
    shader.uniforms.blueHour=night
    shader.fragmentShader='uniform float blueHour;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=mix(vec3(.113,.149,.174),vec3(.046,.044,.094),blueHour);
      #include <opaque_fragment>
    `)
  }
  rocks.mesh(scene,rocky)
}
