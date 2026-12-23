import * as T from 'three'
import { beachEdge, coast, SEA } from '../core/map.ts'
import { clamp, random, TAU } from '../core/math.ts'
import type { Atmosphere } from './sky.ts'
import { skyMath } from './sky.ts'
import { grid, vec } from './shape.ts'

/** Tileable wave-slope field built by superimposing directional harmonics.
 * Stored on the GPU with mips so highlights stay stable at grazing angles. */
function waveSlopes() {
  const size=256
  const pixels=new Uint8Array(size*size*4)
  const rand=random(3242321)
  const z = new Float32Array(size*size)
  const table = Array.from({length:size},(_,i)=>Math.sin(i*TAU/size))
  for(let i=0;i<116;i++){
    const a=rand(-1.3,1.3), len=rand(2,12)*rand(1,6)
    const fx=Math.round(Math.cos(a)*len),fy=Math.round(Math.sin(a)*len*.7)
    const phase=Math.floor(rand(0,size))
    for (let y=0;y<size;y++) {
      let px=y*fy+phase
      for(let x=0;x<size;x++,px+=fx) z[y*size+x]+=table[px&255]/Math.pow(len,.83)
    }
  }
  for (let y=0;y<size;y++) for(let x=0;x<size;x++){
    const k=x+size*y
    pixels[k*4] = clamp(.5+(z[(x+1)%size+size*y]-z[(x+size-1)%size+size*y])*.32)*255
    pixels[k*4+1] = clamp(.5+(z[(k+size)%z.length]-z[(k+z.length-size)%z.length])*.45)*255
    pixels[k*4+2] = clamp(.5+z[k]*.14)*255
    pixels[k*4+3]=255
  }
  const tex=new T.DataTexture(pixels,size,size)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

export function ocean(scene:T.Scene, sky:Atmosphere, quality:number) {
  const mat = new T.ShaderMaterial({
    uniforms:{...sky.uniforms, slopes:{value:waveSlopes()}},
    vertexShader: /* glsl */`
      attribute float shelf;
      uniform float clock;
      varying vec3 world;
      varying float offshore;
      varying vec2 gradient;
      varying float spray;
      void main(){
        vec3 p=position;
        float t=clock;
        float swell = smoothstep(-3.,12.,shelf);
        float a=shelf*.52+t*1.48+sin(p.z*.12+t*.28)*.65;
        float b=p.x*.226+p.z*.083+t*.93;
        float c=p.x*.54-p.z*.29+t*1.27;
        float f=pow(.5+.5*sin(a),3.);
        p.y+=mix(.1*sin(t*1.35+.19*p.z),.14*sin(b)+.075*sin(c),swell);
        p.y+=mix(.28,.155,swell)*f-.045;
        gradient=vec2(.031*cos(b)+.042*cos(c)+.093*cos(a)*f, .013*cos(b)-.022*cos(c));
        world=p;
        offshore=shelf;
        spray=f;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: /* glsl */`
      ${skyMath}
      uniform float clock;
      uniform sampler2D slopes;
      varying vec3 world;
      varying float offshore;
      varying vec2 gradient;
      varying float spray;
      void main() {
        vec3 view=cameraPosition-world;
        float dist=length(view);
        vec3 V=view/dist;
        vec2 st=world.xz;
        vec3 f0 = texture(slopes,st/16.+vec2(.042,.006)*clock).rgb;
        vec3 f1 = texture(slopes,-st.yx/10.+vec2(.016,-.026)*clock).rgb;
        vec3 f2 = texture(slopes,st/3.3+vec2(.069,-.032)*clock+f0.xy*.034).rgb;
        vec2 micro = f0.xy+f1.yx+f2.xy-1.5;
        vec2 slope = gradient*.92 + micro*.31;
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
        float NdotV = max(0.,dot(N,V));
        float fresnel = .035+.91*pow(1.-NdotV,4.);
        vec3 R=reflect(-V,N);
        R.y=max(.02,R.y);
        vec3 reflected=min(skyRadiance(normalize(R)),vec3(3.2));
        float shallow=1.-smoothstep(-2.,65.,offshore);
        vec3 sea=mix(vec3(.006,.072,.135),vec3(.012,.295,.258),shallow);
        sea *= .56+solar.y*.47+spray*.25;
        vec3 water=mix(sea*tint,reflected*vec3(.39,.5,.56),fresnel*.87);
        vec3 H=normalize(V+solar);
        float highlight=pow(max(0.,dot(N,H)),430.);
        water+=lightColor*highlight*power*1.54;
        float lace=(f0.b*.55+f1.b*.25+f2.b*.2);
        float crest=smoothstep(.57,1.02,spray)*(1.-smoothstep(2.,36.,offshore));
        float foam=smoothstep(.48,.84,lace+.28*crest+.19*(1.-smoothstep(-.8,3.8,offshore)));
        foam*=clamp(crest*1.35+1.-smoothstep(-1.,4.7,offshore),0.,1.);
        water=mix(water,vec3(.92,.983,1.)*tint*(.62+lace*.54),foam*.98);
        float fog=1.-exp(-dist*haze*.34);
        vec3 atmosphere=mix(vec3(.36,.6,.77),mist,pow(max(dot(solar,-V),0.),6.));
        if(blueHour>.5) {
          atmosphere=vec3(.043,.061,.155);
          water=mix(water*.39,reflected*.57,fresnel);
        }
        gl_FragColor=vec4(mix(water,atmosphere*.78,fog),1.);
      }
    `
  })
  // Keep the shore tessellated, then widen rings towards the horizon.
  for(let j=-10;j<10;j++) {
    const near= j>=-8 && j<8
    const a=near ? j*112 : (j<0 ? -896+(j+8)*1500 : 896+(j-8)*1500)
    const w=near ? [58,82,112,148][quality] : 42
    const h=near ? [52,84,108,148][quality] : 16
    const shelves = new Float32Array((w+1)*(h+1))
    let i=0
    const geo=grid(w,h,(u,v)=>{
      const z=a+v*(near ? 112 : 1500)
      const s=clamp(z,-896,896)
      const r=-10+u*52+Math.pow(u,4)*62+Math.pow(u,12)*3660
      shelves[i++]=r
      return vec(coast(s)+beachEdge(s)+r,SEA,z)
    },false,true)
    geo.setAttribute('shelf',new T.BufferAttribute(shelves,1))
    scene.add(new T.Mesh(geo,mat))
  }
}
