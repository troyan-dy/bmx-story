import * as T from 'three'
import { coast, elevation, slope } from '../core/map.ts'
import { clamp, pick, random, TAU, wrap } from '../core/math.ts'
import type { Point } from '../core/math.ts'
import type { Obstacles } from '../core/obstacles.ts'
import type { Assets } from '../gfx/assets.ts'
import { pbr, vec, Y } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { Build } from './build.ts'
import { contactMaterial } from './props.ts'
import { personGroup, ROLL, RUN, WAIT, WALK } from './gait.ts'

function commuter() {
  const bike=new Build()
  const color=0xd3762f,dark=0x30363a
  const rear:XYZ=[0,.328,-.46],front:XYZ=[0,.328,.605]
  for(const z of [-.46,.605]) {
    const tire=new T.TorusGeometry(.309,.023,6,36)
    bike.stamp(tire,new T.Matrix4().makeRotationY(Math.PI*.5).setPosition(0,.328,z),0x212324)
    for(let i=0;i<12;i++){
      const a=TAU*i/12
      bike.rod([0,.328,z],[0,.328+.295*Math.cos(a),z+.295*Math.sin(a)],.0025,0xa9aea9,.003,3)
    }
  }
  bike.rod(rear,[0,.331,0],.014,color)
  bike.rod(rear,[0,.662,-.084],.014,color)
  bike.rod([0,.331,0],[0,.887,-.15],.024,dark)
  bike.rod([0,.331,0],[0,.713,.483],.028,color)
  bike.rod([0,.665,-.094],[0,.797,.45],.023,color)
  bike.rod(front,[0,.984,.414],.023,dark)
  bike.rod([-.324,.985,.466],[.324,.985,.466],.017,0x151818)
  bike.rod([0,.967,.41],[0,.987,.47],.021,dark)
  bike.ellipsoid([0,.875,-.124],[.077,.026,.148],0x272525,12)
  bike.rod([-.086,.337,0],[.086,.337,0],.089,dark,.089,10)
  const mesh=new T.InstancedMesh(bike.finish(),pbr(0xffffff,.48,.43,{vertexColors:true}),48)
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

interface Actor {
  u:number; z:number; dir:number; type:number; body:number; speed:number; height:number; phase:number
  skin:T.Color; top:T.Color; shorts:T.Color; hair:number; idle:number
}

export function crowd(scene:T.Scene,assets:Assets,world:Obstacles,quality:number) {
  const rand=random(0xe3aa)
  const actors:Actor[]=[]
  const skin=[0xb27351,0xce8769,0x854c35,0x653a2d,0xc97957,0x9d5a39,0xd9906f,0xf2bd94]
  const top=[0xce4830,0x2d836f,0xe5643a,0x233d63,0x181e23,0xe5e2d9,0xd8b3a5,0xfaba31,0x319fa5,0xeae3d6,0xc43b56]
  function add(u:number,z:number,dir:number,action:number) {
    const body=action===ROLL?0:rand()<.49?0:1
    const speed = action===RUN ? rand(2.84,3.83):action===WALK ? rand(1.11,1.52) : action===ROLL ? rand(4.21,6.11) : 0
    actors.push({u,z,dir,type:action,body,speed,height:rand(.93,1.05),phase:rand(),hair:rand(.3,2.2),idle:rand(0,TAU),
      skin:new T.Color(pick(rand,skin)),top:new T.Color(pick(rand,top)),shorts:new T.Color(pick(rand,[0x172842,0x363330,0x2d364b,0x434d56,0x2d5565,0x192129,0xe1b566])),
    })
  }
  for(let i=0;i<122;i++) {
    const s=i%2 ? -1 : 1
    const z=rand(-808,808)
    add(s>0?rand(3.2,4.23):rand(8.81,9.38),z,s,i%4===0 ? RUN:WALK)
    if(i%5===1)add(4.79,z+.19,s,WALK)
  }
  for(let i=0;i<24;i++)add(-1.07,i*69-796,1,ROLL)
  for(let i=0;i<68;i++)add(-31.23,rand(-796,796),i%2===0?1:-1,WALK)
  for(let i=0;i<95;i++)add(pick(rand,[-100.61,-113.24,-199.36,-214.17,-297.6,-312.48]),rand(-796,796),i%2?-1:1,WALK)
  for(let i=0;i<155;i++)add(rand(17.6,42.15),rand(-787,787),1,WAIT)
  for(let i=0;i<49;i++)add(rand(43.6,46.6),rand(-791,791),i%2===0?1:-1,i%4===1?RUN:WALK)
  for(let k=-6;k<7;k++) {
    const z=k*128+67
    if(k%2===0) {
      add(14,z+1,1,WAIT)
      add(13.13,z-2.27,-1,WAIT)
    }
  }
  const cap=144
  const people=assets.people.map(data=>personGroup(data,cap))
  const bikes=commuter()
  const mat=contactMaterial()
  mat.vertexColors=false
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI*.5),mat,cap*2)
  shade.frustumCulled=false
  scene.add(...people.map(p=>p.mesh),bikes,shade)
  const matrix=new T.Matrix4(),rot=new T.Quaternion(),pos=vec(),scale=vec()
  const counts=[0,0]
  function draw(view:Point,forward:T.Vector3,clock:number,player:Point) {
    counts.fill(0)
    let nb=0,ns=0
    for(const a of actors) {
      const z=wrap(a.z+clock*a.speed*a.dir+820,1640)-820
      if(Math.abs(z-view.z)>148)continue
      const x0=coast(z)+a.u
      const dx=x0-view.x,dz=z-view.z,d2=dx*dx+dz*dz
      const range=quality===0?63:quality===1?91:134
      if(d2<8.7 || d2>range*range || (d2>324 && dx*forward.x+dz*forward.z<0))continue
      const group=people[a.body],i=counts[a.body]
      if(i>=cap)continue
      let yaw=a.type===WAIT ? a.idle : Math.atan(slope(z)) + (a.dir<0 ? Math.PI:0)
      let x=x0
      if(a.type===WAIT && world.contains(x,z,0,.24))continue
      if(a.type!==ROLL){
        if(a.u<0 && world.contains(x,z,0,.39))x+=.845
        const bypass=clamp(1.52-Math.abs(x-player.x))*clamp(1.7-Math.abs(z-player.z)*.42)
        if(bypass>0) {
          x+=bypass*(x>player.x?1:-1)
          yaw+=bypass*.21
        }
      }
      const y=elevation(x-coast(z),z)
      const phase=a.phase+(a.type===WAIT?clock*.17:a.speed*clock/[1.35,2.36,1,5.1][a.type])
      pos.set(x,y+.012,z)
      const height=a.height
      scale.set(height,height,height)
      rot.setFromAxisAngle(Y,yaw)
      matrix.compose(pos,rot,scale)
      group.mesh.setMatrixAt(i,matrix)
      group.mesh.setColorAt(i,a.skin)
      group.top.setXYZ(i,a.top.r,a.top.g,a.top.b)
      group.bottom.setXYZ(i,a.shorts.r,a.shorts.g,a.shorts.b)
      group.time.setXYZW(i,a.type,phase,a.hair,0)
      counts[a.body]++
      if(a.type===ROLL)bikes.setMatrixAt(nb++,matrix)
      if(d2<3100) {
        matrix.compose(pos.set(x,y+.026,z),rot,scale.set(.91,1,a.type===ROLL?1.99:.94))
        shade.setMatrixAt(ns++,matrix)
      }
    }
    function commit(m:T.InstancedMesh,n:number) {
      m.visible=!!n
      m.count=n
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
    for(let j=0;j<2;j++) {
      const group=people[j]
      commit(group.mesh,counts[j])
      group.top.needsUpdate=group.bottom.needsUpdate=group.time.needsUpdate=true
    }
    commit(shade,ns)
    commit(bikes,nb)
  }
  return {draw}
}
