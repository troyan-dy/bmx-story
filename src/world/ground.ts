import * as T from 'three'
import { grid, pbr, vec } from '../gfx/shape.ts'
import type { Textures } from '../gfx/assets.ts'
import { print } from '../gfx/assets.ts'
import { AVENUES, BLOCK, CITY, coast, CROSS, EDGE, elevation, RAMPS, SAND, slope } from '../core/map.ts'
import { mix, random } from '../core/math.ts'
import { Build, Visibility } from './build.ts'
import { PAVEMENT, puddles, reflectionGLSL, reflectionUniforms, wetLight } from '../gfx/reflections.ts'
import type { WetRoad } from '../gfx/reflections.ts'
import { night, pools } from '../gfx/night.ts'
import type { XYZ } from '../gfx/shape.ts'

type Kind = 'road'|'cycle'|'wave'|'tile'|'sand'|'stone'|'green'|'park'
const periods = {road:4.7,cycle:3.74,wave:.61,tile:3.66,sand:5.7,stone:1.55,green:7.8,park:4.2}
const common = /* glsl */`
  uniform sampler2D patina;
  float noise1(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1211,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  float stripe(float d,float w,float aa) {
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
`

const surfaces:Record<Kind,string> = {
  road: /* glsl */`
    vec3 roadBase = mix(albedo,wear, .22);
    float lane = smoothstep(.34,1.3,abs(mod(at.x+3.45,3.55)-1.77));
    albedo = roadBase*(.73+.16*lane+varia*.12);
    surfaceGloss=.57 + .09*lane + .065*varia;
    if(at.x > -27.37 && at.x < -5.23) {
      float u = at.x+16.3;
      float cross = abs(mod(at.y+64.,128.)-64.);
      float dashed = max(stripe(abs(u)-3.83,.061,aa),stripe(abs(u)-7.19,.061,aa));
      float limits = max(stripe(abs(u)-10.66,.08,aa),stripe(abs(u)-.95,.069,aa));
      float junction = smoothstep(5.1,5.4,cross);
      float zebra = stripe(cross-8.6,1.72,aa)*stripe(mod(at.x,.92)-.46,.24,aa);
      float line = stripe(cross-11.65,.18,aa);
      float mark = max(zebra,max(line,max(dashed*stripe(mod(at.y,7.)-3.5,1.87,aa),limits)*smoothstep(10.1,10.6,cross)));
      albedo=mix(albedo,vec3(.87,.86,.75),mark*paint*junction);
    }
  `,
  cycle: /* glsl */`
    float t = abs(at.x);
    float fade = 1.-smoothstep(1.92,2.28,t);
    float tires = 1.-smoothstep(0.,.72,abs(t-1.08));
    float abrasion = smoothstep(.25,.55,wear.r+albedo.r+.02*varia);
    vec3 pigment = vec3(.303,.061,.041)*(albedo.r*6.9+.38);
    albedo = mix(albedo,pigment,(.95-.4*abrasion)*(.8+.2*fade));
    albedo*=mix(1.,.52,smoothstep(1.86,2.4,t));
    albedo *= .82+varia*.23+.11*tires;
    float rim = stripe(t-2.116,.068,aa);
    float center = stripe(at.x,.053,aa) * stripe(mod(at.y+1.,5.8)-2.9,1.33,aa);
    albedo=mix(albedo,vec3(.97,.87,.7),paint*rim);
    albedo=mix(albedo,vec3(1.,.61,.083),paint*center);
    surfaceGloss = .57-.08*tires+.096*varia;
  `,
  wave: /* glsl */`
    // Portuguese pavement. Quantize the wave boundary to individual limestone/basalt chips.
    vec2 stone=at/.072;
    float row=floor(stone.y);
    float phase=noise1(vec2(1.,row))*.57;
    float cell=floor(stone.x+phase);
    vec2 chip=vec2(cell-phase+.5,row+.5)*.072;
    float arc=1.07*sin(chip.y*1.114)+.154*sin(chip.y*2.228+.48);
    float width=mod(chip.x+arc,2.77);
    float weight=1.-smoothstep(.59,.62,width);
    float rand=noise1(vec2(cell,row));
    float farT=smoothstep(.047,.14,aa);
    float farEdge=abs(mod(at.x+1.07*sin(at.y*1.114)+.154*sin(at.y*2.228+.48)-.3+1.385,2.77)-1.385);
    weight=mix(weight,stripe(farEdge,.33,aa+.012),.60+.40*farT);
    vec3 pattern=mix(vec3(.626,.564,.473),vec3(.026,.028,.03),weight);
    float stoneL=clamp(dot(albedo,vec3(.98,1.36,.98)),.21,1.3);
    vec2 mortar=abs(fract(stone+vec2(phase,0.))-.5);
    float grout = mix(smoothstep(.396,.49,max(mortar.x,mortar.y)),.17,smoothstep(.004,.04,aa));
    albedo = pattern * (.6+.58*stoneL) * (.8+.38*mix(rand,.5,farT)) * (1.-.33*grout);
    albedo *= .82+.21*varia;
    surfaceGloss = .535 + .12*stoneL - .096*weight;
  `,
  tile: /* glsl */`
    albedo *= vec3(1.34,1.37,1.46)*(.77+.27*varia);
    surfaceGloss=.64+.14*varia;
  `,
  sand: /* glsl */`
    float t=at.x-54.-sin(at.y*.016)*4.-sin(at.y*.057)*1.5;
    float wet=smoothstep(-7.,-1.85,t+.56*sin(at.y*1.35)+varia*.74);
    float edge=smoothstep(12.4,14.,at.x+varia*.4);
    albedo*=vec3(1.655,1.69,1.73)*(.81+.21*varia)*mix(1.,.43,wet)*(.66+.34*edge);
    surfaceGloss=mix(.95,.247,wet);
  `,
  stone: /* glsl */`
    albedo*=vec3(.91,.97,.99)*(.7+.24*varia);
    float arrow = stripe(at.y-128.*floor(at.y/128.+.5),.05,aa);
    albedo=mix(albedo,vec3(.81,.59,.22),arrow*paint*.66);
    surfaceGloss=.66+.08*varia;
  `,
  green: /* glsl */`
    albedo*=vec3(.66,1.34,.73)*(.84+.29*varia);
  `,
  park: /* glsl */`
    vec2 dist = abs(at+vec2(67.,448.));
    float tf = abs(dist.x-12.);
    float excess = max(dist.y-28.,0.);
    float loop = abs(length(vec2(dist.x,excess))-12.);
    float inner = 1.-smoothstep(3.84,3.98,loop);
    vec3 pavement = vec3(.351,.336,.311);
    vec3 teal = vec3(.023,.203,.22);
    vec3 saffron = vec3(.86,.43,.037);
    vec3 base=mix(pavement,teal,inner);
    base=mix(base,saffron,stripe(loop-4.1,.246,aa));
    float border=max(stripe(loop-4.67,.066,aa),stripe(loop-3.68,.084,aa));
    float center=stripe(tf,.061,aa)*stripe(mod(at.y,3.2)-1.6,.79,aa)*(1.-smoothstep(26.,29.,dist.y));
    base=mix(base,vec3(.93),max(border,center));
    float r=length(dist);
    base=mix(base,vec3(.038,.114,.141),1.-smoothstep(4.2,4.27,r));
    base=mix(base,saffron,stripe(r-4.35,.143,aa));
    albedo=base*clamp(albedo.r*2.42+.37,.52,1.53)*(.72+varia*.29);
    surfaceGloss=.56+.11*varia;
  `,
}

