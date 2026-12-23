import * as T from 'three'
import { angle, clamp, damp, mix, smooth } from '../core/math.ts'
import { coast, elevation, ground } from '../core/map.ts'
import type { Ride } from '../core/ride.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { vec } from '../gfx/shape.ts'

export const CAMERAS=['Погоня','Спорт','От первого лица']
export const photoSettings = ()=>({distance:4.3,yaw:.73,angle:.094,height:.89,roll:0,zoom:47,exposure:1,aperture:0,warmth:0})
export type View = 'ride' | 'menu' | 'photo' | 'finish'
const eye=vec(),target=vec(),center=vec(),dir=vec(),side=vec(),goal=vec()
export class Director {
  camera=new T.PerspectiveCamera(54,16/9,.089,5400)
  photo=photoSettings()
  dragYaw=0
  dragPitch=0
  dragging=false
  lookBack=false
  releaseAt=0
  mode=0
  private facing=0
  private tilt=0
  private roll=0
  private distance=0
  private focusY=0
  private field=52
  private first=true
  private lastMode=-1
  private lastView:View='menu'

  reset(){
    this.first=true
    this.dragPitch=this.dragYaw=0
    this.lookBack=false
    this.dragging=false
  }
  orbit(dx:number,dy:number,photo:boolean) {
    if(photo) {
      this.photo.yaw-=dx*.006
      this.photo.angle=clamp(this.photo.angle+dy*.004,-.51,1.35)
    }else{
      this.dragYaw=angle(this.dragYaw-dx*.006)
      this.dragPitch=clamp(this.dragPitch+dy*.0037,-.245,.72)
      this.releaseAt=.78
    }
  }

  update(b:Ride,dt:number,view:View,world:Obstacles,time:number) {
    const cam=this.camera, portrait=cam.aspect<1
    const speed=smooth(.2,15,Math.abs(b.speed))
    const snap = this.first||this.lastMode!==this.mode||view!==this.lastView
    this.first=false
    this.lastMode=this.mode
    this.lastView=view
    const ease=(a:number,v:number,t:number)=>snap?v:damp(a,v,t,dt)
    this.releaseAt-=dt
    if(!this.dragging && this.releaseAt<=0) {
      this.dragYaw=damp(this.dragYaw,0,4.7,dt)
      this.dragPitch=damp(this.dragPitch,0,4.7,dt)
    }
    cam.clearViewOffset()
    let bias=0
    const cycling=view==='ride'
    const fpv=this.mode===2 && cycling && !this.lookBack
    const sport=this.mode===1 && cycling
    const home=view==='menu'
    const finish=view==='finish'
    const photo=view==='photo'
    const cfg=this.photo
    const terrace=cycling ? smooth(-585,-565,b.u)*(1-smooth(-548,-540,b.u))*
      smooth(-30,-25,b.z)*(1-smooth(-11,-5,b.z))*Math.max(0,Math.sin(b.yaw)):0
    const move=home?.493+.16*Math.sin(time*.089):finish?2.16+.16*Math.sin(time*.31):this.lookBack?Math.PI:this.dragYaw
    const desired=b.yaw+(photo ? cfg.yaw:fpv?clamp(move,-1.47,1.47):move)
    this.facing=angle(ease(this.facing,this.facing+angle(desired-this.facing),this.lookBack||this.dragging||fpv||photo?29:7.8))
    const f=this.facing
    dir.set(Math.sin(f),0,-Math.cos(f))
    side.set(Math.cos(f),0,Math.sin(f))
    const dYaw=angle(this.facing-b.yaw)
    const incident=Math.max(0, 1-(b.clock-b.lastBump)*3.1)
    const shake=incident*.021*Math.sin(b.clock*84)
    const basis= b.y-b.altitude*.32
    this.focusY=ease(this.focusY,basis,19)
    const grade=clamp(b.pitch,-.39,.38)*Math.cos(dYaw)
    this.tilt=ease(this.tilt,grade,4.1)
    const roll=photo?cfg.roll:home ? .012*Math.sin(.28*time) : finish?.027:-b.lean*(fpv?.185:.056)+shake*.42
    this.roll=ease(this.roll,roll,9)
    let fov=photo ? cfg.zoom : fpv ? 76+speed*7 : home||finish ? 45.4 : sport?47+speed*8:51+speed*9
    if(portrait)fov+=fpv?7:home?13:10
    this.field=ease(this.field,fov,4.4)
    if(fpv){
      const shakeY=.012*Math.sin(b.phase*2)*b.pedaling
      eye.set(b.x,this.focusY+1.482+shakeY-b.compression*.071+shake,b.z)
      eye.addScaledVector(side,b.lean*.38)
      const tip=this.tilt*.87-.247-this.dragPitch+b.manual*.1
      target.copy(eye).add(dir)
      target.y+=Math.tan(tip)
    } else {
      center.set(b.x,this.focusY+(photo ? cfg.height:.966),b.z)
      const dist=photo?cfg.distance:home?3.5+.18*Math.cos(.156*time):finish?3.9:sport?3.13:4.23+.46*speed
      const lift=photo?cfg.angle:home?.106+.048*Math.sin(time*.15):finish?.099:(sport?.155:.238)+this.dragPitch+.38*terrace
      const elev=clamp(lift-this.tilt*.87,-.22,1.39)
      const space=dist*(portrait&&!photo?1.17:1)
      goal.copy(center).addScaledVector(dir,-space*Math.cos(elev))
      goal.y+=Math.sin(elev)*space
      if(sport)goal.addScaledVector(side,.29)
      // Approximate a swept camera sphere. Cut in rapidly and ease out once clear.
      let allowed=1
      for(let i=2;i<=16;i++){
        const t=i/16
        const x=mix(center.x,goal.x,t),z=mix(center.z,goal.z,t)
        const y=mix(center.y,goal.y,t)-elevation(x-coast(z),z)
        if(world.contains(x,z,y,.14)) {allowed=Math.max(.16,t-.088);break}
      }
      this.distance=Math.min(allowed,ease(this.distance,allowed,5.75))
      eye.lerpVectors(center,goal,this.distance)
      eye.y=Math.max(eye.y,ground(eye.x,eye.z)+.264)
      const closeness=1-this.distance
      eye.y+=closeness*.73
      target.copy(center)
      if(!photo) {
        const ahead=home||finish?.12:2.6+speed*1.65
        target.addScaledVector(dir,ahead)
        target.y+=ahead*(this.tilt*.95-.003)+shake*.48+b.manual*.22+(sport?.15:0)+closeness*.38
        target.y-=this.dragPitch*ahead*.81
      }
      if(home||finish)bias=portrait?.04:.172
      if(home&&portrait)target.y-=.03
    }
    cam.position.copy(eye)
    cam.lookAt(target)
    cam.rotateZ(this.roll)
    cam.fov=this.field
    cam.near=fpv?.049:.096
    if(bias)cam.setViewOffset(cam.aspect*1000,1000,-bias*1000*cam.aspect,portrait?-21:-54,cam.aspect*1000,1000)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return {fpv, focus:eye.distanceTo(center), blur:cycling?speed*speed*(.124+b.sprint*.26):0}
  }
}
