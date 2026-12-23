import * as T from 'three'
import { clamp, pick, random, TAU } from '../core/math.ts'
import type { Random } from '../core/math.ts'
import { AVENUES, BLOCK, branchDist, coast, CROSS, crossDistance, elevation, fromRidge, LEFT, ridge, toWorld } from '../core/map.ts'
import type { Obstacles } from '../core/obstacles.ts'
import type { Textures } from '../gfx/assets.ts'
import { radial } from '../gfx/assets.ts'
import { grid, pbr, vec, Y } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import type { Atmosphere } from '../gfx/sky.ts'
import { Build, Visibility } from './build.ts'

const zero=new T.Matrix4()

function palmShape(seed:number, detail:number) {
  const rand=random(seed)
  const trunk=new Build(), crown=new Build(), fruit=new Build()
  const bend=rand(-1.6,1.8)
  const radius=rand(.14,.213)
  const drift=rand(-1.25,1.6)
  const p = (t:number) => vec(bend*(Math.sin(t*1.72)-t*.31),t*9.4-.14,drift*t*t)
  const geo=grid(10,24,(u,t)=>{
    const a=TAU*u
    const r=radius*(.91+.18*Math.cos(Math.PI*t)+.06*Math.sin(50*t)+.61*Math.pow(1-t,13)+.52*Math.pow(t,13))
    return p(t).add(vec(Math.cos(a)*r,0,Math.sin(a)*r))
  },true,true)
  const uv=geo.getAttribute('uv')
  for(let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*5.1)
  trunk.stamp(geo,zero,0xf2eee3,[0,0,1,1],.46)

  const center=p(1)
  const [x,y,z]=center.toArray()
  for(let i=0;i<11;i++) {
    const a=TAU*i/11
    fruit.rod([x,y-.35,z],[x+.42*Math.cos(a),y+rand(-.27,.05),z+.42*Math.sin(a)],.108,0x645038,.043,5)
    if(i%2===0) fruit.ellipsoid([x+.235*Math.cos(a),y-.33,z+.235*Math.sin(a)],[.132,.18,.124],0x758132,7)
  }
  const span=rand(3.95,4.7)
  const gradient = (layer:number)=>layer===0 ? pick(rand,[0xc37432,0xc49863,0xe3bd83]) :
    layer===1 ? pick(rand,[0x9ca56d,0xcdd1ae,0xa7ab98]) :
    pick(rand,[0xd6e0d1,0xe6ecbe,0xcbdfc5,0xffffe8,0xbdd9bf])
  for(let i=0;i<27;i++) {
    const a=i*2.39996+rand(-.17,.17)
    const layer=i<4?0:i<10?1:i<20?2:3
    const length=[.66,.94,1,.75][layer]*span*rand(.83,1.15)
    const start=[-.62,.023,.55,1.12][layer]+rand(-.3,.29)
    const arc=[1.49,1.44,1.29,1.05][layer]+rand(-.26,.28)
    const width=rand(1.02,1.27)*length*.29
    const wave=rand(-.52,.52)
    const roll=rand(-.5,.51)
    const scale=detail===0 ? 6 : 10
    const frond=grid(scale,4,(u,v)=>{
      const d = (Math.sin(start)-Math.sin(start-u*arc)) / arc * length
      const h = (Math.cos(start-u*arc)-Math.cos(start)) / arc * length
      const edge=(v-.5)*width*(.31+.69*Math.pow(Math.sin(Math.PI*u),.47))
      const dy=h+edge*(roll+.42*Math.sin(u*3.1+a))-Math.abs(edge)*.67
      const lateral = wave*u*u + edge
      return vec(x+Math.cos(a)*d-Math.sin(a)*lateral,y+dy+layer*.086-.13,z+Math.sin(a)*d+Math.cos(a)*lateral)
    },false,true)
    const normals=frond.getAttribute('normal')
    const colors=[]
    for(let i=0;i<normals.count;i++){
      const n=vec().fromBufferAttribute(normals,i)
      n.y=Math.abs(n.y)*.87+.28
      n.normalize()
      normals.setXYZ(i,n.x,n.y,n.z)
      const u=frond.getAttribute('uv').getX(i)
      const ao=.41+.59*clamp(u*2.26)
      colors.push(ao,ao,ao)
    }
    frond.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    crown.stamp(frond,zero,gradient(layer))
  }
  return {trunk:trunk.finish(),crown:crown.finish(),nuts:fruit.finish()}
}

