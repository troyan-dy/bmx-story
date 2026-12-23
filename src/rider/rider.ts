import * as T from 'three'
import { clamp, smooth } from '../core/math.ts'
import type { Ride } from '../core/ride.ts'
import { TIRE, REAR } from '../core/ride.ts'
import type { Assets } from '../gfx/assets.ts'
import { radial } from '../gfx/assets.ts'
import { node, vec, Y } from '../gfx/shape.ts'
import { bicycle } from './bicycle.ts'
import { armatureAngles, stance } from './stance.ts'
import { body, joint, LOWER_ARM, SHIN, THIGH, UPPER_ARM } from './body.ts'
import { glove, helmet, KITS, shorts, sock, thigh, top, trainer } from './kit.ts'

const down = vec(0,-1,0)
const tmp = vec(), pivot=vec(), delta=vec(), pole=vec()
const neck=vec(), head=vec(), pelvis=vec(), h=vec(), k=vec(), a=vec()
const base=new T.Quaternion(), pitch=new T.Quaternion()
const material = (map:T.Texture,opacity:number)=>new T.MeshBasicMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,opacity,map,color:0x140e0b,
})

export function rider(scene:T.Scene, assets:Assets) {
  const root=node(scene), mount=node(root), figure=node(mount)
  const bike = bicycle(mount)
  const skin=body(figure,assets)
  const {shirt,sleeves,setKit}=top(figure)
  const cap=helmet(figure)
  const waist=shorts(figure)
  const legs=[thigh(figure,-1),thigh(figure,1)]
  const socks=[sock(figure),sock(figure)]
  const shoes=[trainer(figure,-1),trainer(figure,1)]
  const gloves=[glove(figure,-1),glove(figure,1)]
  const occlusion=node(scene)
  const aoMap=radial([[0,'#000f'],[.28,'#0009'],[.67,'#0002'],[1,'#0000']])
  const ao=[.39,.9,.9].map((v,i)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(i?.24:1.55,i?.58:2.55),material(aoMap,v))
    mesh.rotation.x=-Math.PI*.5
    mesh.position.set(0,.009,i===0 ? 0 : i===1 ? REAR : .666)
    occlusion.add(mesh)
    return mesh
  })

  function kit(index:number) {
    setKit(index)
    bike.paint.color.set(KITS[index].frame)
  }
  function update(b:Ride, fpv=false) {
    const yaw = Math.PI-b.yaw
    const bob = Math.sin(b.phase)
    const push = b.pedaling
    const stand = b.sprint * (1-b.manual)
    const roll = bob*push*(.014+stand*.066)
    const bounce = b.compression*.088
    const idle = smooth(1.65,.08,Math.abs(b.speed))*(b.inAir ? 0 : 1)
    const speed = clamp(Math.abs(b.speed)/13)
    root.position.set(b.x,b.y,b.z)
    root.rotation.set(0,yaw,0)
    mount.rotation.set(-b.pitch-b.manual*.62,0,b.lean+roll+idle*.056,'ZXY')
    pivot.set(0,TIRE,b.manual*REAR)
    mount.position.copy(pivot).sub(tmp.copy(pivot).applyQuaternion(mount.quaternion))
    mount.position.y+=TIRE*(Math.cos(mount.rotation.z)/Math.max(.67,Math.cos(b.pitch))-1)
    occlusion.rotation.set(-b.pitch,yaw,0,'YXZ')
    occlusion.position.set(b.x,b.y-b.altitude+.009,b.z)
    occlusion.visible=b.altitude<1.6
    ao[0].material.opacity=.39/(1+b.altitude*4)
    ao[1].material.opacity=.82/(1+b.altitude*18)
    ao[2].material.opacity=.82*(1-b.manual)/(1+b.altitude*18)
    bike.pose(b)
    const air = b.inAir ? clamp(b.altitude*1.6) : 0
    const tilt = stance(speed,stand,air,b.manual)-b.braking*.064
    pelvis.set(.013*bob*push + idle*.049,
      1.006+.012*push*Math.cos(b.phase*2) + stand*.085 - bounce - idle*.096 + air*.034,
      -.154+stand*.094+idle*.155+.025*air)
    waist.position.copy(pelvis)
    waist.rotation.set(tilt*.46,0,.033*bob*push)
    shirt.position.copy(pelvis)
    shirt.rotation.set(tilt+.005*Math.sin(b.clock*3),-b.steer*.13,.033*bob*push-.11*b.lean,'YXZ')
    neck.set(0,.546,.003).applyQuaternion(shirt.quaternion).add(pelvis)
    head.copy(neck).add(delta.set(0,.096,.038).applyAxisAngle(tmp.set(1,0,0),tilt*.53))
    cap.position.copy(head)
    cap.rotation.set(.094+speed*.04,-b.steer*.27+.046*Math.sin(b.clock*1.29),-.39*b.lean,'YXZ')
    skin.head(neck,head,cap.quaternion)

    for(let i=0;i<2;i++) {
      const s=i*2-1, foot=shoes[i], sockMesh=socks[i]
      foot.rotation.x=.066+.127*s*Math.cos(b.phase)
      foot.position.copy(bike.feet[i]).add(delta.set(0,.113,-.085).applyQuaternion(foot.quaternion))
      if (s===1) {
        foot.position.lerp(tmp.set(.25,.089,.063),idle)
        foot.rotation.x*=1-idle
      }
      h.set(.1*s,0,0).add(pelvis)
      a.copy(foot.position)
      joint(k,h,a,pole.set(.126*s,0,1),THIGH,SHIN)
      legs[i].position.copy(h)
      legs[i].quaternion.setFromUnitVectors(down,tmp.subVectors(k,h).normalize())
      sockMesh.position.copy(a)
      sockMesh.quaternion.setFromUnitVectors(Y,tmp.subVectors(k,a).normalize())
      skin.leg(s,h,k,a)

      const hand=gloves[i]
      hand.position.copy(bike.hands[i])
      if (b.spin>0 && b.spin<1) {
        const release=Math.min(1,Math.sin(b.spin*Math.PI)*4)
        hand.position.lerp(tmp.set(s*.339,1.08+.07*Math.sin(b.spin*Math.PI),.475),release)
      }
      hand.rotation.set(-.05,s*.14-b.steer*.17,.03*s)
      h.set(.197*s,.461,.002).applyQuaternion(shirt.quaternion).add(pelvis)
      a.set(.004*s,.051,-.071).applyQuaternion(hand.quaternion).add(hand.position)
      armatureAngles(h,a,s,pole)
      // A small clavicle protraction keeps both hands in reach at full lock.
      const reach=h.distanceTo(a)
      if(reach>UPPER_ARM+LOWER_ARM-.008) h.lerp(a,1-(UPPER_ARM+LOWER_ARM-.008)/reach)
      joint(k,h,a,pole,UPPER_ARM,LOWER_ARM)
      if(fpv){
        // Keep the near shoulder behind the wider cockpit lens.
        k.copy(a).add(delta.set(.105*s,.026,-.26).normalize().multiplyScalar(LOWER_ARM))
        h.copy(k).add(delta.set(.071*s,.026,-.26).normalize().multiplyScalar(UPPER_ARM))
      }
      sleeves[i].position.copy(h)
      sleeves[i].quaternion.setFromUnitVectors(down,tmp.subVectors(k,h).normalize())
      skin.arm(s,h,k,a)
    }
    cap.visible = !fpv
    shirt.visible = !fpv
    skin.cockpit.value=fpv ? 1 : 0
    sleeves.forEach(s=>s.visible=!fpv)
    waist.visible=!fpv
    // Keep arms and legs, with the head behind the camera near plane in cockpit view.
    base.copy(mount.quaternion)
    pitch.copy(root.quaternion)
  }
  function eye(out:T.Vector3) {
    return out.copy(head).add(tmp.set(0,.069,.17)).applyQuaternion(base).add(mount.position)
      .applyQuaternion(pitch).add(root.position)
  }
  return {root,update,kit,eye,figure,bike,occlusion}
}
