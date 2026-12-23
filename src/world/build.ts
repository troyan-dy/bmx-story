import * as T from 'three'
import { vec, Y } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import { TAU } from '../core/math.ts'

const white = new T.Color(1,1,1)
const shade = new T.Color(), vertex=vec(), normal=vec(), face=vec()
const rotation = new T.Quaternion(), matrix = new T.Matrix4(), normalMatrix = new T.Matrix3()
const a0=vec(),a1=vec(),a2=vec()
const coord=vec(), scale=vec()
const cube=new T.BoxGeometry()
const unitY=vec(0,1,0)
const cylinderCache=new Map<string,T.CylinderGeometry>()
const spheres = new Map<number,T.SphereGeometry>()
type Color = T.ColorRepresentation
export type UV = [number,number,number,number]

/** A per-cell static geometry builder. Merges props, custom panels and trims into
 * indexed, vertex-tinted batches so a block costs one draw per surface type. */
export class Build {
  positions:number[]=[]
  normals:number[]=[]
  colors:number[]=[]
  texcoords:number[]=[]
  indices:number[]=[]
  get count(){return this.positions.length/3}

  face(a:XYZ,b:XYZ,c:XYZ,d:XYZ,color:Color=white,uv:UV=[0,0,1,1],lower=1,upper=1) {
    const base=this.count
    a0.set(...a)
    a1.set(...b).sub(a0)
    a2.set(...d).sub(a0)
    face.crossVectors(a1,a2).normalize()
    shade.set(color)
    this.positions.push(...a,...b,...c,...d)
    for (let k=0;k<4;k++) {
      this.normals.push(face.x,face.y,face.z)
      const l=k<2 ? lower : upper
      this.colors.push(shade.r*l,shade.g*l,shade.b*l)
    }
    const [u,v,s,t]=uv
    this.texcoords.push(u,v,s,v,s,t,u,t)
    this.indices.push(base,base+1,base+2,base,base+2,base+3)
    return this
  }