function broadleaf(rand:Random) {
  const trunk = new Build(), leaves = new Build()
  const height = rand(5.1,7.3)
  trunk.rod([0,-.14,0],[.12,height*.61,-.08],.245,0xb9ac94,.17,9)
  for(let i=0;i<9;i++) {
    const a = i*2.4
    const r=rand(1.6,3.54)
    const x=Math.sin(a)*r,z=Math.cos(a)*r
    const h=height+rand(-.67,.67)
    const mid:XYZ=[x*.32,h*.67,z*.32]
    const end:XYZ=[x,h-.31,z]
    trunk.rod([.12,height*rand(.41,.6),-.08],mid,.127,0x928a76,.081)
    trunk.rod(mid,end,.082,0xae9b81,.037)
    for (let j=0;j<4;j++) {
      const px=j===3?x*.31:x+rand(-.84,.85)
      const pz=j===3?z*.31:z+rand(-.84,.85)
      const py=h+(j===3?1.0:0)+rand(-.58,.44)
      const angle=a+rand(-1.8,1.8)
      const s=rand(2.6,4.6)
      const l=rand(.64,1)
      const geometry=grid(3,3,(u,v)=>{
        const sx=(u-.5)*s*1.23, sy=(v-.5)*s*.82
        const sz=(.24-(u-.5)**2-(v-.5)**2)*s*.56 - sy*l
        return vec(px+sx*Math.cos(angle)+sz*Math.sin(angle),py+sy,pz-sx*Math.sin(angle)+sz*Math.cos(angle))
      })
      const norm = geometry.getAttribute('normal')
      for(let k=0;k<norm.count;k++){
        const n=vec().fromBufferAttribute(norm,k)
        n.y=Math.abs(n.y)+.65
        n.normalize()
        norm.setXYZ(k,n.x,n.y,n.z)
      }
      leaves.stamp(geometry,zero,pick(rand,[0xc0c290,0xadc4ae,0xb8b498,0xdec99d,0xc9d2cd]))
    }
  }
  return {trunk:trunk.finish(),leaves:leaves.finish()}
}

function leafMaterial(texture:T.Texture, sky:Atmosphere, wind:number) {
  const mat=pbr(0xffffff,.82,0,{map:texture,alphaTest:.32,side:T.DoubleSide,vertexColors:true})
  mat.shadowSide=T.DoubleSide
  mat.customProgramCacheKey=()=>texture.name
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=sky.uniforms.clock
    shader.uniforms.orient=sky.uniforms.solar
    shader.vertexShader='uniform float seconds;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      float flutter=sin(transformed.x*1.64 + transformed.z + seconds*1.63 + instanceMatrix[3].x*.31)
        + .45*sin(transformed.z*1.3 + transformed.x*1.9 + seconds*2.89);
      transformed.xz+=vec2(.81,.37)*flutter*${wind}*uv.x*uv.x;
      transformed.y+=.61*flutter*${wind}*uv.x*uv.x;
    `)
    shader.fragmentShader='uniform vec3 orient;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      // Back-lit leaves transmit part of the warm scattered sunlight.
      float through = pow(max(0.,dot(normalize(vViewPosition),-mat3(viewMatrix)*orient)),3.);
      outgoingLight+=diffuseColor.rgb*vec3(.96,.84,.42)*(.18+.79*through);
      #include <opaque_fragment>
    `)
  }
  return mat
}

