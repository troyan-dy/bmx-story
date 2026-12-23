import * as T from 'three'
import { coast, elevation } from '../core/map.ts'
import { vec } from './shape.ts'

export const PAVEMENT=1
export const reflectionUniforms=()=>({
  reflected:{value:null as T.Texture|null},reflectedProjection:{value:new T.Matrix4()},rain:{value:0},
  slopeFade:{value:1}
})
export type WetRoad=ReturnType<typeof reflectionUniforms>

/** Perspective-correct reflection of the current street. Fit the plane to the
 * local grade. Fade to image-based highlights on hills and far from the bike. */
export function wetRoads(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,wet:WetRoad) {
  const virtual=new T.PerspectiveCamera()
  const origin=vec(),N=vec(),look=vec(),size=new T.Vector2()
  const q=new T.Vector4(),cut=new T.Vector4()
  const plane=new T.Plane()
  const target=new T.WebGLRenderTarget(1,1,{
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter,magFilter:T.LinearFilter
  })
  wet.reflected.value=target.texture
  camera.layers.enable(PAVEMENT)
  const grade=(x:number,z:number)=>elevation(x-coast(z),z)
  let frames=0
  return function mirror(scene:T.Scene,quality:number,rain:boolean,x:number,z:number,force=false) {
    const y=grade(x,z),dx=grade(x+.5,z)-grade(x-.5,z),dz=grade(x,z+.5)-grade(x,z-.5)
    wet.rain.value=rain?1:0
    wet.slopeFade.value=Math.max(.08,1.-Math.abs(dx)*3.4-Math.abs(dz)*1.8)
    if (!rain || wet.slopeFade.value<.1) return
    if(!force && quality===0 && frames++%2===1)return
    renderer.getDrawingBufferSize(size)
    const w= Math.min([375,646,938,1380][quality],Math.ceil(size.x*.74))
    const h= Math.ceil(w*size.y/size.x)
    target.setSize(w,h)
    N.set(-dx,1,-dz).normalize()
    origin.set(x,y-.025,z)
    virtual.position.copy(camera.position).sub(origin).reflect(N).add(origin)
    camera.getWorldDirection(look).reflect(N).add(virtual.position)
    virtual.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(N)
    virtual.lookAt(look)
    virtual.far=camera.far
    virtual.near=camera.near
    virtual.updateMatrixWorld()
    virtual.projectionMatrix.copy(camera.projectionMatrix)
    const m=virtual.projectionMatrix.elements
    m[8]*=-1
    m[12]*=-1
    wet.reflectedProjection.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse)
    // Lengyel's oblique near plane keeps terrain behind the mirror out of the texture.
    plane.setFromNormalAndCoplanarPoint(N,origin).applyMatrix4(virtual.matrixWorldInverse)
    cut.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    q.set((Math.sign(cut.x)+m[8])/m[0],(Math.sign(cut.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    cut.multiplyScalar(2/cut.dot(q))
    m[2]=cut.x
    m[6]=cut.y
    m[10]=cut.z+1
    m[14]=cut.w
    virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert()
    const previous=renderer.getRenderTarget()
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(target)
    renderer.render(scene,virtual)
    renderer.setRenderTarget(previous)
    renderer.shadowMap.autoUpdate=auto
  }
}

export const reflectionGLSL=/* glsl */`
  uniform sampler2D reflected;
  uniform mat4 reflectedProjection;
  uniform float rain;
  uniform float slopeFade;
  varying vec3 streetPosition;
`
export const puddles=/* glsl */`
  float wetMask=0.;
  float polished=0.;
  if(rain>.0) {
    float a=texture(patina,at.xy*.052+vec2(.55,.65)).r;
    float b=texture(patina,at.yx*.189+vec2(.2,.8)).g;
    float micro=texture(patina,at*.827).g;
    float height=a+b*.34+micro*.145+.014*sin(at.x*2.52+sin(at.y*.7));
    wetMask=1.-smoothstep(.309,.348,height);
    polished=.168+.829*wetMask;
    diffuseColor.rgb*=mix(vec3(.69,.73,.77),vec3(.39,.45,.52),wetMask);
    surfaceGloss=mix(surfaceGloss*.77,.157,wetMask);
  }
`
export const wetLight=/* glsl */`
  if(rain>.0) {
    vec4 projected=reflectedProjection*vec4(streetPosition,1.);
    vec2 sampleUV=projected.xy/projected.w*.5+.5;
    vec2 blend=smoothstep(vec2(0.),vec2(.08),min(sampleUV,1.-sampleUV));
    vec2 ripple=(texture(patina,at*.67).rg-.21)*.096;
    vec3 surfaceVector=normalize(cameraPosition-streetPosition);
    float facing=clamp(dot(surfaceVector,vec3(0.,1.,0.)),0.,1.);
    vec3 light=textureLod(reflected,sampleUV+ripple*(1.15-polished),mix(3.9,.53,wetMask)).rgb;
    float fresnel=.11+.812*pow(1.-facing,3.8);
    float weight=slopeFade*blend.x*blend.y*smoothstep(0.,1.,projected.w)*(1.-smoothstep(27.,94.,length(cameraPosition-streetPosition)));
    outgoingLight=mix(outgoingLight,min(light,vec3(7.)),weight*polished*fresnel);
  }
`
