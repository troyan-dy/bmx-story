import * as T from 'three'
import { AVENUES, BLOCK, coast, CROSS, elevation, slope } from '../core/map.ts'
import { pick, random, TAU } from '../core/math.ts'
import { signal } from '../core/traffic.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { print } from '../gfx/assets.ts'
import { pbr, vec } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { Build, paintBoxAt, Visibility } from './build.ts'
import { bench, bin, contact, contactMaterial, solidMat } from './props.ts'
import { card } from './signs.ts'
import type { Signs } from './signs.ts'

const pole=0x707c7b
const dark=0x2a3033

function streetLight(geo:Build,bulbs:Build,x:number,y:number,z:number,turn:number,both:boolean) {
  const {rod,box,point:p}=paintBoxAt(geo,x,y,z,turn)
  const height=both?10.3:8.1
  rod([0,-.17,0],[0,height,0],.118,pole,.06,9)
  rod([0,-.13,0],[0,.46,0],.164,dark,.159,10)
  box(0,.465,0,.298,.36,.244,pole)
  for(const s of both?[-1,1]:[1]) {
    const reach=both?2.16:1.75
    rod([0,height-.32,0],[s*reach*.4,height+.31,0],.058,pole)
    rod([s*reach*.4,height+.31,0],[s*reach,height+.554,0],.053,pole)
    box(s*reach,height+.524,0,.838,.164,.405,0x4e5658)
    bulbs.box(p(s*reach,height+.447,0),[.673,.044,.288],0xffe6be,turn)
  }
}

function wire(layer:Build,a:XYZ,b:XYZ,drop:number,thickness=.016) {
  const start=vec(...a),end=vec(...b)
  let prev=a
  for(let i=1;i<=9;i++){
    const t=i/9
    const p=start.clone().lerp(end,t)
    p.y-=4*t*(1-t)*drop
    const next:XYZ=[p.x,p.y,p.z]
    layer.rod(prev,next,thickness,0x242522,thickness,3)
    prev=next
  }
}

function roundSign(layer:Build,x:number,y:number,z:number,yaw:number,id:number) {
  const p=paintBoxAt(layer,x,y,z,yaw).point
  const st=(t:number):[number,number]=>[(id+.5+Math.cos(t)*.49)/8,(.5+Math.sin(t)*.49)/8]
  const n=20
  for(let i=0;i<n;i++) {
    const a=TAU*i/n,b=TAU*(i+1)/n
    const index=layer.count
    layer.face(p(0,0,0),p(.382*Math.cos(a),.382*Math.sin(a),0),p(.382*Math.cos(b),.382*Math.sin(b),0),p(.0001*Math.cos(b),.0001*Math.sin(b),0))
    const uv=[(id+.5)/8,.0625]
    layer.texcoords.splice(index*2,8,...uv,...st(a),...st(b),...uv)
  }
}
function clockBoard() {
  const tex=print(512,1024,(ctx,w,h)=>{
    ctx.fillStyle='#06374d'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#ffcb20'
    ctx.beginPath()
    ctx.arc(262,574,187,0,TAU)
    ctx.fill()
    for(let i=0;i<5;i++){
      ctx.fillStyle=['#138668','#083f55','#ef7342','#f9d446','#14789e'][i]
      ctx.beginPath()
      for(let x=0;x<=w;x++) ctx.lineTo(x,598+i*56+58*Math.sin(x*.012+i*.33))
      ctx.lineTo(w,h)
      ctx.lineTo(0,h)
      ctx.fill()
    }
    ctx.fillStyle='#0c191f'
    ctx.fillRect(0,0,w,176)
    ctx.fillStyle='#ffd674'
    ctx.font='900 134px monospace'
    ctx.textAlign='center'
    ctx.fillText('28°C',w/2,135)
    ctx.fillStyle='#ffffff'
    ctx.font='900 italic 226px Arial'
    ctx.fillText('RIO',w/2,382)
    ctx.font='bold 39px Arial'
    ctx.fillText('C O P A C A B A N A',w/2,946,458)
  })
  return pbr(0xffffff,.5,.13,{map:tex,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.23,vertexColors:true})
}

