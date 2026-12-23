import * as T from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { grid, part, vec } from './shape.ts'
import type { Textures } from './assets.ts'
import { SEA } from '../core/map.ts'
import { clamp } from '../core/math.ts'
import { night } from './night.ts'

export const LIGHTS = [
  { sky:'dawn', time:'06:25', alt:.28, yaw:.97, uv:.638, height:.128, radiance:.456,
    tint:[1.02,.92,.92], sun:0xffd69a, power:6.25, scattered:0xf8ceb1, hemi:0xb8d3ff, ground:0xe9b38b, fill:1.62, density:.00175 },
  { sky:'noon', time:'13:10', alt:1.06, yaw:1.68, uv:.597, height:.175, radiance:.66,
    tint:[.9,.97,1.05], sun:0xfff2d8, power:3.58, scattered:0xc0e0ef, hemi:0xc1dbff, ground:0xd9bfa9, fill:1.65, density:.00134 },
  { sky:'dusk', time:'17:45', alt:.193, yaw:2.33, uv:.60, height:.041, radiance:.55,
    tint:[1.25,.78,.85], sun:0xffb36d, power:6, scattered:0xf4b999, hemi:0xadc2ff, ground:0xffb37f, fill:1.45, density:.00212 },
  { sky:'blue', time:'18:35', alt:.31, yaw:.73, uv:.612, height:.085, radiance:.172,
    tint:[.64,.58,1.08], sun:0xa3b4ff, power:.788, scattered:0x485886, hemi:0x879fe6, ground:0x9a6f74, fill:.93, density:.0019 },
] as const

export const skyMath = /* glsl */`
  uniform vec3 solar;
  uniform sampler2D vault;
  uniform vec4 sphere;
  uniform vec3 tint;
  uniform vec3 mist;
  uniform vec3 lightColor;
  uniform float power;
  uniform float haze;
  uniform float blueHour;
  const float pi = 3.14159265359;
  vec3 skyRadiance(vec3 d) {
    float altitude = asin(clamp(d.y,0.,1.));
    float b = max(0.,altitude - (sphere.y-sphere.z)*(1.-smoothstep(sphere.y,1.570796,altitude)));
    b += max(0.,sphere.z-.009)*max(0.,1.-altitude/sphere.y)*.45;
    b = mix(altitude,b,1.-smoothstep(.42,1.3,sphere.y));
    float azimuth = atan(d.x,-d.z) / (pi*2.) + sphere.x;
    vec3 encoded = texture(vault,vec2(azimuth,clamp(b*.63661977,.002,.999))).rgb;
    vec3 raw = (exp2(encoded*8.)-1.) * (sphere.w/6.) * tint;
    float mu = clamp(dot(solar,d),0.,1.);
    if(blueHour>.5) {
      vec3 hue=mix(vec3(.066,.118,.334),vec3(.554,.12,.17),pow(mu,3.)*exp(-altitude*3.13));
      vec3 sunset=mix(vec3(.122,.114,.34),vec3(1.33,.266,.09),pow(mu,7.));
      vec3 purple=mix(vec3(.045,.089,.222),vec3(.575,.147,.31),exp(-altitude*6.)*pow(mu,2.));
      raw=pow(max(raw,vec3(0.)),vec3(.8))*hue*1.91+purple*.34;
      raw=mix(raw,sunset,.77*exp(-altitude*8.6));
    }else{
      float sun = 1.-smoothstep(.0041,.0059,length(solar-d));
      vec3 atm = mix(vec3(.185,.4,.72),mist,exp(-altitude*3.1));
      raw = mix(raw,atm,.23);
      raw = mix(raw, mist*.88, .45*exp(-altitude*12.));
      raw += (sun*22.+pow(mu,1100.)*1.6+pow(mu,18.)*.32)*lightColor;
    }
    return mix(mist*(.68-.26*blueHour),raw,smoothstep(-.06,.005,d.y));
  }
`

const skyV = /* glsl */`
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix)*ray,1.);
    gl_Position=clip.xyww;
  }
`

