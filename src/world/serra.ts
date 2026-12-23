import * as T from 'three'
import { bend, branchDist, CITY, coast, elevation, fromRidge, ridge } from '../core/map.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { grid, pbr, vec, Y } from '../gfx/shape.ts'
import type { XYZ } from '../gfx/shape.ts'
import type { Textures } from '../gfx/assets.ts'
import { Build, paintBoxAt, Visibility } from './build.ts'
import { bench, solidMat, stoneGeometry } from './props.ts'
import { card } from './signs.ts'
import type { Signs } from './signs.ts'
import { pick, random, TAU } from '../core/math.ts'

const way=(u:number,z:number,y=0):XYZ=>[u+coast(z),elevation(u,z)+y,z]
const at=(z:number,offset:number,y:number)=>way(ridge(z)+offset*Math.hypot(1,bend(z)),z,y)
const steel=0x9ca6a2
const gold=0xf6c02f

function roadSurface(maps:Textures) {
  const mat=pbr(0xffffff,.82,0,{map:maps.asphalt,normalMap:maps['asphalt-n'],normalScale:new T.Vector2(.47,.47)})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.grassMap={value:maps.earth}
    shader.uniforms.stoneMap={value:maps.rock}
    shader.vertexShader='attribute vec3 lane; varying vec3 profile;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        profile=lane;
      `)
    shader.fragmentShader='varying vec3 profile; uniform sampler2D grassMap; uniform sampler2D stoneMap;\n'+shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        float a=profile.x;
        float z=profile.y;
        float b=profile.z;
        float d=min(abs(a),b);
        float aa=clamp(fwidth(d)*.45,.002,.68);
        vec2 st=vMapUv;
        vec3 earth=texture(grassMap,st*.316).rgb;
        vec3 rock=texture(stoneMap,st*.486).rgb;
        vec3 asphalt=texture(map,st).rgb;
        float grit=dot(asphalt,vec3(.99,.88,.79));
        float grass=smoothstep(5.36,5.69,d+grit*.33);
        vec3 dirt=mix(earth*vec3(.53,1.05,.34),rock*.67,smoothstep(.22,.45,earth.r+rock.g));
        vec3 color=mix(asphalt*.84,dirt,grass);
        float lines=(1.-smoothstep(.049-aa,.063+aa,abs(abs(a)-.104)))*smoothstep(5.,6.,b);
        color=mix(color,vec3(.86,.566,.097),lines*clamp(grit*3.,.57,1.));
        float rim=1.-smoothstep(.067-aa,.079+aa,abs(d-4.81));
        color=mix(color,vec3(.78,.76,.61),rim*.93);
        float verge=smoothstep(4.85,5.475,d)*(1.-smoothstep(5.5,6.45,d));
        color=mix(color,rock*vec3(.95,.83,.76),verge);
        diffuseColor.rgb*=color;
      `)
  }
  return mat
}