export function streets(scene:T.Scene,detail:Visibility,obstacles:Obstacles,sign:Signs) {
  const steel=solidMat()
  const backlit=pbr(0xffe7c2,.34,0,{emissive:0xffe1ad,emissiveIntensity:1.85,vertexColors:true})
  const layers=new Build(),emissive=new Build(),shields=new Build(),ads=new Build()
  const rng=random(0xe665)
  const signals=T.MathUtils.degToRad(90)
  const ao=contactMaterial()
  const bulbs=new T.InstancedMesh(new T.SphereGeometry(.129,10,7),new T.MeshBasicMaterial(),CROSS.length*12)
  const activeColors=[new T.Color(0x33efad).multiplyScalar(3.2),new T.Color(0xff9f23).multiplyScalar(4),new T.Color(0xff1a0b).multiplyScalar(3.1)]
  const off=new T.Color(0x2c3634),lights:number[]=[]
  let count=0
  for(const z of CROSS) {
    const local=new Build(), shadows=new Build(),cables=new Build()
    const boards=new Build()
    const a=Math.atan(slope(z))
    for(const s of [1,-1]) {
      const t=z+s*6.16
      const x=coast(t)-(s===1?4.592:28.023)
      const yaw=a+(s===1?0:Math.PI)
      const {rod,point:p,box}=paintBoxAt(layers,x,0,t,yaw)
      rod([0,0,0],[0,6.45,0],.098,pole,.078)
      rod([0,6.207,0],[-.91,6.855,0],.081,pole,.054)
      rod([-.91,6.855,0],[-6.94,6.855,0],.058,pole)
      box(-.221,3.669,0,1.51,.435,.047,dark)
      card(shields,p,-.221,3.67,.028,1.51,.428,sign.uv(16+Math.abs(z/BLOCK)%4))
      const q=p(0,0,0)
      obstacles.disc(q[0],q[2],.109)
      contact(shadows,q[0],q[2],.56)
      for(const [tx,ty] of [[-.19,4.809],[-6.5,6.087]]) {
        box(tx,ty,0,.571,1.317,.221,0x222729)
        box(tx,ty,-.113,.629,1.366,.05,0xb39743)
        for(let i=0;i<3;i++) {
          const y=ty+(i-1)*.39
          box(tx,y+.144,.144,.33,.041,.19,dark)
          const [sx,sy,sz]=p(tx,y,.122)
          bulbs.setMatrixAt(count,new T.Matrix4().makeTranslation(sx,sy,sz))
          lights.push(z)
          count++
        }
      }
      const c=paintBoxAt(layers,x,0,t,yaw+s*signals)
      c.box(0,2.823,0,1.419,.409,.059,dark)
      card(shields,c.point,0,2.83,.038,1.416,.4,sign.uv(16))
    }
    for(let k=0;k<4;k++){
      const t=z+15+k*32
      const turn=Math.atan(slope(t))
      const x=coast(t)-16.3
      streetLight(layers,emissive,x,0,t,turn,true)
      obstacles.disc(x,t,.12)
      const v=coast(t)-4.84
      if(k%2===0) {
        streetLight(layers,emissive,v,0,t,turn+Math.PI,false)
        obstacles.disc(v,t,.13)
      } else {
        const {box,rod,point:p}=paintBoxAt(local,v,0,t,turn)
        rod([0,0,0],[0,3.26,0],.044,0x656e6b)
        box(0,.43,0,.122,.86,.127,0x8c9393)
        roundSign(boards,v,2.834,t+.09,turn,k===1?0:4)
        obstacles.disc(v,t,.067)
        if(k===1)card(boards,p,0,2.123,.086,1.042,.327,sign.uv(24))
      }
      const nearby=coast(t)+10.55
      if(k!==1 && Math.abs(t-67)>9) {
        bench(local,nearby,0,t,turn+Math.PI*.5)
        obstacles.box(nearby,t,2.02,.593,turn+Math.PI*.5,.92)
        contact(shadows,nearby,t,.831,1.47)
        if(k%2) {
          bin(local,nearby,0,t+1.611)
          obstacles.disc(nearby,t+1.611,.268,.85)
        }
      }
      if(k===2){
        const {box,point:p}=paintBoxAt(layers,x,0,t,turn)
        box(0,2.378,0,1.175,2.302,.406,dark)
        card(ads,p,0,2.368,.218,1.095,2.188)
        ads.face(p(.55,1.275,-.218),p(-.55,1.275,-.218),p(-.55,3.46,-.218),p(.55,3.46,-.218))
        obstacles.box(x,t,1.141,.435,turn)
      }
    }
    if(z<768) {
      // Short blocks with visible curbs, storm grates and overhead feeder wires.
      for(let j=0;j<4;j++) {
        const right=j===0 ? -27.37 : AVENUES[j]-5.05
        const left=AVENUES[j+1]+5.05
        const p=(u:number,dz:number,dy:number):XYZ=>[coast(z+dz)+u,elevation(u,z+dz)+dy,z+dz]
        for(let i=0;i<18;i++) {
          const a=left+(right-left)*i/18,b=left+(right-left)*(i+1)/18
          for(const s of [-1,1]) {
            const d=5.07*s
            local.face(p(a,d,-.19),p(b,d,-.19),p(b,d,.023),p(a,d,.023),0xb2aea4)
            local.face(p(a,d,.021),p(b,d,.021),p(b,d+s*.28,.018),p(a,d+s*.28,.018),0xbcb9ae)
          }
          if(i%2===0 && j<3) {
            const c=a+.133,d=b-.28
            local.face(p(c,-.051,-.017),p(c,.051,-.017),p(d,.051,-.017),p(d,-.051,-.017),0xdfb66f)
          }
        }
        for(const s of [-1,1]){
          for(let k=0;k<2;k++){
            const m=k===1 ? right-2.7:left+2.7
            const zz=z+s*5.77
            const x=coast(zz)+m,y=elevation(m,zz)
            local.rod([x,y-.08,zz],[x,y+.836,zz],.072,dark,.061)
            local.rings([x,y+.728,zz],.067,.109,0xffd351,8)
            obstacles.disc(x,zz,.07,.852)
          }
          const zz=z+s*6.129
          for(let i=0;i<3;i++){
            const u=left+(right-left)*(.237+i*.262)
            const x=coast(zz)+u,y=elevation(u,zz)
            if(s===1 && i===1) {
              streetLight(local,emissive,x,y,zz,Math.PI*.5,false)
              obstacles.disc(x,zz,.129)
            } else if((j+Math.abs(z/BLOCK)+i)%4===1) {
              bin(local,x,y,zz,j%2===0?0xc57124:0x70827a)
              obstacles.disc(x,zz,.253,.853)
            }
          }
        }
      }
      // Directional sign, bus shelter, street furniture.
      const m=z+29,x=coast(m)-16.3
      const {rod,box,point:p}=paintBoxAt(layers,x,0,m,a)
      rod([0,0,0],[0,6.144,0],.102,pole)
      box(1.639,5.627,0,3.801,1.681,.136,dark)
      card(shields,p,1.639,6.045,.082,3.78,.803,sign.uv(20))
      card(shields,p,1.639,5.21,.082,3.78,.803,sign.uv(21))
      obstacles.disc(x,m,.113)
      const t=z+47.8,cx=coast(t)-29.1
      if(z%256===0){
        const angle=Math.atan(slope(t))+Math.PI*.5
        const {box:frame,point:at}=paintBoxAt(local,cx,0,t,angle)
        for(const s of [-1,1])frame(2.6*s,1.326,-.668,.117,2.72,.13,dark)
        frame(0,2.71,0,5.87,.171,1.96,0x384459)
        frame(0,1.583,-.712,5.3,.287,.079,0x245477)
        frame(2.14,1.391,.029,.147,2.527,1.277,0x324552)
        bench(local,cx,0,t,angle)
        card(boards,at,0,2.528,1,2.17,.399,sign.uv(43))
        obstacles.box(cx,t,5.4,1.382,angle,2.91)
      }
      for(const u of AVENUES.slice(1)) {
        const wireOn=u<-199
        for(let k=0;k<4;k++){
          const side = u+5.73
          const v=z+6.9+32*k
          const pos=coast(v)+side, y=elevation(side,v)
          const turn=Math.atan(slope(v))
          streetLight(local,emissive,pos,y,v,turn+Math.PI,false)
          obstacles.disc(pos,v,.141)
          if (wireOn){
            local.box([pos,y+6.5,v],[1.667,.105,.136],dark,turn)
            for(let j=0;j<3;j++){
              const off=(j-1)*.66
              const d=v+32
              const yy=elevation(side,d)
              const a:XYZ=[pos+off,y+6.59,v]
              const b:XYZ=[coast(d)+side+off,yy+6.59,d]
              wire(cables,a,b,.56+j*.21,.014)
              if(j===0 && k%2===1){
                const e=side-13
                wire(cables,a,[coast(v)+e,elevation(e,v)+6.65,v],.62,.023)
                local.rings([pos-.31,y+5.683,v],.304,.756,0x778387)
              }
            }
          }
          if(k===0) {
            const {box,point:p}=paintBoxAt(local,pos,y,v,turn)
            box(0,3.523,.092,1.694,.535,.081,dark)
            card(boards,p,0,3.524,.139,1.67,.501,sign.uv(pick(rng,[17,18,19,21,29,41])))
          }
          if(k===2 || k===3){
            const x=coast(v)-.31+u-6.12,zz=v+.68
            bin(local,x,elevation(x-coast(zz),zz),zz,pick(rng,[0xd66f24,0x329e8a,0x485a49]))
            obstacles.disc(x,zz,.234,.87)
          }
        }
      }
    }
    detail.register(local.mesh(scene,steel),147)
    detail.register(shadows.mesh(scene,ao,false),94)
    detail.register(boards.mesh(scene,sign.mat,false),179)
    detail.register(cables.mesh(scene,steel,false),201)
  }
  bulbs.frustumCulled=false
  scene.add(bulbs)
  layers.mesh(scene,steel)
  emissive.mesh(scene,backlit,false)
  shields.mesh(scene,sign.mat,false)
  ads.mesh(scene,clockBoard(),false)
  function animate(clock:number) {
    for(let i=0;i<count;i++)bulbs.setColorAt(i,signal(clock,lights[i])===i%3 ? activeColors[i%3]:off)
    bulbs.instanceColor!.needsUpdate=true
  }
  animate(0)
  return animate
}