type Entry={matrix:T.Matrix4; tint:T.Color}
class Grove {
  items=new Map<T.BufferGeometry,{material:T.Material; entries:Entry[]; range:number; cast:boolean}>()
  add(geo:T.BufferGeometry,material:T.Material,matrix:T.Matrix4,tint:T.Color,range:number,cast=true){
    if (!this.items.has(geo)) this.items.set(geo,{material,entries:[],range,cast})
    this.items.get(geo)!.entries.push({matrix,tint})
  }
  finish(scene:T.Scene,detail:Visibility){
    for(const [geo,{entries,material,range,cast}] of this.items){
      const mesh=new T.InstancedMesh(geo,material,entries.length)
      entries.forEach((v,i)=>{mesh.setMatrixAt(i,v.matrix);mesh.setColorAt(i,v.tint)})
      mesh.castShadow=cast
      mesh.receiveShadow=true
      scene.add(mesh)
      detail.register(mesh,range)
    }
  }
}

export function foliage(scene:T.Scene,maps:Textures,detail:Visibility,obstacles:Obstacles,sky:Atmosphere,quality:number) {
  const palmLeaf=leafMaterial(maps.frond,sky,.125)
  const leaves=leafMaterial(maps.canopy,sky,.085)
  const bark=pbr(0xffffff,.87,0,{map:maps.bark,normalMap:maps['bark-n'],vertexColors:true})
  const matte=pbr(0xffffff,.84,0,{vertexColors:true})
  const ao = new T.MeshBasicMaterial({map:radial([[0,'#000a'],[.32,'#0005'],[1,'#0000']]),
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-2,vertexColors:true})
  const palmTypes=[52,128,337,402].map(s=>palmShape(s,quality))
  const treeTypes=[9,12,16].map(s=>broadleaf(random(s)))
  const cells=new Map<string,Grove>()
  const shadows=new Build()
  const planters=new Build()
  const rng=random(0xdad7)
  function cell(x:number,z:number){
    const id=Math.floor(x/112)+'|'+Math.floor(z/180)
    if(!cells.has(id))cells.set(id,new Grove())
    return cells.get(id)!
  }
  function contact(u:number,z:number,r:number) {
    const p=(a:number,b:number):XYZ=>[coast(z)+u+a,elevation(u+a,z+b)+.018,z+b]
    shadows.face(p(-r,r),p(r,r),p(r,-r),p(-r,-r),0x241d0f)
  }
  function palm(u:number,z:number,height:number,pit=false) {
    const {x}=toWorld(u,z)
    const y=elevation(u,z)
    const variant=pick(rng,palmTypes)
    const a=rng(0,TAU)
    const sx=rng(.88,1.24)
    const m=new T.Matrix4().compose(vec(x,y,z),new T.Quaternion().setFromAxisAngle(Y,a),vec(sx,height/9.3,sx))
    const tint=new T.Color().setScalar(rng(.65,1.04))
    const batch=cell(x,z)
    batch.add(variant.trunk,bark,m,tint,455)
    batch.add(variant.crown,palmLeaf,m,tint,455)
    batch.add(variant.nuts,matte,m,tint,95)
    contact(u,z,1.17*sx)
    obstacles.disc(x,z,.205*sx)
    if(pit) {
      planters.rings([x,y+.009,z],.674,.07,0xa3937a,18)
      planters.rings([x,y+.034,z],.59,.062,0x453526,18)
    }
  }
  function tree(u:number,z:number,scale:number,plant=true) {
    const {x}=toWorld(u,z)
    const y=elevation(u,z)
    const variant=pick(rng,treeTypes)
    const m=new T.Matrix4().compose(vec(x,y,z),new T.Quaternion().setFromAxisAngle(Y,rng(0,TAU)),vec(scale,scale*rng(.88,1.19),scale))
    const tint=new T.Color().setScalar(rng(.66,1.1))
    const batch=cell(x,z)
    batch.add(variant.trunk,bark,m,tint,328)
    batch.add(variant.leaves,leaves,m,tint,328)
    if(plant) {
      contact(u,z,1.37*scale)
      obstacles.disc(x,z,.268*scale)
      planters.rings([x,y+.009,z],.72,.071,0x6a614e,14)
    }
  }
  for(const z of CROSS) {
    for(let i=0;i<9;i++) {
      const at=z+i*BLOCK/9+rng(-2.2,2.2)
      if (crossDistance(at)>6 && at<846) {
        palm(-3.78,at,rng(6.7,12.95),true)
        if(i%2===0 && rng()<.78)palm(-16.3,at+2,rng(7.5,12.5))
      }
      if(i%2===0 && at<846 && Math.abs(at-z-68)>9) {
        palm(rng(10.47,11.38),at+3,rng(7.6,12.9),true)
        if(rng()<.44)palm(rng(13.45,16.9),at+rng(1,7),rng(6.4,11.05))
      }
    }
    if(z===768)break
    for(let i=0;i<7;i++) {
      const at=z+11+i*17.23+rng(-2.4,2.4)
      if(rng()<.45)palm(-29.35,at,rng(7.55,14.4),true)
      else tree(-29.35,at,rng(.69,1.19))
    }
    for(const u of AVENUES.slice(1)) {
      for(let i=0;i<6;i++) {
        const at=z+14.2+i*19.7+rng(-2,1.8)
        const j=u+(i%2===1?-6.65:6.65)
        if(rng()<.19)palm(j,at,rng(6.19,10.43))
        else tree(j,at,rng(.7,1.13))
      }
    }
    for(const u of [-216,-296,-367,-328,-54]) {
      if(rng()<.8)tree(u,z+6.9,rng(.67,1.03))
    }
  }
  for (const [u,z] of [[-257,-64],[-352,448]]) {
    for(let i=0;i<28;i++) {
      const x=u+rng(-31,31),y=z+rng(-49,49)
      if(Math.abs(x-u)>8 && Math.abs(y-z)>7)tree(x,y,rng(.75,1.52))
    }
  }
  for(let i=0;i<136;i++) tree(LEFT-rng(3,36),rng(-850,850),rng(.84,1.94),false)
  for(let i=0;i<7;i++){
    const z=-491+i*14.15
    palm(-95.5,z,rng(6.6,12.77),true)
    palm(-39.52,z+4,rng(8.43,11.49),true)
  }
  for(const z of CROSS)for(let street=0;street<4;street++) {
    const l=AVENUES[street+1]+11,r=street===0?-33:AVENUES[street]-10
    for(let i=0;i<5;i++){
      const u=l+(r-l)*(i+.5)/5
      const t=z+(i%2===0?1:-1)*7.22
      if(i===2 && street===0)continue
      if(rng()<.34)palm(u,t,rng(6.7,10.48),true)
      else tree(u,t,rng(.64,1.08))
    }
  }
  // Dense planting around the forest road. Preserve an ocean view at the crest.
  for(let i=0;i<1030;i++) {
    const z=rng(-851,851),u=i<505 ? ridge(z)+pick(rng,[-1,1])*rng(11.9,37) : rng(-812,-433)
    if(Math.abs(fromRidge(u,z))<9.3 || (u>ridge(z)&&branchDist(z)<9.3))continue
    if(u>ridge(z)&&Math.abs(z)<71&&u< -535)continue
    const size=rng(.91,2.4)
    if(rng()<.183) palm(u,z,rng(9.4,16.9))
    else {
      tree(u,z,size,false)
      obstacles.disc(coast(z)+u,z,.225*size)
    }
  }
  for(let i=0;i<195;i++){
    const z=rng(-150,148),u=rng(-520,-434)
    if(branchDist(z)<9.2)continue
    const size=rng(.71,1.9)
    tree(u,z,size,false)
    obstacles.disc(coast(z)+u,z,.219*size)
  }
  for (const group of cells.values())group.finish(scene,detail)
  shadows.mesh(scene,ao,false)
  planters.mesh(scene,matte,false)
}
