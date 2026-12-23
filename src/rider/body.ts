import * as T from 'three'
import { vec } from '../gfx/shape.ts'
import type { Assets } from '../gfx/assets.ts'

/** Pivots of the exported anatomical surface, in metres. +Z is forward. */
const headBase = vec(0,.8181,.0481), neck = vec(0,.7182,.0153)
const hip = vec(.1121,.1355,-.0039), knee = vec(.1554,-.2871,.0314), ankle = vec(.2077,-.7444,.0185)
const shoulder = vec(.1921,.6111,.0218), elbow = vec(.3628,.4154,.0196), wrist = vec(.5029,.2805,.221)
export const THIGH = hip.distanceTo(knee)
export const SHIN = knee.distanceTo(ankle)
export const UPPER_ARM = shoulder.distanceTo(elbow)
export const LOWER_ARM = elbow.distanceTo(wrist)
const q = new T.Quaternion(), src = vec(), dst = vec(), root = vec()

function anatomy(data: ArrayBuffer) {
  const geo = new T.BufferGeometry()
  const [n,count] = new Float32Array(data,0,2)
  if (data.byteLength !== 8 + n*40 + count*2) throw new Error('Invalid rider geometry')
  const floats = new Float32Array(data,8,n*10)
  const buffer = new T.InterleavedBuffer(floats,10)
  geo.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
  geo.setAttribute('normal',new T.InterleavedBufferAttribute(buffer,3,3))
  geo.setAttribute('uv',new T.InterleavedBufferAttribute(buffer,2,6))
  const indices = new Uint16Array(n*4), weights = new Float32Array(n*4)
  for(let i=0;i<n;i++) {
    const bone = floats[i*10+8], w = floats[i*10+9]
    indices[i*4]=bone
    indices[i*4+1]=bone===0 ? 9 : bone+1
    weights[i*4]=1-w
    weights[i*4+1]=w
  }
  geo.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
  geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,8+n*40,count),1))
  return geo
}

export function body(parent:T.Object3D,assets:Assets) {
  const geo=anatomy(assets.body)
  const mat = new T.MeshStandardMaterial({map:assets.maps.rider,color:0xbb977d,roughness:.63})
  const cockpit={value:0}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.cockpit=cockpit
    shader.vertexShader='uniform float cockpit;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      if (cockpit > .5 && skinIndex.x < .5) gl_Position=vec4(2.,2.,2.,1.);
    `)
  }
  const mesh = new T.SkinnedMesh(geo,mat)
  const bones = Array.from({length:10},()=>new T.Bone())
  mesh.add(...bones)
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled=false
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)

  function set(i:number, from:T.Vector3, to:T.Vector3, rotation:T.Quaternion) {
    const b = bones[i]
    b.position.copy(from).applyQuaternion(rotation).negate().add(to)
    b.quaternion.copy(rotation)
  }
  function align(i:number,s:number, a:T.Vector3,b:T.Vector3, p:T.Vector3,r:T.Vector3) {
    src.subVectors(b,a).normalize()
    src.x*=s
    dst.subVectors(r,p).normalize()
    root.copy(a)
    root.x*=s
    set(i,root,p,q.setFromUnitVectors(src,dst))
  }
  function leg(s:number,h:T.Vector3,k:T.Vector3,a:T.Vector3) {
    const i=s>0 ? 1 : 3
    align(i,s,hip,knee,h,k)
    align(i+1,s,knee,ankle,k,a)
  }
  function arm(s:number,h:T.Vector3,k:T.Vector3,a:T.Vector3) {
    const i=s>0 ? 5 : 7
    align(i,s,shoulder,elbow,h,k)
    align(i+1,s,elbow,wrist,k,a)
  }
  function head(n:T.Vector3,p:T.Vector3,r:T.Quaternion) {
    align(9,1,neck,headBase,n,p)
    set(0,headBase,p,r)
  }
  return {leg,arm,head,mesh,cockpit}
}

/** Analytic two-link IK. The pole vector selects a stable plane even close to extension. */
const axis = vec(), direction = vec()
export function joint(out:T.Vector3, a:T.Vector3,b:T.Vector3,pole:T.Vector3,len1:number,len2:number) {
  axis.subVectors(b,a)
  const distance = Math.min(len1+len2-.0001,Math.max(Math.abs(len1-len2)+.0001,axis.length()))
  axis.normalize()
  const length = (len1*len1 - len2*len2 + distance*distance)/(2*distance)
  direction.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize()
  return out.copy(a).addScaledVector(axis,length).addScaledVector(direction,Math.sqrt(Math.max(0,len1*len1-length*length)))
}