export function atmosphere(scene:T.Scene,renderer:T.WebGLRenderer,maps:Textures,quality:number) {
  const sun = new SunLight(0xffddb5,5)
  sun.castShadow = true
  const side = [1024,1536,2560,3584][quality]
  sun.shadow.mapSize.set(side,side)
  sun.shadow.camera.far = [52,70,94,105][quality]
  sun.shadow.normalBias = [.047,.034,.022,.018][quality]
  sun.shadow.bias = -.000075
  sun.shadow.radius = [1.1,1.2,1.65,2.1][quality]
  sun.shadow.intensity = .96
  const hemi = new T.HemisphereLight()
  scene.add(sun,hemi)
  const uniforms = {
    solar:{value:sun.position}, vault:{value:maps.dawn},
    sphere:{value:new T.Vector4()}, tint:{value:new T.Color()}, mist:{value:new T.Color()},
    lightColor:{value:sun.color}, power:{value:1}, haze:{value:.002}, clock:{value:0},blueHour:night,
  }
  const skyMaterial=new T.ShaderMaterial({
    uniforms, side:T.BackSide, depthWrite:false,
    vertexShader: skyV,
    fragmentShader: /* glsl */`
    varying vec3 ray;
    ${skyMath}
    void main() {
      vec3 d=normalize(ray);
      vec3 radiance = skyRadiance(d);
      if (d.y<-.028) radiance = mix(radiance,vec3(.11,.149,.158),smoothstep(.028,.4,-d.y));
      gl_FragColor=vec4(radiance,1.);
    }`
  })
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),skyMaterial)
  sky.frustumCulled=false
  sky.renderOrder=10
  scene.add(sky)
  const fog=new T.FogExp2(0xfde5ca,.002)
  scene.fog=fog

  function ridge(id:'pao'|'dois'|'corcovado',x:number,z:number,width:number,ratio:number,orientation:number,depth:number,offset:number) {
    const geo=grid(120,36,(u,v)=>{
      const dx=(u-.5)*width
      const shape = Math.sin(Math.PI*u)*(.58+.42*Math.cos(Math.PI*v*.72))
      const dz = depth*(shape+.09*Math.sin(u*19.4)*Math.sin(v*4)+.065*Math.sin(50*u))
      const fall = id==='pao' ? 1 : Math.sin(Math.PI*clamp(u*4,0,.5))*Math.sin(Math.PI*clamp((1-u)*4,0,.5))
      return vec(dx,width*ratio*v*fall+offset,dz)
    })
    const mat=new T.ShaderMaterial({
      uniforms:{ ...uniforms, viewMap:{value:maps[id]}, size:{value:id==='pao'?.78:1} },
      side:T.DoubleSide,
      vertexShader: /* glsl */`
        varying vec2 st;
        varying vec3 world;
        void main(){
          st=uv;
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }
      `,
      fragmentShader: /* glsl */`
        varying vec2 st;
        varying vec3 world;
        uniform sampler2D viewMap;
        uniform vec3 mist,tint,solar;
        uniform float haze, size, blueHour;
        void main(){
          vec4 texel=texture(viewMap,st);
          if(texel.a<.095)discard;
          vec3 d=world-cameraPosition;
          float sunlit = max(0.,dot(normalize(d),solar));
          float h = (1.-.75*st.y);
          float extinction = 1.-exp(-haze*length(d)*.154*size*h);
          vec3 light = mix(vec3(.42,.61,.77),mist*.91,pow(sunlit,6.));
          vec3 color=texel.rgb*tint*(1.07+.21*st.y);
          if (blueHour>.5){
            color*=vec3(.164,.16,.265);
            light=mix(vec3(.061,.083,.176),vec3(.174,.089,.174),pow(sunlit,3.));
            float dots=step(.51,texel.r)*step(.89,fract(sin(dot(floor(st*vec2(1550.,516.)),vec2(13.13,32.335)))*713.91));
            color+=vec3(1.75,.813,.235)*dots*(1.-smoothstep(.08,.31,st.y));
          }
          gl_FragColor=vec4(mix(color,light,extinction),1.);
        }`
    })
    const obj=part(scene,geo,mat,[x,SEA,z])
    obj.rotation.y=orientation
    obj.castShadow=false
  }
  ridge('pao',230,-2140,1660,.32,-.1,220,-25)
  ridge('dois',-180,2220,2110,.317,Math.PI-.03,220,-4)
  ridge('corcovado',-1670,-12,3960,.25,Math.PI*.5,210,-60)
  ridge('corcovado',-1640,-2110,2540,.216,.44,310,-72)
  ridge('dois',-1540,2210,2460,.242,Math.PI-.4,350,-38)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = new T.Scene()
  const probeSky=sky.clone()
  env.add(probeSky)
  const environments = new Map<number,T.WebGLRenderTarget>()
  function setTime(index:number) {
    const light=LIGHTS[clamp(index,0,LIGHTS.length-1)]
    night.value=index===3 ? 1:0
    const az=light.yaw,alt=light.alt
    sun.position.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt)).normalize()
    sun.color.set(light.sun)
    sun.intensity=light.power
    hemi.color.set(light.hemi)
    hemi.groundColor.set(light.ground)
    hemi.intensity=light.fill
    uniforms.vault.value=maps[light.sky]
    uniforms.sphere.value.set(light.uv-az/(2*Math.PI),alt,light.height,light.radiance)
    uniforms.tint.value.setRGB(light.tint[0],light.tint[1],light.tint[2])
    uniforms.mist.value.set(light.scattered)
    uniforms.haze.value=light.density
    uniforms.power.value=sun.intensity
    fog.color.set(light.scattered).multiplyScalar(.78)
    fog.density=light.density*1.47
    if (!environments.has(index)) {
      environments.set(index,pmrem.fromScene(env,.04,.05,30,{size:quality>1?256:128}))
    }
    scene.environment=environments.get(index)!.texture
    scene.environmentIntensity=night.value?.237:.38
  }
  setTime(0)
  function altitude(height:number){
    const t=clamp(height/116)
    fog.density=uniforms.haze.value*(1.255-.723*t)
    fog.color.copy(uniforms.mist.value).multiplyScalar(.65+.058*t)
  }
  return {sun,uniforms,setTime,altitude}
}
export type Atmosphere = ReturnType<typeof atmosphere>