export function serra(scene:T.Scene,maps:Textures,world:Obstacles,detail:Visibility,sign:Signs,quality:number) {
  const surface=roadSurface(maps),flat=solidMat()
  const boulder = pbr(0xffffff,.9,0,{map:maps.rock,vertexColors:true})
  const rng=random(0xcc77002)
  const rockSet=[636,42,71,7].map(stoneGeometry)
  const panels=new Build()
  for(let block=-7;block<7;block++){
    const z0=block*128
    const widths=[CITY,-484,-551,-616,-684,-750,-828,-1140]
    for(let i=0;i<widths.length-1;i++){
      const left=widths[i+1],right=widths[i]
      const w=i===widths.length-2?9:quality===0?17:28
      const h=i===widths.length-2?12:quality===0?64:96
      const shape=new Float32Array(3*(w+1)*(h+1))
      const uv=new Float32Array(2*(w+1)*(h+1))
      let j=0
      const g=grid(w,h,(s,t)=>{
        const u=left+(right-left)*s,z=z0+t*128
        const d=fromRidge(u,z)
        const branch=Math.max(branchDist(z),-d)
        shape.set([d,z,branch],3*j)
        uv.set([(coast(z)+u)/4.77,-z/4.77],2*j++)
        return vec(...way(u,z))
      },false,true)
      g.setAttribute('lane',new T.BufferAttribute(shape,3))
      g.setAttribute('uv',new T.BufferAttribute(uv,2))
      const tile=new T.Mesh(g,surface)
      tile.receiveShadow=true
      scene.add(tile)
    }

    const rails=new Build(),rocks=new Build(),shrubs=new Build()
    for(let j=0;j<32;j++) {
      const t=z0+j*4,mid=t+2
      for(const side of [-1,1]){
        if (side===1 && (branchDist(mid)<10||Math.abs(mid)<24))continue
        const offset=side*6.79
        const a=at(t,offset,.779),b=at(t+4,offset,.779)
        const c=at(t,offset,.502),d=at(t+4,offset,.502)
        rails.rod(at(t,offset,-.168),at(t,offset,.897),.054,0x596460,.061,6)
        rails.rod(a,b,.088,steel,.088,7)
        rails.rod(c,d,.053,steel,.053,6)
        const dx=b[0]-a[0],dz=b[2]-a[2]
        world.box((a[0]+b[0])/2,mid,.163,Math.hypot(dx,dz)+.075,Math.atan2(dx,dz),.844)
        if(j%2===0) {
          const p=at(t,offset,.865)
          rails.box(p,[.135,.079,.084],gold)
        }
        if(j%12===1 && side<0) {
          const a=at(t,offset,1.953)
          const right= Math.sign(bend(t-5)-bend(t+5))===1
          const {box,rod}=paintBoxAt(rails,...a,Math.atan(bend(t)))
          rod([0,-2.047,0],[0,.12,0],.037,steel)
          box(0,0,0,.819,.936,.078,gold)
          for(const k of [-1,1]){
            rod([-.188*(right?1:-1),k*.303,.061],[.132*(right?1:-1),0,.061],.078,0x1f2823)
          }
        }
      }
      for(let k=0;k<4;k++){
        const s=rng()<.58?-1:1
        const off=rng(8.86,s<0?40:26.3)*s
        if(s===1 && (Math.abs(t)<66 || branchDist(t)<12))continue
        const r=s<0?rng(1.09,4.07):rng(.48,2.25)
        const p=at(t,off,-r*.28)
        const q=new T.Quaternion().setFromAxisAngle(Y,rng(0,TAU))
        const size=vec(r*1.14,r*rng(.95,1.8),r*.813)
        rocks.stamp(pick(rng,rockSet),new T.Matrix4().compose(vec(...p),q,size),pick(rng,[0xcacacd,0x99978c,0xa2a793,0xada593]))
        world.disc(p[0],p[2],r*.72,size.y)
      }
      for(let i=0;i<16;i++){
        const side=rng()<.56?-1:1
        const z=t+rng(0,4)
        const offset=rng(5.72,10.07)*side
        if (side>0&&branchDist(z)<9.7)continue
        const p=at(z,offset,0)
        const a=rng(0,TAU)
        const s=rng(.26,.65)
        for(let l=0;l<4;l++){
          const theta=a+l*1.54
          const vx=s*Math.cos(theta),vz=s*Math.sin(theta)
          const w=.074
          shrubs.face([p[0]-.035,p[1]-.12,p[2]],[p[0]+.035,p[1]-.12,p[2]],
            [p[0]+vx+w,p[1]+s*.7,p[2]+vz],[p[0]+vx,p[1]+s*.84,p[2]+vz],pick(rng,[0x658033,0x536e3c,0x9c9b3c,0x42542f]),[0,0,1,1],.17)
        }
      }
    }
    detail.register(rails.mesh(scene,flat),287)
    detail.register(rocks.mesh(scene,boulder),282)
    detail.register(shrubs.mesh(scene,flat,false),89)
  }
  const deck=new Build(),top=ridge(0)
  // Raised viewing terrace on the ocean side of the road.
  const y=108.006
  for(let i=0;i<67;i++){
    const z=-27.4+i*.29
    const x=coast(z)-567.1
    deck.box([x,y-.091,z],[35,.181,.28],pick(rng,[0xc08d63,0xac7546,0xb47d54,0xaa7c59]),0,.52)
  }
  for(let j=0;j<=12;j++){
    const z=-27.4+19.2*j/12
    const x=coast(z)-549.62
    deck.rod([x,y-.118,z],[x,y+1.013,z],.05,0x41494b)
    if(j===0)continue
    const prev=z-1.6,x0=coast(prev)-549.62
    for (const dy of [.376,.623,.995])deck.rod([x0,y+dy,prev],[x,y+dy,z],dy>.7?.053:.013,dy>.7?0xae7a4c:0x757b80)
    world.box((x+x0)/2,z-.8,.161,1.712,Math.atan((x-x0)/1.6),2.1)
  }
  for(const z of [-24.9,-12.1]) {
    const x=coast(z)-559
    bench(deck,x,y,z,Math.PI*.5)
    world.box(x,z,2.1,.66,Math.PI*.5,.92)
  }
  for(const s of [-1,1]){
    for (let i=0;i<5;i++){
      const z=8.14+i*2.7
      const u=top+29.6
      const [x,y,t]=way(u,z*s)
      bench(deck,x,y,t,Math.PI*.5)
      world.box(x,t,2.05,.675,Math.PI*.5,.92)
    }
    const p=way(top+11.12,s*6.56)
    const key=paintBoxAt(deck,...p,Math.PI/2)
    key.rod([0,0,0],[0,2.51,0],.058,steel)
    key.box(0,2.256,.07,2.44,.69,.135,0x482f1d)
    card(panels,key.point,0,2.256,.143,2.404,.645,sign.uv(29))
    world.disc(p[0],p[2],.091,2.6)
  }
  deck.mesh(scene,flat)
  panels.mesh(scene,sign.mat,false)
}
