import * as T from 'three'
import { TAU, clamp } from '../core/math.ts'
import { vec, X } from '../gfx/shape.ts'
import { joint } from '../rider/body.ts'

const frames=40
const bones=12
export const WALK=0, RUN=1, WAIT=2, ROLL=3
function clips(bind:T.Vector3[]) {
  // Matrix texture addressed as [bone * 4 + column, action * frames + time].
  const data = new Float32Array(frames*bones*4*16)
  const [sh,el,wr,hip,knee,ankle,head]=bind
  const arm=sh.distanceTo(el),fore=el.distanceTo(wr),thigh=hip.distanceTo(knee),shin=knee.distanceTo(ankle)
  function pose(action:number,i:number) {
    const run=action===RUN,wait=action===WAIT,bike=action===ROLL
    const t=i/frames*TAU
    const stride=wait?0:run?.403:.299
    const pelvis=vec(0,hip.y-.018,0),pivot=vec(0,hip.y,0)
    if(bike)pelvis.set(.016*Math.sin(t),.947+.009*Math.sin(t*2),-.129)
    else if (!wait)pelvis.set(.022*Math.sin(t),thigh+shin+ankle.y-.027-(run?.096:.062)*Math.sin(t)**2,0)
    const lean = bike?.651:run?.19:wait?.011:.075
    const trunk=new T.Quaternion().setFromEuler(new T.Euler(lean+.016*Math.cos(t*2),(bike?.022:.092)*Math.sin(t),-.04*Math.sin(t)))
    const upper=(p:T.Vector3)=>p.clone().sub(pivot).applyQuaternion(trunk).add(pelvis)
    function store(id:number,from:T.Vector3,to:T.Vector3,q:T.Quaternion) {
      const org=to.clone().sub(from.clone().applyQuaternion(q))
      new T.Matrix4().compose(org,q,vec(1,1,1)).toArray(data,16*((action*frames+i)*bones+id))
    }
    function align(id:number,a:T.Vector3,b:T.Vector3,v:T.Vector3,w:T.Vector3) {
      const q = new T.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(),w.clone().sub(v).normalize())
      store(id,a,v,q)
    }
    store(0,pivot,pelvis,trunk)
    const look=new T.Quaternion().setFromEuler(new T.Euler(bike?.13:.028,wait?.32*Math.sin(t):.036*Math.sin(t),0))
    store(1,head,upper(head),look)
    for(const s of [-1,1]) {
      const j=s>0?0:2
      const f=t+(s<0?Math.PI:0)
      const swing=Math.sin(f),lift=Math.max(0,Math.cos(f))
      const side=(p:T.Vector3)=>vec(s*p.x,p.y,p.z)
      const shoulder=upper(side(sh))
      const wrist=bike?vec(s*.26,1.005,.46):shoulder.clone().add(
        vec(s*(run?.086:.052),-(wait?.483:run?.25:.433),wait?.014:.119-swing*(run?.287:.201)))
      if(wait)wrist.y=shoulder.y-arm-fore+.012
      if(run)wrist.z+=.13
      const elbow=joint(vec(),shoulder,wrist,vec(s*.175,-.36,-1),arm,fore)
      align(2+j,side(sh),side(el),shoulder,elbow)
      align(3+j,side(el),side(wr),elbow,wrist)
      const start=pelvis.clone().add(vec(s*hip.x,0,hip.z))
      const foot=bike ? vec(s*.124,.427-.166*Math.sin(f),.166*Math.cos(f)-.081) :
        vec(s*(wait?.156:.094),ankle.y+(wait?0:lift*(run?.257:.148)),stride*swing)
      const k=joint(vec(),start,foot,vec(.089*s,0,1),thigh,shin)
      align(6+j,side(hip),side(knee),start,k)
      align(7+j,side(knee),side(ankle),k,foot)
      const tilt=bike?.14*Math.cos(f):wait?0:clamp(-swing,0,1)*lift*(run?2:1.04)
      store(10+j/2,side(ankle),foot,new T.Quaternion().setFromAxisAngle(X,tilt))
    }
  }
  for(let k=0;k<4;k++)for(let f=0;f<frames;f++)pose(k,f)
  const tex=new T.DataTexture(data,4*bones,frames*4,T.RGBAFormat,T.FloatType)
  tex.needsUpdate=true
  return tex
}

