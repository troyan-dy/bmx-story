import * as T from 'three'
import { coast, CROSS, elevation, slope, AVENUES } from '../core/map.ts'
import type { Ride } from '../core/ride.ts'
import { vec } from './shape.ts'
import type { Vehicle } from '../core/traffic.ts'
import { clamp } from '../core/math.ts'

/** One shared uniform for the outdoor materials in this single scene. */
export const night={value:0}
const amber=0xffb862, white=0xffe6ce
const tint=new T.Color()

function halos(scene:T.Scene,capacity:number) {
  const pos=new T.BufferAttribute(new Float32Array(capacity*3),3)
  const rgb=new T.BufferAttribute(new Float32Array(capacity*3),3)
  const radius=new T.BufferAttribute(new Float32Array(capacity),1)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',pos)
  geo.setAttribute('tint',rgb)
  geo.setAttribute('radius',radius)
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{night},
    vertexShader:/* glsl */`
      attribute float radius;
      attribute vec3 tint;
      varying vec3 color;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        float d=max(.1,-mv.z);
        color=tint*(1.-smoothstep(80.,315.,d));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(radius*1600./d,2.,220.);
      }`,
    fragmentShader: /* glsl */`
      uniform float night;
      varying vec3 color;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=length(p);
        if(d>1.) discard;
        float star=.19*pow(max(0.,1.-abs(p.y)*47.),8.)*pow(1.-abs(p.x),2.);
        float halo=pow(1.-d,3.)*.087+.23*exp(-d*11.)+star;
        gl_FragColor=vec4((halo+2.45*exp(-d*64.))*color,night);
      }`
  })
  const cloud=new T.Points(geo,material)
  cloud.frustumCulled=false
  cloud.renderOrder=12
  scene.add(cloud)
  let count=0
  function push(x:number,y:number,z:number,r:number,color:number,intensity=1) {
    if(count>=capacity)return
    tint.set(color).multiplyScalar(intensity)
    pos.setXYZ(count,x,y,z)
    rgb.setXYZ(count,tint.r,tint.g,tint.b)
    radius.setX(count,r)
    count++
  }
  function finish() {
    geo.setDrawRange(0,count)
    pos.needsUpdate=rgb.needsUpdate=radius.needsUpdate=true
    count=0
  }
  return {push,finish,cloud}
}

export function lights(scene:T.Scene) {
  const street=halos(scene,630),cars=halos(scene,410)
  const headlight=new T.SpotLight(0xffedc4,0,25,.41,.72,1.66)
  const back=new T.PointLight(0xff3322,0,2.1,2.25)
  const rim=new T.PointLight(0xffbf73,0,9.5,2)
  scene.add(headlight,headlight.target,back,rim)
  for(const z of CROSS) {
    for(let i=0;i<4;i++){
      const v=z+15+32*i,a=Math.atan(slope(v))
      const x=coast(v)-16.3
      for(const s of [-1,1])street.push(x+s*2.15*Math.cos(a),10.648,v-s*2.15*Math.sin(a),1.85,amber,2.05)
      if(i%2===0)street.push(coast(v)-4.84-1.74*Math.cos(a),8.425,v+1.74*Math.sin(a),2.5,white,1.64)
      const u=z+6.9+i*32
      for(const avenue of AVENUES.slice(1)) {
        const d=avenue+5.73
        street.push(coast(u)+d-1.73,elevation(d,u)+8.419,u+Math.atan(slope(u))*1.73,2.2,amber,2.06)
      }
    }
    const at=z+67
    if(z%256===0)for(let k=-2;k<=2;k++)street.push(coast(at)+13.92,2.936,at+k*1.41,.844,amber,1.2)
  }
  street.finish()
  const v=vec()
  return function illuminate(b:Ride,traffic:Vehicle[]) {
    const on=night.value>0
    street.cloud.visible=cars.cloud.visible=on
    headlight.intensity=on?92:0
    back.intensity=on?.24:0
    if(!on) {rim.intensity=0;return}
    const dx=Math.sin(b.yaw),dz=-Math.cos(b.yaw)
    headlight.position.set(b.x+.717*dx,b.y+1.05,b.z+.717*dz)
    headlight.target.position.set(b.x+7.13*dx,b.y-.184+Math.tan(b.pitch)*6.45,b.z+7.13*dz)
    back.position.set(b.x-.66*dx,b.y+.71,b.z-.66*dz)
    // Nearest overhead practical light, for the curved surfaces of the rider and frame.
    const z=Math.round((b.z-15)/32)*32+15
    const u=b.u<-48 ? Math.round(b.u/100)*100+1 : b.u< -12?-14:-4
    v.set(coast(z)+u,elevation(u,z)+6.13,z)
    rim.intensity=clamp(1-Math.hypot(b.x-v.x,b.z-v.z)/14)*55
    rim.position.copy(v)
    for(const c of traffic) {
      if(Math.abs(c.z-b.z)>161||Math.abs(c.x-b.x)>93)continue
      const w=c.type===3?.89:.577
      for(const k of [-1,1]){
        cars.push(c.x+c.s*(c.d+.02)+k*w*c.c,c.y+(c.type===3?.935:.688),
          c.z+c.c*(c.d+.02)-k*w*c.s,1.61,0xffedce,1.5)
        cars.push(c.x-c.s*(c.d+.026)+k*w*c.c,c.y+.846,c.z-c.c*(c.d+.026)-k*w*c.s,1.41,0xff2518,c.slow?2.16:.92)
      }
    }
    cars.finish()
  }
}

export const pools=/* glsl */`
  if (blueHour>.5) {
    float z=mod(at.y-15.+16.,32.)-16.;
    float zOther=mod(at.y-15.+32.,64.)-32.;
    float ave=at.x<-48.?floor((at.x+53.)*.01)*100.: -16.3;
    float base=at.x<-48.?ave-.5:ave;
    float east=length(vec2((at.x-base)*.83,z));
    float path=length(vec2((at.x+6.6)*.84,zOther));
    float bar=length(vec2(at.x-13.,mod(at.y-67.+128.,256.)-128.));
    vec3 streetLights=vec3(3.21,1.34,.42)*exp(-east*east*.013)
      +vec3(2.28,1.95,1.44)*exp(-path*path*.018)
      +vec3(3.3,1.32,.56)*exp(-bar*bar*.039);
    outgoingLight+=streetLights*diffuseColor.rgb;
  }
`
