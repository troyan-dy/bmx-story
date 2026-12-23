import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Atmosphere } from './sky.ts'
import { vec } from './shape.ts'
import { clamp } from '../core/math.ts'

const vertexShader = /* glsl */`
  varying vec2 st;
  void main() {
    st=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

const glsl = /* glsl */`
  varying vec2 st;
  uniform sampler2D hdr, zMap;
  uniform vec2 px, frustum, clipZ;
  uniform vec3 disc;
  uniform vec3 sunTint;
  float zAt(vec2 uv) {
    float z=texture(zMap,uv).r;
    return clipZ.x/(1.-z*clipZ.y);
  }
  float noise(vec2 p) { return fract(52.982*.99976*fract(dot(p,vec2(.06711056,.00583715)))); }
  vec3 point(vec2 p) {
    return vec3((p*2.-1.)*frustum,-1.)*zAt(p);
  }
`

const contactPass = /* glsl */`
  ${glsl}
  vec3 axis(vec2 delta,vec3 p) {
    vec3 a=p-point(st-delta);
    vec3 b=point(st+delta)-p;
    return abs(a.z)<abs(b.z)?a:b;
  }
  void main() {
    vec3 p=point(st);
    float d=-p.z;
    float occ=0.;
    if (d<85.) {
      vec3 dx=axis(vec2(px.x,0.)*1.35,p);
      vec3 dy=axis(vec2(0.,px.y)*1.35,p);
      vec3 N=normalize(cross(dx,dy));
      float seed=noise(gl_FragCoord.xy);
      float a=seed*6.2831853;
      vec2 dir=vec2(cos(a),sin(a));
      float scale=clamp(.17+.017*d,.24,1.3);
      for (int i=0;i<AO_SAMPLES;i++) {
        float t=(float(i)+.33+seed*.5)/float(AO_SAMPLES);
        vec2 shift=dir*(scale*t*t)/(2.*frustum*d);
        shift=sign(shift)*max(abs(shift),px*1.32);
        vec3 delta=point(st+shift)-p;
        float len=max(.00001,length(delta));
        float projection=max(0.,dot(N,delta)/len-.099-.00048*d/len);
        occ+=projection*max(0.,1.-(len*len)/(scale*scale));
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
    }
    float visibility=clamp(1.-occ*(2.93/float(AO_SAMPLES)),.25,1.);
    gl_FragColor=vec4(visibility,d,0.,1.);
  }`

const lightPass = /* glsl */`
  ${glsl}
  void main(){
    vec3 bloom=vec3(0.);
    float unoccluded=0.;
    for(int j=0;j<4;j++) {
      vec2 uv=st+px*(vec2(j%2,j/2)-.5)*2.1;
      vec3 c=texture(hdr,uv).rgb;
      float lum=max(max(c.r,c.g),c.b);
      bloom+=c*clamp((lum-.68)/(lum+.001),0.,1.);
      unoccluded+=float(texture(zMap,uv).r>.999997);
    }
    gl_FragColor=vec4(min(bloom*.25,vec3(4.5)),unoccluded*.25);
  }`

const finishPass= /* glsl */`
  ${glsl}
  uniform sampler2D lightMap,aoMap;
  uniform float exposure, rush, focusDist, aperture, warmth;
  vec3 softLight(vec2 uv) {
    vec2 spread=px*10.;
    vec3 c=texture(lightMap,uv).rgb*.26;
    vec2 dir=vec2(1.,0.);
    for(int i=0;i<8;i++){
      c+=texture(lightMap,uv+dir*spread).rgb*.068;
      c+=texture(lightMap,uv+dir*spread*2.7).rgb*.0245;
      dir=mat2(.7071068,.7071068,-.7071068,.7071068)*dir;
    }
    return c;
  }
  float ao(float depth){
    #if QUALITY > 0
      if(depth<86.) {
        float value=0.,weight=0.;
        for(int i=0;i<8;i++) {
          float a=float(i)*.785398;
          vec2 offset=vec2(cos(a),sin(a))*px*2.16;
          vec2 tap=texture(aoMap,st+offset).rg;
          float w=1./(1.+700.*abs(depth-tap.g)/depth);
          weight+=w;
          value+=w*tap.r;
        }
        vec2 center=texture(aoMap,st).rg;
        float w=1./(1.+290.*abs(depth-center.g)/depth);
        return (value+w*center.r+.008)/(weight+w+.008);
      }
    #endif
    return 1.;
  }
  // Rational film curve with a soft toe and cross-channel highlight desaturation.
  vec3 film(vec3 v) {
    vec3 a=v*(v+.0245786)-.000090537;
    vec3 b=v*(.983729*v+.432951)+.238081;
    vec3 c=clamp(a/b,0.,1.);
    float l=dot(c,vec3(.2126,.7152,.0722));
    return mix(vec3(l),c,1.065-.28*smoothstep(.72,1.,l));
  }
  void main() {
    vec2 center=st-.5;
    float r=dot(center,center);
    float depth=zAt(st);
    vec3 c=texture(hdr,st).rgb;
    float seed=noise(gl_FragCoord.xy);
    #if QUALITY > 0
      if (aperture > .001) {
        float coc=min(1.,abs(1.-focusDist/depth))*aperture;
        vec2 dir=vec2(sin(seed*6.28),cos(seed*6.28));
        vec3 blurred=vec3(0.);
        float wt=0.;
        for(int i=0;i<22;i++){
          vec2 uv=st+dir*px*sqrt((float(i)+.5)/22.)*coc;
          float z=zAt(uv);
          float w=depth>focusDist && z<depth*.65 ? .02 : 1.;
          blurred+=w*texture(hdr,uv).rgb;
          wt+=w;
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        c=mix(c,blurred/wt,smoothstep(.3,1.7,coc));
      }
      if (rush>.001) {
        vec2 motion=center*rush*clamp(.43*r+.012,0.,.093)*smoothstep(.15,.43,length(center));
        vec3 accum=vec3(0.);
        for(int i=0;i<6;i++) accum+=texture(hdr,st-motion*(float(i)+seed)/6.).rgb;
        c=mix(c,accum/6.,.74);
      }
    #endif
    c*=ao(depth);
    c+=softLight(st)*.146;
    vec2 ray=disc.xy-st;
    vec2 delta=ray*vec2(px.y/px.x,1.);
    float rr=dot(delta,delta);
    if (disc.z>0. && rr<.88) {
      float light=0.;
      float weight=0.;
      for(int i=0;i<SHAFT_SAMPLES;i++) {
        float x=(float(i)+seed)/float(SHAFT_SAMPLES);
        vec2 uv=st+ray*x;
        float w=.08+x*x;
        light+=texture(lightMap,uv).a*w;
        weight+=w;
      }
      float direct=texture(lightMap,disc.xy).a;
      float glare=light/weight*.079/(1.+rr*17.);
      glare+=direct*(.031/(.105+rr*25.)+.032*exp(-rr*2.));
      vec2 ghost=(disc.xy-.5)*.54+center;
      ghost.x*=px.y/px.x;
      float iris=length(ghost);
      vec3 leak=vec3(.185,.326,.298)*.074*(1.-smoothstep(.058,.096,iris));
      leak+=vec3(.58,.29,.118)*.015*exp(-abs(iris-.15)*95.);
      c+=(sunTint*glare+leak*direct)*disc.z*(1.-smoothstep(.48,.88,rr));
    }
    c*=1.-.56*pow(max(r*1.87,0.),1.54);
    c*=vec3(1.+warmth*.19,1.+warmth*.011,1.-warmth*.19);
    vec3 mapped=film(c*exposure);
    mapped+=vec3(.002,.006,.012)*pow(1.-max(mapped.g,0.),3.);
    gl_FragColor=vec4(clamp(mapped,0.,1.),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(seed-.5)*.009;
  }`

export function cameraFx(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sky:Atmosphere,quality:number) {
  const support=renderer.extensions.has('EXT_color_buffer_float')
  const hdr=support ? T.HalfFloatType : T.UnsignedByteType
  if(!support) quality=0
  const sceneMap = new T.WebGLRenderTarget(1,1,{
    type:hdr, depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples:quality>=2 ? 4 : 0,
  })
  const contactMap=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr})
  const lightMap=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr})
  const uniforms={
    hdr:{value:sceneMap.texture},aoMap:{value:contactMap.texture},lightMap:{value:lightMap.texture},
    zMap:{value:sceneMap.depthTexture},px:{value:new T.Vector2()},disc:{value:vec()},
    clipZ:{value:new T.Vector2()},frustum:{value:new T.Vector2()},sunTint:{value:sky.sun.color},
    exposure:{value:1.32},rush:{value:0},focusDist:{value:4},aperture:{value:0},warmth:{value:0},
  }
  const pass=(fragmentShader:string)=>new FullScreenQuad(new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false,
    defines:{QUALITY:quality,AO_SAMPLES:[4,8,12,16][quality],SHAFT_SAMPLES:[8,14,24,32][quality]},
  }))
  const contact=pass(contactPass),light=pass(lightPass),finish=pass(finishPass)
  const size=new T.Vector2()
  function resize() {
    renderer.getDrawingBufferSize(size)
    const w=size.x,h=size.y
    sceneMap.setSize(w,h)
    contactMap.setSize(Math.ceil(w/2),Math.ceil(h/2))
    lightMap.setSize(Math.ceil(w/4),Math.ceil(h/4))
    uniforms.px.value.set(1/w,1/h)
  }
  const p=vec(),d=vec()
  function frame(scene:T.Scene) {
    renderer.info.reset()
    renderer.setRenderTarget(sceneMap)
    renderer.render(scene,camera)
    const tan = Math.tan(camera.fov*Math.PI/360)
    uniforms.clipZ.value.set(camera.near,1-camera.near/camera.far)
    uniforms.frustum.value.set(tan*camera.aspect,tan)
    p.copy(sky.sun.position).multiplyScalar(1200).add(camera.position).project(camera)
    camera.getWorldDirection(d)
    const visible = d.dot(sky.sun.position)>0 ? clamp((1.21-Math.max(Math.abs(p.x),Math.abs(p.y)))*4.76) : 0
    uniforms.disc.value.set(.5+.5*p.x,.5+.5*p.y,visible*(1-sky.uniforms.blueHour.value))
    if(quality>0) {
      renderer.setRenderTarget(contactMap)
      contact.render(renderer)
    }
    renderer.setRenderTarget(lightMap)
    light.render(renderer)
    renderer.setRenderTarget(null)
    finish.render(renderer)
  }
  function dispose() {
    for (const target of [sceneMap,contactMap,lightMap])target.dispose()
    for(const quad of [contact,light,finish]){
      if(quad.material instanceof T.Material)quad.material.dispose()
      quad.dispose()
    }
  }
  return {resize,frame,uniforms,dispose}
}