  stamp(geo:T.BufferGeometry, transform:T.Matrix4, tint:Color=white, uv:UV=[0,0,1,1], baseShade=1) {
    const pos=geo.getAttribute('position'),norm=geo.getAttribute('normal')
    const st=geo.getAttribute('uv'),rgb=geo.getAttribute('color')
    const count=this.count
    shade.set(tint)
    normalMatrix.getNormalMatrix(transform)
    for(let i=0;i<pos.count;i++) {
      vertex.fromBufferAttribute(pos,i).applyMatrix4(transform)
      normal.fromBufferAttribute(norm,i).applyMatrix3(normalMatrix).normalize()
      this.positions.push(vertex.x,vertex.y,vertex.z)
      this.normals.push(normal.x,normal.y,normal.z)
      const l=baseShade!==1 && pos.getY(i)<0 ? baseShade : 1
      if(rgb) this.colors.push(shade.r*l*rgb.getX(i),shade.g*l*rgb.getY(i),shade.b*l*rgb.getZ(i))
      else this.colors.push(shade.r*l,shade.g*l,shade.b*l)
      this.texcoords.push(uv[0]+(uv[2]-uv[0])*st.getX(i),uv[1]+(uv[3]-uv[1])*st.getY(i))
    }
    if(geo.index) for(let j=0;j<geo.index.count;j++) this.indices.push(count+geo.index.getX(j))
    else for(let j=0;j<pos.count;j++) this.indices.push(count+j)
    return this
  }
  box(pos:XYZ, size:XYZ, color:Color, yaw=0,baseShade=1,uv:UV=[0,0,1,1]) {
    matrix.compose(coord.set(...pos),rotation.setFromAxisAngle(Y,yaw),scale.set(...size))
    return this.stamp(cube,matrix,color,uv,baseShade)
  }
  rod(start:XYZ,end:XYZ,r:number,color:Color,r2=r,n=7) {
    coord.set(...start)
    vertex.set(...end).sub(coord)
    const length=vertex.length()
    if (length<.00001 || r <= 0) return this
    const ratio = Math.round(r2/r*100)/100
    const key=n+':'+ratio
    if(!cylinderCache.has(key)) cylinderCache.set(key,new T.CylinderGeometry(ratio,1,1,n))
    matrix.compose(coord.addScaledVector(vertex,.5),rotation.setFromUnitVectors(unitY,vertex.normalize()),scale.set(r,length,r))
    return this.stamp(cylinderCache.get(key)!,matrix,color)
  }
  ellipsoid(pos:XYZ, size:XYZ, color:Color, n=8, yaw=0) {
    if(!spheres.has(n)) spheres.set(n,new T.SphereGeometry(1,n,Math.max(4,Math.round(n*.6))))
    matrix.compose(coord.set(...pos),rotation.setFromAxisAngle(Y,yaw),scale.set(...size))
    return this.stamp(spheres.get(n)!,matrix,color)
  }
  rings(pos:XYZ, r:number, depth:number, color:Color, n=12) {
    return this.rod([pos[0],pos[1]-depth/2,pos[2]],[pos[0],pos[1]+depth/2,pos[2]],r,color,r,n)
  }
  finish() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    const rgb = new Uint8Array(this.colors.length)
    for(let i=0;i<rgb.length;i++) rgb[i]=Math.round(Math.min(this.colors[i]*255,255))
    g.setAttribute('color',new T.BufferAttribute(rgb,3,true))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.texcoords,2))
    g.setIndex(this.indices)
    g.computeBoundingSphere()
    this.positions=[]
    this.normals=[]
    this.indices=[]
    this.texcoords=[]
    this.colors=[]
    return g
  }
  mesh(parent:T.Object3D,mat:T.Material,shadow=true) {
    if(this.count===0) return
    const mesh=new T.Mesh(this.finish(),mat)
    mesh.matrixAutoUpdate=false
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
}

export function paintBoxAt(cell:Build,x:number,y:number,z:number,yaw:number) {
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const point=(dx:number,dy:number,dz:number):XYZ => [x+c*dx+s*dz,y+dy,z+c*dz-s*dx]
  const box=(dx:number,dy:number,dz:number,w:number,h:number,d:number,tint:Color,baseShade=1)=>
    cell.box(point(dx,dy,dz),[w,h,d],tint,yaw,baseShade)
  const rod=(a:XYZ,b:XYZ,r:number,tint:Color,r2=r,n=7)=>cell.rod(point(...a),point(...b),r,tint,r2,n)
  return {point,box,rod}
}

export class Visibility {
  entries:{object:T.Object3D; x:number; z:number; radius:number; range:number}[]=[]
  factor=1
  register(object:T.Object3D|undefined,range:number) {
    if(!object) return
    const bounds=new T.Box3().setFromObject(object)
    if(bounds.isEmpty())return
    const center=bounds.getCenter(vec())
    const radius=bounds.getSize(vec()).length()*.5
    this.entries.push({object,x:center.x,z:center.z,radius,range})
  }
  update(x:number,z:number) {
    for(const entry of this.entries) {
      entry.object.visible=(x-entry.x)**2+(z-entry.z)**2 < (entry.range*this.factor+entry.radius)**2
    }
  }
}

export function cylinderSector(layer:Build, pos:XYZ, r:number,r2:number,
  h:number,colors:Color[],n=16) {
  const [x,y,z]=pos
  for(let i=0;i<n;i++) {
    const a=TAU*i/n,b=TAU*(i+1)/n
    const p=(angle:number,rad:number,dy:number):XYZ=>[x+Math.sin(angle)*rad,y+dy,z+Math.cos(angle)*rad]
    layer.face(p(a,r,0),p(b,r,0),p(b,r2,h),p(a,r2,h),colors[i%colors.length])
  }
}
