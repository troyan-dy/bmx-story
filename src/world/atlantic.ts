import * as T from 'three'
import { pick, random, TAU, wrap } from '../core/math.ts'
import { SEA } from '../core/map.ts'
import { vec } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { Build } from './build.ts'
import { solidMat, stoneGeometry } from './props.ts'

function sailboat(secondary:number) {
  const sail=new Build()
  const b:XYZ=[0,1.67,-4.06],a:XYZ=[0,14.73,-1.03],c:XYZ=[0,1.47,6.17]
  sail.face([0,1.79,-.938],c,a,[0,14.5,-1],0xf1eddd)
  sail.face([0,1.87,-1.31],[0,13.07,-1.36],b,[0,1.7,-4.01],secondary)
  sail.rod([0,-.013,-1.15],a,.092,0x64645b)
  sail.rod(a,c,.033,0x7d7a72)
  sail.rod([0,1.78,-1.03],c,.077,0xeed4b8)
  sail.ellipsoid([0,.31,0],[1.518,1.037,6.52],0xefe9d8,12)
  sail.ellipsoid([0,.29,0],[1.536,.612,6.58],secondary,12)
  sail.box([0,1.27,0],[1.91,.735,3.98],0xb4bdc1)
  sail.box([0,1.54,0],[1.817,.464,3.55],0x204153)
  return sail.finish()
}

function wingGeometry() {
  const wings=new Build()
  wings.face([-.012,0,-.114],[-.011,0,.187],[.442,.139,.108],[.432,.141,-.099],0xfafff7)
  wings.face([.432,.141,-.099],[.442,.139,.108],[.926,-.039,-.242],[.814,-.042,-.249],0x99928a)
  return wings.finish()
}

export function atlantic(scene:T.Scene) {
  const rng=random(0xff32)
  const mat=solidMat()
  const geos=[0xb96c47,0x3673a8,0xfcf1de].map(sailboat)
  const boats = Array.from({length:26},()=>{
    const ship=new T.Mesh(pick(rng,geos),mat)
    const s=rng(.54,1.68)
    ship.scale.setScalar(s)
    ship.position.x=rng(182,868)
    ship.position.z=rng(-1500,1500)
    ship.rotation.y=pick(rng,[-.34,2.77,-.12,3.481])
    scene.add(ship)
    return {ship,start:ship.position.z,speed:rng(1.7,3.62)*Math.cos(ship.rotation.y)}
  })
  const rocky=new Build()
  const shapes=[100,293,384,773].map(stoneGeometry)
  for(const [x,z,r] of [[1520,-816,94],[1445,-754,40],[2250,396,136],[2514,569,54],[1410,1408,96],[1550,1319,38]]){
    for(let i=0;i<16;i++){
      const p=vec(x+rng(-r,r),SEA-r*.16,z+rng(-r,r))
      const q=new T.Quaternion().setFromEuler(new T.Euler(rng(-.26,.26),rng(0,TAU),rng(-.31,.31)))
      const s=vec(rng(.4,1.32)*r,rng(.33,.96)*r,rng(.36,.86)*r)
      rocky.stamp(pick(rng,shapes),new T.Matrix4().compose(p,q,s),0x424e47)
    }
  }
  const cliff=solidMat()
  cliff.fog=false
  cliff.color.setHex(0x758993)
  cliff.emissive.setHex(0x748e98)
  cliff.emissiveIntensity=.61
  rocky.mesh(scene,cliff,false)
  const wings=new T.InstancedMesh(wingGeometry(),mat,88)
  const birdHead=new Build().ellipsoid([0,0,0],[.088,.091,.357],0xdbdad4,8)
  birdHead.ellipsoid([0,.071,.282],[.074,.089,.129],0xf4f5ef,7)
  birdHead.ellipsoid([0,.035,.398],[.035,.035,.095],0xf3b24a,6)
  const birds=new T.InstancedMesh(birdHead.finish(),mat,44)
  wings.frustumCulled=birds.frustumCulled=false
  scene.add(birds,wings)
  const paths=Array.from({length:44},()=>({origin:rng(-950,950),r:rng(19,81),h:rng(4.6,26),s:rng(.47,1.03),t:rng(0,TAU)}))
  const m=new T.Matrix4(),local=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),pivot=vec(),scale=vec()
  return function(clock:number) {
    for(const {ship,start,speed} of boats) {
      ship.position.z=wrap(start+clock*speed+1610,3220)-1610
      ship.position.y=SEA+.115*Math.sin(clock*1.29+start)
      ship.rotation.z=.064*Math.sin(.984*clock+start)
    }
    paths.forEach(({origin,r,h,s,t},i)=>{
      const a=clock*6.7/r+t,yaw=Math.PI*.5-a
      pivot.set(66+r*Math.sin(a),h+Math.cos(a*4.85)*1.8,origin+r*Math.cos(a))
      q.setFromEuler(e.set(.023,yaw,-.151,'YXZ'))
      m.compose(pivot,q,scale.setScalar(s))
      birds.setMatrixAt(i,m)
      const beat=.456*Math.sin(clock*7.52+t)*Math.max(0,Math.sin(clock*1.091+t))
      for(const side of [-1,1]){
        local.makeRotationZ(side*beat)
        local.scale(scale.set(side,1,1))
        wings.setMatrixAt(i*2+(side>0?1:0),local.premultiply(m))
      }
    })
    birds.instanceMatrix.needsUpdate=wings.instanceMatrix.needsUpdate=true
  }
}
