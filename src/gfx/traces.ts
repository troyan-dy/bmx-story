import * as T from 'three'
import { REAR } from '../core/ride.ts'
import type { Ride } from '../core/ride.ts'
import { beachEdge, ground, rampHeight } from '../core/map.ts'
import { clamp, random } from '../core/math.ts'
import { vec } from './shape.ts'
import { PAVEMENT } from './reflections.ts'

const LENGTH=360
const DROPS=180
/** Dynamic ribbons are stored in a ring. No line segment is drawn across jumps,
 * teleportation, or between two visits to a surface. */
export function traces(scene:T.Scene) {
  const pos=new T.BufferAttribute(new Float32Array(LENGTH*4*3),3).setUsage(T.DynamicDrawUsage)
  const dye=new T.BufferAttribute(new Float32Array(LENGTH*4*4),4).setUsage(T.DynamicDrawUsage)
  const birth=new Float32Array(LENGTH).fill(-1000)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',pos)
  geo.setAttribute('color',dye)
  const indices=[]
  for(let i=0;i<LENGTH;i++){
    const j=i*4
    indices.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  geo.setIndex(indices)
  const mat=new T.MeshBasicMaterial({transparent:true,vertexColors:true,side:T.DoubleSide,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  mesh.layers.set(PAVEMENT)
  scene.add(mesh)
  const rand=random(0xecec49)
  const droplets = new T.BufferGeometry()
  const origin=new T.BufferAttribute(new Float32Array(DROPS*3),3).setUsage(T.DynamicDrawUsage)
  const velocity=new T.BufferAttribute(new Float32Array(DROPS*3),3).setUsage(T.DynamicDrawUsage)
  const types=new T.BufferAttribute(new Float32Array(DROPS*3).fill(-100),3).setUsage(T.DynamicDrawUsage)
  droplets.setAttribute('position',origin)
  droplets.setAttribute('velocity',velocity)
  droplets.setAttribute('birth',types)
  const now={value:0}
  const particles=new T.Points(droplets,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:now},
    vertexShader:/* glsl */`
      attribute vec3 velocity;
      attribute vec3 birth;
      uniform float clock;
      varying vec4 tint;
      void main(){
        float t=clock-birth.x;
        vec3 p=position+velocity*t-vec3(0.,4.905*t*t,0.);
        float sand=birth.y;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(birth.z*16./max(1.,-mv.z),1.,12.);
        vec3 shade=mix(vec3(.94,1.,1.16),vec3(.59,.43,.251),sand);
        float life=1.-smoothstep(.056,.474,t);
        tint=vec4(shade,mix(.51,.73,sand)*life);
        if(t<0. || p.y<position.y-.04)gl_Position=vec4(2.,2.,2.,1.);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec4 tint;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=tint;
        gl_FragColor.a*=1.-smoothstep(.111,.5,r);
      }`
  }))
  particles.frustumCulled=false
  particles.layers.set(PAVEMENT)
  scene.add(particles)
  let last=-1,drop=0,next=0,emit=0,alive=false
  const prevL=vec(),prevR=vec(),curL=vec(),curR=vec(),p=vec()
  const dark=new T.Color(0x171613),sandHue=new T.Color(0x6a462c)
  const intensity=new Float32Array(LENGTH)
  function reset(){
    birth.fill(-1000)
    types.array.fill(-100)
    types.needsUpdate=true
    alive=false
    emit=0
  }
  function update(b:Ride,clock:number,wet:boolean,view:string) {
    if(view==='photo')return
    const dt=clamp(clock-last,0,.1)
    if(last<0 || clock<last)reset()
    last=clock
    const speed=Math.abs(b.speed)
    const dx=Math.sin(b.yaw),dz=-Math.cos(b.yaw)
    const x=b.x+dx*REAR,z=b.z+dz*REAR
    const y=ground(x,z)
    const onGround=!b.inAir && rampHeight(b.u,b.z)<.03
    const sand=b.terrain==='sand'
    const water=wet||b.u>beachEdge(b.z)-2
    const marking=(sand || b.braking>.47 && speed>3.32) && onGround && speed>.22
    const w=sand?.055:.035
    curL.set(x-dz*w,y+.018,z+dx*w)
    curR.set(x+dz*w,y+.018,z-dx*w)
    const d=curL.distanceTo(prevL)
    if(marking && (!alive||d>.096)) {
      if(alive && d<2.1) {
        const color=sand?sandHue:dark
        const base=next*4
        const ps=[prevL,prevR,curL,curR]
        for(let i=0;i<4;i++){
          p.copy(ps[i])
          pos.setXYZ(base+i,p.x,p.y,p.z)
          dye.setXYZW(base+i,color.r,color.g,color.b,1)
        }
        intensity[next]=sand?rand(.32,.43):rand(.26,.39)
        birth[next]=clock
        next=(next+1)%LENGTH
        pos.needsUpdate=true
      }
      prevL.copy(curL)
      prevR.copy(curR)
    }
    alive=marking
    let visible=false
    for(let i=0;i<LENGTH;i++) {
      const age=clock-birth[i]
      const opacity=clamp((8-age)/4)*intensity[i]
      if(opacity>0)visible=true
      if(opacity!==dye.getW(i*4))for(let k=0;k<4;k++)dye.setW(i*4+k,opacity)
    }
    mesh.visible=visible
    dye.needsUpdate=visible
    if(onGround && (sand||water)) {
      emit+=dt*clamp((speed-2.7)/10)*(sand?154:110)
      if(b.compression>.75)emit+=dt*300
      while(emit>=1) {
        const skew=rand(-1.26,1.26),reverse=rand(.13,.5)*b.speed
        origin.setXYZ(drop,x+rand(-.038,.038),y+.034,z+rand(-.038,.038))
        velocity.setXYZ(drop,-dx*reverse+dz*skew,rand(.72,2.1)+b.compression,-dz*reverse-dx*skew)
        types.setXYZ(drop,clock,Number(sand&&!water),rand(.35,1.16))
        drop=(drop+1)%DROPS
        emit--
        types.needsUpdate=velocity.needsUpdate=origin.needsUpdate=true
      }
    }
    now.value=clock
  }
  return {update,reset}
}
