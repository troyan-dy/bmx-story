import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { TAU, mix } from '../core/math.ts'

export const vec = (x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const X = vec(1,0,0), Y = vec(0,1,0), Z = vec(0,0,1)
export type XYZ = [number,number,number]
export type Mat = T.Material
export const pbr = (color: T.ColorRepresentation, roughness=.67, metalness=0, extra: T.MeshStandardMaterialParameters={}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness,...extra })

export function part(parent:T.Object3D, geometry:T.BufferGeometry, mat:Mat, pos:XYZ=[0,0,0]) {
  const mesh = new T.Mesh(geometry,mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.set(...pos)
  parent.add(mesh)
  return mesh
}
export function node(parent:T.Object3D, pos:XYZ=[0,0,0]) {
  const g = new T.Group()
  g.position.set(...pos)
  parent.add(g)
  return g
}
export function box(parent:T.Object3D, size:XYZ, mat:Mat, pos:XYZ, r=0) {
  return part(parent,r ? new RoundedBoxGeometry(...size,2,r) : new T.BoxGeometry(...size),mat,pos)
}
export function oval(parent:T.Object3D, size:XYZ, mat:Mat, pos:XYZ, n=20) {
  return part(parent,new T.SphereGeometry(1,n,Math.max(6,Math.floor(n*.64))).scale(...size),mat,pos)
}

export function tube(parent:T.Object3D, a:XYZ,b:XYZ,r:number, mat:Mat, r2=r, n=12) {
  const axis = vec(...b).sub(vec(...a))
  const mesh = part(parent,new T.CylinderGeometry(r2,r,axis.length(),n),mat)
  mesh.position.set(...a).addScaledVector(axis,.5)
  mesh.quaternion.setFromUnitVectors(Y,axis.normalize())
  return mesh
}

export function hose(parent:T.Object3D, points:XYZ[],r:number,mat:Mat,segments=20,radial=8) {
  const path = new T.CatmullRomCurve3(points.map(p=>vec(...p)))
  return part(parent,new T.TubeGeometry(path,segments,r,radial,false),mat)
}

export function hoop(parent:T.Object3D,radius:number,thickness:number,mat:Mat,pos:XYZ,seg=48,sides=8) {
  const mesh = part(parent,new T.TorusGeometry(radius,thickness,sides,seg),mat,pos)
  mesh.rotation.y = Math.PI*.5
  return mesh
}

// A rectangular parametric surface with optional periodic normal welding for clothing.
export function grid(w:number,h:number,point:(u:number,v:number)=>T.Vector3,closed=false,reverse=false) {
  const count = (w+1)*(h+1)
  const pos = new Float32Array(count*3)
  const st = new Float32Array(count*2)
  const indices = []
  for (let j=0;j<=h;j++) for(let i=0;i<=w;i++) {
    const k = j*(w+1)+i
    const u=i/w, v=j/h
    point(u,v).toArray(pos,k*3)
    st[2*k]=u
    st[2*k+1]=v
    if (i===w || j===h) continue
    const b = k+w+1
    if (reverse) indices.push(k,b,k+1,k+1,b,b+1)
    else indices.push(k,k+1,b,k+1,b+1,b)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.BufferAttribute(st,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  if(closed) {
    const n = geo.getAttribute('normal')
    for(let j=0;j<=h;j++) {
      const k = j*(w+1)
      const a=vec().fromBufferAttribute(n,k).add(vec().fromBufferAttribute(n,k+w)).normalize()
      n.setXYZ(k,a.x,a.y,a.z)
      n.setXYZ(k+w,a.x,a.y,a.z)
    }
  }
  return geo
}

export type Section = [height:number, width:number, depth:number, shiftZ?:number, shiftX?:number]
/** Interpolate a vertical stack of elliptical sections. U=.5 faces the chase camera. */
export function loft(sections:Section[],n=32,steps=1,modify?: (p:T.Vector3,theta:number,t:number)=>void) {
  return grid(n,(sections.length-1)*steps,(u,v)=>{
    const theta = u*TAU
    const at = v*(sections.length-1)
    const j = Math.min(Math.floor(at),sections.length-2)
    const f = at-j
    const sample = (k:number)=>mix(sections[j][k]??0,sections[j+1][k]??0,f)
    const p = vec(sample(1)*Math.sin(theta)+sample(4),sample(0),sample(2)*Math.cos(theta)+sample(3))
    modify?.(p,theta,v)
    return p
  },true)
}

/** Merge static siblings by material. Transform each geometry once at build time. */
export function batch(group:T.Group) {
  const byMat = new Map<Mat,T.BufferGeometry[]>()
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material) || child instanceof T.SkinnedMesh) continue
    child.updateMatrix()
    const m: Mat = child.material
    const g:T.BufferGeometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()
    g.applyMatrix4(child.matrix)
    if (!byMat.has(m)) byMat.set(m,[])
    byMat.get(m)!.push(g)
    group.remove(child)
  }
  for(const [mat,list] of byMat) part(group,mergeGeometries(list),mat)
  return group
}