function material(maps:Textures,kind:Kind,water:WetRoad) {
  const name = ({road:'asphalt',cycle:'asphalt',sand:'sand',stone:'stone',wave:'stone',tile:'tiles',green:'earth',park:'dust'} as const)[kind]
  const scale=periods[kind]
  const normal = kind==='wave' ? .61 : kind==='sand' ? .49 : .65
  const mat = pbr(0xffffff,.75,0,{
    map:maps[name],normalMap:name==='earth'?null:maps[`${name}-n`],
    normalScale:new T.Vector2(normal,normal),
  })
  mat.customProgramCacheKey=()=>kind
  mat.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:maps.dust}
    const wet=kind!=='sand' && kind!=='green'
    if(wet) {
      Object.assign(shader.uniforms,water)
      shader.uniforms.blueHour=night
      shader.vertexShader='varying vec3 streetPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        streetPosition=position;
      `)
      shader.fragmentShader='uniform float blueHour;\n'+reflectionGLSL+shader.fragmentShader.replace('#include <opaque_fragment>',pools+wetLight+'\n#include <opaque_fragment>')
    }
    shader.fragmentShader=common+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      vec2 at = vMapUv*vec2(${scale},-${scale});
      float aa = clamp(fwidth(at.x)*.42+fwidth(at.y)*.18,.003,.48);
      vec3 albedo=texture(map,vMapUv).rgb;
      vec3 wear=texture(patina,at.yx*.067).rgb;
      float varia = clamp(4.5*wear.r+texture(patina,at*.27).b*2.-.33,.2,1.71);
      float paint=clamp(.24+albedo.r*5.2+wear.r*.94,.18,.91);
      float surfaceGloss=.79;
      ${surfaces[kind]}
      diffuseColor.rgb *= albedo;
      ${wet ? puddles:''}
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor = surfaceGloss;')
  }
  return mat
}

function symbolTexture() {
  const map=print(512,1024,(c,w,h)=>{
    c.strokeStyle='#fff5dc'
    c.fillStyle=c.strokeStyle
    c.lineWidth=28
    c.lineCap=c.lineJoin='round'
    c.beginPath()
    c.moveTo(w*.5,65);c.lineTo(w*.5,305)
    c.moveTo(122,190);c.lineTo(w*.5,55);c.lineTo(w-122,190)
    c.stroke()
    for(const x of [124,388]){
      c.beginPath()
      c.ellipse(x,780,91,125,0,0,Math.PI*2);c.stroke()
    }
    c.beginPath()
    c.moveTo(124,780);c.lineTo(211,559);c.lineTo(350,579);c.lineTo(271,779);c.closePath()
    c.moveTo(271,779);c.lineTo(189,475);c.moveTo(144,475);c.lineTo(218,475)
    c.moveTo(388,780);c.lineTo(331,460);c.lineTo(399,462)
    c.stroke()
    const rng=random(129)
    for(let i=0;i<8702;i++) c.clearRect(rng(0,w),rng(0,h),rng(1,4),rng(1,4))
  })
  return pbr(0xffedcc,.72,0,{map,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
}

export function groundMesh(scene:T.Scene, maps:Textures,detail:Visibility) {
  const palette = new Map<Kind,T.MeshStandardMaterial>()
  const water=reflectionUniforms()
  const concrete=pbr(0xffffff,.86,0,{vertexColors:true})
  const symbol=symbolTexture()
  function strip(kind:Kind,left:number,right:number,near:number,far:number,bias=0) {
    if(!palette.has(kind)) palette.set(kind,material(maps,kind,water))
    const dx=kind==='sand'?1.1:5
    const columns=Math.max(1,Math.ceil((right-left)/dx))
    const rows=Math.max(1,Math.ceil((far-near)/(kind==='sand'?1.25:2)))
    const geo=grid(columns,rows,(s,t)=>{
      const u=mix(left,right,s),z=mix(near,far,t)
      return vec(coast(z)+u,elevation(u,z)+bias,z)
    },false,true)
    const uv=geo.getAttribute('uv')
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,mix(left,right,uv.getX(i))/periods[kind],-mix(near,far,uv.getY(i))/periods[kind])
    }
    const mesh=new T.Mesh(geo,palette.get(kind))
    mesh.layers.set(PAVEMENT)
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  for(let z=-896;z<896;z+=BLOCK) {
    const end=z+BLOCK
    strip('cycle',-2.32,2.32,z,end)
    strip('wave',2.32,SAND,z,end)
    strip('tile',-5.3,-2.32,z,end)
    strip('road',-27.3,-5.3,z,end,-.047)
    strip('sand',SAND,88,z,end+.008)
    const edges=new Build()
    for(let k=0;k<BLOCK;k+=2) {
      const z0=z+k,z1=z0+2
      for(const u of [-5.3,-27.3,SAND]) {
        const a:XYZ=[coast(z0)+u,-.17,z0], b:XYZ=[coast(z1)+u,-.17,z1]
        const c:XYZ=[b[0],.034,z1],d:XYZ=[a[0],.034,z0]
        if(u===-5.3)edges.face(a,b,c,d,0xb1aaa0)
        else edges.face(b,a,d,c,0xb9afa1)
        const offset=u===-5.3?.14:-.17
        edges.box([coast(z0+1)+u+offset,.008,z0+1],[.34,.052,2.006],0xb8afa2,Math.atan(slope(z0+1)))
      }
      const m=z0+1
      if(Math.abs(m-Math.round(m/BLOCK)*BLOCK)>6) {
        edges.box([coast(m)-16.3,.011,m],[1.26,.162,2.02],0xb0a599,Math.atan(slope(m)),.56)
      }
    }
    detail.register(edges.mesh(scene,concrete,false),245)
    for(const sign of [-1,1]) for(let d=0;d<2;d++) {
      const s=z+12+64*d
      const mark=new T.Mesh(new T.PlaneGeometry(1.025,2.24),symbol)
      mark.rotation.set(-Math.PI/2,Math.atan(slope(s))+(sign<0?Math.PI:0),0,'YXZ')
      mark.position.set(coast(s)+1.08*sign,.009,s)
      mark.receiveShadow=true
      scene.add(mark)
      detail.register(mark,65)
    }
    const out = [-27.3,...AVENUES.slice(1).flatMap(u=>[u+5,u-5]),CITY]
    for(let i=0;i<out.length-1;i++) {
      const l=out[i+1],r=out[i]
      const street = l < -240 ? 'stone' : 'road'
      if(i%2!==0) strip(street,l,r,z,end,-.033)
      else {
        strip(street,l,r,z,z+5,-.025)
        strip('tile',l,r,z+5,end-5)
        strip(street,l,r,end-5,end,-.025)
        // The narrow dark lip prevents seeing through the slight road/curb height difference.
        strip('road',l-.1,r+.1,z+4.97,end-4.97,-.047)
      }
    }
  }
  for (const [u,z] of [[-256,-64],[-352.5,448],[-67.5,-448]]) {
    const wide = u>-100?29.5:u<-300?37.5:39
    strip(u>-100?'park':'green',u-wide,u+wide,z-53,z+53,.033)
  }
  for (const z of CROSS) {
    const lines=new Build()
    for (const u of AVENUES.slice(1)) {
      for(let j=0;j<BLOCK-16;j+=6.4) {
        if(z===EDGE) break
        const s=z+j+9
        const x=coast(s)+u
        lines.box([x,elevation(u,s)-.019,s],[.095,.019,2.81],0xe8cda3,Math.atan(slope(s)))
      }
    }
    for(let i=0;i<10;i++) {
      const p=z+i*.925-4.17
      const x=coast(p)-30
      lines.box([x,-.017,p],[2.7,.018,.48],0xcdc6b8)
    }
    detail.register(lines.mesh(scene,concrete,false),146)
  }
  const ramps=new Build()
  for(const ramp of RAMPS) {
    const {u,z,h,width,length,dir}=ramp
    const p=(s:number,t:number,offset=0):XYZ=>{
      const at = z+(t-.5)*length*dir
      const q = u+s*width
      return [coast(at)+q,elevation(q,at)+.032+h*t*(.45+.55*t)+offset,at]
    }
    for(let i=0;i<20;i++) {
      const t=i/20, next=(i+1)/20
      ramps.face(p(-.5,t),p(.5,t),p(.5,next),p(-.5,next),i%2===0?0xa66942:0xb97549,[0,0,1,1],.91)
      for(const s of [-1,1]) {
        ramps.face(p(.5*s,t),p(.5*s,next),p(.5*s,next,-h*next),p(.5*s,t,-h*t),0x1b2b30)
        ramps.face(p(.5*s,t,.006),p(.45*s,t,.006),p(.45*s,next,.006),p(.5*s,next,.006),i%4<2 ? 0xf6ae13 : 0x34362f)
      }
    }
    ramps.face(p(-.5,1),p(.5,1),p(.5,1,-h),p(-.5,1,-h),0x18505b)
    ramps.rod(p(-.51,1),p(.51,1),.039,0xb3b4ab)
    for (let j=0;j<=4;j++)ramps.rod(p(-.5+j*.25,1),p(-.5+j*.25,1,-h),.04,0x273b40)
    for(const t of [.22,.49,.76]) for(const s of [-1,1]) {
      ramps.face(p(0,t+.09,.017),p(.24*s,t-.02,.017),p(.24*s,t-.07,.017),p(0,t+.04,.017),0xffead1)
    }
  }
  const rampMat=concrete.clone()
  rampMat.side=T.DoubleSide
  ramps.mesh(scene,rampMat)
  return water
}
