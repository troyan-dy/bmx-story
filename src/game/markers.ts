import * as T from 'three'
import { LOOKOUTS, ground } from '../core/map.ts'
import { distance } from '../core/math.ts'
import type { Point } from '../core/math.ts'
import type { Challenge } from '../core/routes.ts'
import { print } from '../gfx/assets.ts'

function beaconMap(mode:'photo'|'gate'|'finish') {
  return print(256,256,(c,w,h)=>{
    c.translate(w*.5,h*.5)
    c.beginPath()
    c.arc(0,0,105,0,2*Math.PI)
    c.fillStyle=mode==='photo'?'#004740':'#ffc637'
    c.fill()
    c.lineWidth=7
    c.strokeStyle='#fffae7'
    c.stroke()
    c.fillStyle=c.strokeStyle=mode==='photo'?'#ffeb9b':'#182520'
    c.lineWidth=11
    c.lineJoin='round'
    c.lineCap='round'
    c.beginPath()
    if(mode==='photo'){
      c.moveTo(-53,-29);c.lineTo(-27,-29);c.lineTo(-17,-44);c.lineTo(17,-44);c.lineTo(27,-29)
      c.lineTo(53,-29);c.lineTo(53,42);c.lineTo(-53,42);c.closePath()
      c.stroke()
      c.beginPath()
      c.arc(0,5,21,0,Math.PI*2);c.stroke()
    }else if(mode==='gate'){
      c.lineWidth=23
      c.moveTo(-46,18);c.lineTo(0,-29);c.lineTo(46,18);c.stroke()
    }else{
      c.strokeRect(-54,-42,108,84)
      for(let j=0;j<4;j++)for(let i=0;i<5;i++)if((i+j)%2===0)c.fillRect(-54+i*21.6,-42+j*21,21.6,21)
    }
  })
}

export function markers(scene:T.Scene) {
  const postMat=new T.SpriteMaterial({map:beaconMap('photo'),depthWrite:false})
  const decals=LOOKOUTS.map(p=>{
    const mesh=new T.Sprite(postMat.clone())
    mesh.position.set(p.x,ground(p.x,p.z)+1.88,p.z)
    scene.add(mesh)
    return mesh
  })
  const gate=new T.Group()
  const icon=new T.Sprite(new T.SpriteMaterial({map:beaconMap('gate'),depthWrite:false}))
  const finish=beaconMap('finish'),normal=icon.material.map
  gate.add(icon)
  const t=print(32,512,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,0,h)
    gradient.addColorStop(0,'rgba(255,235,118,0)')
    gradient.addColorStop(1,'#ffb22b')
    c.fillStyle=gradient
    c.fillRect(0,0,w,h)
  })
  const stripe=new T.MeshBasicMaterial({map:t,transparent:true,side:T.DoubleSide,depthWrite:false,opacity:.37})
  const halo=new T.Mesh(new T.CylinderGeometry(1,1,2.9,48,1,true),stripe)
  halo.position.y=1.45
  gate.add(halo)
  const ring=new T.Mesh(new T.RingGeometry(.938,1,64),new T.MeshBasicMaterial({color:0xffcb43,transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false}))
  ring.rotation.x=-Math.PI*.5
  ring.position.y=.068
  gate.add(ring)
  scene.add(gate)
  function draw(clock:number,location:Point,challenge:Challenge,seen:boolean[],visible:boolean) {
    const next=challenge.next
    gate.visible=visible&&!!next
    if(gate.visible&&next&&challenge.course) {
      const d=distance(location,next)
      gate.position.set(next.x,ground(next.x,next.z),next.z)
      const size=Math.max(1.49,d*.055)
      icon.material.map=challenge.gateIndex===challenge.course.gates.length-1 ? finish:normal
      icon.scale.setScalar(size)
      icon.position.y=2.69+size*.47+.155*Math.sin(clock*3.35)
      halo.scale.set(next.radius,1,next.radius)
      ring.scale.set(next.radius,next.radius,1)
    }
    for(let i=0;i<decals.length;i++) {
      const sprite=decals[i]
      const dist=distance(location,sprite.position)
      sprite.visible=visible && !challenge.active && !seen[i] && dist<76
      if(!sprite.visible)continue
      const spot=LOOKOUTS[i]
      const size=Math.max(1.09,dist*.042)
      sprite.position.y=ground(spot.x,spot.z)+1.44+size*.42+.099*Math.sin(clock*2.39)
      sprite.scale.setScalar(size)
      sprite.material.opacity=Math.min(1,(76-dist)*.096)
    }
  }
  return {draw}
}