const readBones = /* glsl */`
  uniform highp sampler2D strips;
  attribute vec4 jointData;
  attribute vec4 phaseData;
  attribute vec3 shirt;
  attribute vec3 shorts;
  mat4 transformAt(int i,int t) {
    return mat4(texelFetch(strips,ivec2(i,t),0),texelFetch(strips,ivec2(i+1,t),0),
      texelFetch(strips,ivec2(i+2,t),0),texelFetch(strips,ivec2(i+3,t),0));
  }
  mat4 boneMatrix(float id){
    float f=fract(phaseData.y)*${frames}.;
    int a=int(f);
    int base=int(phaseData.x)*${frames};
    int j=int(id)*4;
    return transformAt(j,base+a)*(1.-fract(f))+transformAt(j,base+(a+1)%${frames})*fract(f);
  }
  mat4 skinTransform() {
    return boneMatrix(jointData.x)*jointData.z+boneMatrix(jointData.y)*(1.-jointData.z);
  }
`
export function personGroup(data:ArrayBuffer,capacity:number) {
  const geo=new T.BufferGeometry()
  const src=new Float32Array(data,0,26)
  const [count,num]=src
  const bind=Array.from({length:8},(_,i)=>vec().fromArray(src,2+3*i))
  const [,elbow,,hip,knee,foot,,neck]=bind
  const raw=new T.InterleavedBuffer(new Float32Array(data,26*4,count*11),11)
  geo.setAttribute('position',new T.InterleavedBufferAttribute(raw,3,0))
  geo.setAttribute('normal',new T.InterleavedBufferAttribute(raw,3,3))
  geo.setAttribute('jointData',new T.InterleavedBufferAttribute(raw,4,6))
  const time=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
  const top=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
  const bottom=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
  geo.setAttribute('phaseData',time)
  geo.setAttribute('shirt',top)
  geo.setAttribute('shorts',bottom)
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,(26+count*11)*4,num),1))
  const strips=clips(bind)
  const mat=new T.MeshStandardMaterial({roughness:.82})
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  for(const material of [mat,depth]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.strips={value:strips}
      shader.vertexShader=readBones+shader.vertexShader
      shader.vertexShader=shader.vertexShader.replace('void main() {','void main() { mat4 bones=skinTransform();')
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          objectNormal = mat3(bones)*objectNormal;
        `).replace('#include <begin_vertex>','vec3 transformed = (bones*vec4(position,1.)).xyz;')
      if(material===mat) {
        const varyings='varying vec3 rest; varying vec3 dye; varying vec3 jersey; varying vec3 denim; varying float region; varying float variant;\n'
        shader.vertexShader=varyings+shader.vertexShader.replace('#include <color_vertex>',`
          #include <color_vertex>
          rest=position;
          jersey=shirt;
          denim=shorts;
          dye=instanceColor;
          variant=phaseData.z;
          region=jointData.w;
          vColor=vec4(1.);
        `)
        shader.fragmentShader=varyings+shader.fragmentShader
          .replace('#include <color_fragment>',`
            vec3 paint=dye;
            bool arm=abs(rest.x)>.246 && rest.y>${(hip.y-.12).toFixed(4)};
            float t=rest.y-${hip.y.toFixed(5)};
            float sleeve=rest.y-${elbow.y.toFixed(5)}+.8*(.297-abs(rest.x));
            float hem=rest.y-${knee.y.toFixed(5)}-.085-.044*sin(variant*35.);
            if(region>4.5)paint=vec3(.016,.03,.044);
            else if(region>3.5)paint=vec3(.043,.021,.014)*variant;
            else if((arm?sleeve>.09:t>.016)&&rest.y<${(neck.y-.024).toFixed(4)}) {
              paint=jersey;
              if(variant>1.46)paint*=.71+.28*step(0.,sin(rest.y*92.));
              if(arm && sleeve<.106)paint=denim;
              if(!arm&&abs(t-.318)<.018 && variant<.8)paint=vec3(.815,.791,.736);
            } else if(!arm && hem>0. && t<=.016) {
              paint=denim;
              if(hem<.014)paint*=1.6;
            } else if(rest.y<${(foot.y+.063).toFixed(4)}) {
              paint=vec3(.72,.706,.633);
              if(rest.y<.024)paint=vec3(.142,.153,.143);
            }
            diffuseColor.rgb*=paint;
          `)
      }
    }
  }
  const mesh=new T.InstancedMesh(geo,mat,capacity)
  mesh.setColorAt(0,new T.Color(1,1,1))
  mesh.frustumCulled=false
  mesh.customDepthMaterial=depth
  mesh.castShadow=mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return {mesh,top,bottom,time}
}
