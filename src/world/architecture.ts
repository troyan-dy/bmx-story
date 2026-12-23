import * as T from 'three'
import { AVENUES, BLOCK, coast, elevation, isPark, slope } from '../core/map.ts'
import { pick, random } from '../core/math.ts'
import type { Obstacles } from '../core/obstacles.ts'
import { pbr } from '../gfx/shape.ts'
import { night } from '../gfx/night.ts'
import type { Textures } from '../gfx/assets.ts'
import { Build, paintBoxAt, Visibility } from './build.ts'
import type { UV } from './build.ts'
import { card } from './signs.ts'
import type { Signs } from './signs.ts'

const pastels=[0xfff0d6,0xffdb9c,0xacc6b6,0xf5ab94,0x9acaec,0xffefd8,0xfcddc5,0xebc2be]
const shutters=[0x4a645e,0x566774,0xb6b8b2,0xa0a8a0,0x374852,0xfffcf4]
const roofTiles=[0xb9754e,0xbb6a4b,0x944937,0xaf7251,0x7d4631]
const concrete=[0xebe4da,0xe7d5c7,0xccc8c2,0xf4eee1,0xbacccd,0xfee8c9]

function facade(map:T.Texture, glass=false,shop=false) {
  const mat=pbr(0xffffff,.75,0,{map,vertexColors:true,
    emissiveMap:shop?map:null,emissive:0xffffff,emissiveIntensity:shop?.28:0})
  if(glass) {
    mat.customProgramCacheKey=()=> 'residentialGlass'+map.name
    mat.onBeforeCompile=shader=>{
      shader.uniforms.blueHour=night
      shader.fragmentShader='uniform float blueHour;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        float pane = smoothstep(.93,1.3,diffuseColor.b/max(diffuseColor.r,.02));
        float roughnessFactor = mix(.74,.16,pane);
      `).replace('#include <metalnessmap_fragment>','float metalnessFactor = pane*.45;')
      .replace('#include <emissivemap_fragment>',`
        if(blueHour>.5){
          vec2 rect=vMapUv*vec2(${map.name==='ipanema' ? '8.0,8.0':'5.0,5.0'});
          vec2 city=floor(vColor.rg*16.+rect);
          float occupancy=fract(sin(dot(city,vec2(324.23,1.34)))*23187.459);
          float bulb=step(.51,occupancy)*(.9+.74*occupancy);
          vec2 uvCell=abs(fract(rect)-.5);
          float shade=(1.-smoothstep(.34,.399,uvCell.y))*(1.-smoothstep(.405,.486,uvCell.x));
          float transmitting=1.-smoothstep(.26,.55,diffuseColor.r);
          vec3 lamp=mix(vec3(1.,.419,.173),vec3(.69,.77,1.),step(.926,occupancy));
          totalEmissiveRadiance+=lamp*shade*bulb*(.039+diffuseColor.g*1.94)*transmitting;
        }
      `)
    }
  } else if(shop){
    mat.customProgramCacheKey=()=> 'shopWindow'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.blueHour=night
      shader.fragmentShader='uniform float blueHour;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=1.+3.9*blueHour;
      `)
    }
  }
  return mat
}

export function architecture(scene:T.Scene,maps:Textures,detail:Visibility,obstacles:Obstacles,sign:Signs) {
  const rng=random(0xedc109)
  const decor=random(0xa3ef1)
  const faces = [facade(maps.ipanema,true),facade(maps.terraces,true),facade(maps.casario)]
  const matte = pbr(0xffffff,.68,0,{vertexColors:true})
  const shell = pbr(0xffffff,.91,0,{map:maps.wall,vertexColors:true})
  const plaster = pbr(0xffffff,.86,0,{map:maps.plaster,vertexColors:true})
  const glass = pbr(0xffffff,.19,.56,{vertexColors:true})
  const food=facade(maps.lojas,false,true), entrance=facade(maps.windows,false,true)
  const art=[maps.mural,maps.samba,maps.onca].map(map=>facade(map))
  const roof=pbr(0xffffff,.8,0,{map:maps.dust,vertexColors:true})
  const skyline=new Build(), high=new Build()
  for(let block=-7;block<7;block++) {
    const zStart=block*BLOCK
    for(let street=0;street<4;street++) {
      const facadeLayers = [new Build(),new Build(),new Build()]
      const bulk=new Build(), cases=new Build(), close=new Build(), detailLayer=new Build()
      const darkGlass=new Build(), signs=new Build(), paintings=art.map(()=>new Build()), lobby=new Build(), stores=new Build()
      const siding=new Build(), tiles=new Build()
      const left = AVENUES[street+1]+9.65
      const right = street===0 ? -33.35 : AVENUES[street]-9.5
      const highland = street>1
      if(isPark((left+right)*.5,zStart+BLOCK*.5))continue
      for(const s of [-1,1]) {
        const beachfront = street===0 && s===1
        const n = Math.floor(rng(highland?6:4,highland?9:6))
        const bay=(BLOCK-22.8)/n
        for(let i=0;i<n;i++) {
          const z = zStart+11.4+bay*(i+.5)
          const u = (s===1 ? right:left)-s*rng(.18,highland?3.7:1.75)
          const w=bay-rng(.09,highland?2.16:.91)
          const depth = Math.min((right-left)*.47,rng(13.9,25.9))
          const x=coast(z)+u
          const y=elevation(u,z)
          const yaw=Math.atan(slope(z))+s*Math.PI/2
          const colonial = highland ? rng()<.73 : !beachfront && rng()<.13
          const style=colonial ? 2 : rng()<.53 ? 0 : 1
          const levels=colonial ? Math.floor(rng(1,3.8)) : Math.floor(
            beachfront ? rng(7,16) : highland ? rng(2,5) : rng(3,10.6))
          const tall = colonial ? 3.5 : rng(2.88,3.26)
          const podium = colonial ? 3.79 : rng(3.82,5)
          const h=podium+tall*levels
          const wall=pick(rng,colonial?pastels:concrete)
          const trim=pick(rng,shutters)
          const ledge=pick(rng,concrete)
          const accent=pick(rng,pastels)
          const {point:p,box:b}=paintBoxAt(cases,x,y,z,yaw)
          const {box:small}=paintBoxAt(close,x,y,z,yaw)
          const {box:fine}=paintBoxAt(detailLayer,x,y,z,yaw)
          const center=p(0,0,-depth*.5)
          obstacles.box(center[0],center[2],w+.16,depth+.19,yaw,h,true)
          const uv:UV=[0,0,Math.ceil(depth/12),Math.ceil(h/9)]
          bulk.box(p(0,h/2-4,-depth/2-.021),[w,h+8,depth],wall,yaw,.56,uv)
          // Slabs, corner columns and service elevations give the photograph depth.
          b(0,podium-.035,.13,w+.28,.23,.78,ledge,.54)
          b(0,h+.16,-depth/2,w+.42,.36,depth+.5,ledge,.72)
          for(const k of [-1,1]) {
            b(k*(w/2-.2),h*.5,.087,.434,h+.22,.36,wall,.7)
            const a=p(k*(w/2+.033),podium,-depth*.947)
            const d=p(k*(w/2+.033),h-.15,-depth*.947)
            const e=p(k*(w/2+.033),podium,-depth*.22)
            const f=p(k*(w/2+.033),h-.15,-depth*.22)
            const ratio=levels/[8,5,2][style]
            if(k>0) facadeLayers[style].face(e,a,d,f,0xb5b7b7,[0,0,1,ratio],.68)
            else facadeLayers[style].face(a,e,f,d,0xb5b7b7,[0,0,1,ratio],.68)
            const plinth=p(k*(w/2-.185),1.07,.16)
            close.box(plinth,[.38,4.94,.39],trim,yaw,.44)
          }
          const sideR = levels/[8,5,2][style]
          const uvOffset=style===0 ? 0 : Math.floor(rng(0,3))*.2
          card(facadeLayers[style],p,0,podium+tall*levels*.5,.018,w-.35,tall*levels,[0,uvOffset,1,sideR+uvOffset],
            colonial ? accent : pick(rng,concrete),.8)
          // The rear is visible from the side streets and alleys.
          facadeLayers[style].face(p(w/2,podium,-depth-.067),p(-w/2,podium,-depth-.067),
            p(-w/2,h,-depth-.067),p(w/2,h,-depth-.067),0xadb0b3,[0,0,1,sideR],.67)
          if (colonial) {
            const color=pick(rng,roofTiles)
            const apex=h+rng(1.64,2.63)
            const ext=w*.5+.36
            tiles.face(p(-ext,h+.30,.48),p(ext,h+.30,.48),p(ext,apex,-depth/2),p(-ext,apex,-depth/2),color,[0,0,4,2])
            tiles.face(p(ext,h+.30,-depth-.42),p(-ext,h+.30,-depth-.42),p(-ext,apex,-depth/2),p(ext,apex,-depth/2),color,[0,0,4,2])
            b(0,apex,-depth/2,w+.79,.22,.35,0x99412b)
            for(const k of [-1,1]) {
              b(k*w*.494,h/2+.6,.18,.32,h-.22,.35,0xf5eee1,.56)
              const x=k*ext
              cases.face(p(x,h+.3,.48),p(x,h+.3,-depth-.42),p(x+.01,apex,-depth/2),p(x,apex,-depth/2),wall)
            }
            for(let j=0;j<levels;j++) {
              const y=podium+tall*j+.16
              small(0,y,.27,w,.16,.5,ledge)
              fine(0,y+1.092,.41,w-.5,.047,.046,0x43403d)
              for(let k=0;k<32;k++) fine((k/32-.5)*(w-.57),y+.52,.418,.023,1.13,.027,0x393e3d)
            }
          } else {
            const balcony= rng()<.6
            const r=rng(.78,1.57)
            if (balcony) {
              for(let j=0;j<levels;j++) {
                const bY=podium+j*tall
                const span=w*.5-.25
                const projected=rng()<.72 ? 1 : .79
                const extent = span*projected
                b(0,bY+.085,r*.5,extent*2,.174,r,ledge,.53)
                small(0,bY+1.099,r-.018,extent*2,.062,.1,trim)
                const tint=pick(rng,[0x506875,0x476669,0x99a6a6,0x888983,0x516a70])
                card(darkGlass,p,0,bY+.605,r-.03,extent*2,.903,[0,0,1,1],tint,.62)
                for(let k=0;k<=7;k++) fine((k/7-.5)*extent*2,bY+.62,r,.05,1,.065,trim)
              }
            } else {
              for(let j=1;j<levels;j++)
                b(0,podium+j*tall,.117,w,.155,.31,ledge,.62)
              const num=style===0?3:2
              for(let k=-num;k<=num;k++) b(k*w/(2*num+1),podium+tall*levels*.5,.193,.165,tall*levels,.33,ledge)
            }
            // Rooftop service core, antenna, cylindrical tank and A/C hardware.
            b(rng(-1.7,1.7),h+1.4,-depth*.58,w*rng(.3,.57),2.6,depth*.34,wall,.63)
            if(rng()<.6)cases.rings(p(w*.26,h+1.18,-depth*.32),1.02,1.9,0x527387)
            const mast=rng(2,6)
            cases.rod(p(w*.25,h,-depth*.57),p(w*.25,h+mast,-depth*.57),.048,0x484744)
            small(w*.25,h+mast-.6,-depth*.57,1.56,.056,.05,0x343a3c)
            for(let j=1;j<Math.min(levels,6);j++) {
              const k=rng()<.5?-1:1
              small(k*(w*.5-.92),podium+tall*j-.43,.31,.89,.54,.52,0xc0c0b7)
              fine(k*(w*.5-.92),podium+tall*j-.41,.58,.505,.347,.055,0x545754)
            }
          }
          const ribs=Math.max(2,Math.round(w/(colonial?4.65:5.31)))
          for(let j=0;j<ribs;j++) {
            const dx=(j+.5)*w/ribs-w*.5
            const width=w/ribs
            const kind=beachfront && j===1?0:Math.floor(rng(0,5))
            const hDoor=podium-.52
            if (kind<3){
              card(lobby,p,dx,hDoor/2,.055,width-.155,hDoor,[(kind+.01)/3,0,(kind+.99)/3,1],0xf3eddd,.75)
            } else {
              const a=kind===3?0:.5
              card(stores,p,dx,hDoor/2,.055,width-.165,hDoor,[a+.008,0,a+.492,1],0xefe9e2,.75)
            }
            small(dx-width*.5+.11,podium*.5,.115,.22,podium,.397,ledge,.61)
            const shade = pick(rng,[0x346156,0x8e3231,0x353942,0xc8bc9d,0xc87535,0x236178])
            if(rng()<.65 && kind!==1) {
              const dep = rng(.76,1.38)
              small(dx,hDoor-.35,dep*.5,width-.16,.155,dep,shade)
              small(dx,hDoor-.47,dep,width-.16,.29,.08,shade)
              for(const k of [-1,1]) detailLayer.rod(p(dx+k*(width*.5-.27),hDoor+.22,0),p(dx+k*(width*.5-.27),hDoor-.33,dep),.018,0x373c3c)
            }
            if(kind!==1) {
              const id=kind===0?pick(rng,[0,1,4,5,7,11,15]):kind===3?pick(rng,[3,9,46]):kind===4?pick(rng,[2,6,10,12,28,31]):pick(rng,[8,13,14])
              small(dx,hDoor+.086,.314,width-.23,.728,.624,0x282e2e)
              card(signs,p,dx,hDoor+.083,.635,width-.27,.697,sign.uv(id))
            }
          }
          if(beachfront && rng()<.42) {
            const label=pick(rng,[0,4,11,42,44,45])
            b(0,h+1.064,-.4,w*.61,1.68,.37,trim)
            card(signs,p,0,h+1.063,-.202,w*.6,1.61,sign.uv(label))
          }
          if((i===0 || i===n-1) && highland && rng()<.28){
            const mural=paintings[(block+12+street+(i===0?0:2)+(s===1?1:0))%3]
            const k=i===0?s:-s
            const l=k*(w*.5+.061)
            const a=p(l,-.83,-.2), b=p(l,-.83,-depth+.21)
            const c=p(l,4.72,-depth+.21), d=p(l,4.72,-.2)
            if(k>0) mural.face(a,b,c,d,0xeeeeee)
            else mural.face(b,a,d,c,0xeeeeee)
          } else if(i===0 || i===n-1) {
            // Secondary entrances face the cross streets. Step each doorway up
            // the grade individually instead of burying it in the hillside.
            const signSide=i===0?s:-s
            const xSide=signSide*(w*.5+.053)
            const count=Math.floor(depth/4.2)
            const unit=(depth-.72)/count
            for(let j=0;j<count;j++){
              const center=p(xSide,0,-.36-(j+.5)*unit)
              const cy=elevation(center[0]-coast(center[2]),center[2])
              const angle=yaw+signSide*Math.PI*.5
              const side=paintBoxAt(close,center[0],cy,center[2],angle)
              const freeHeight=podium+y-cy
              const eaves=Math.min(3.42,freeHeight-.51)
              if(eaves<1.787)continue
              const door=decor()<.41?1:decor()<.58?2:0
              const opening=unit-.274
              card(lobby,side.point,0,(eaves-.356)/2,.049,opening,eaves+.356,
                [(door+.006)/3,0,(door+.994)/3,1],pick(decor,[0xe7d9c0,0xadb5bc,0xf6f1e4]),.75)
              side.box(-unit*.5,eaves*.45,.09,.19,eaves+1.49,.18,ledge,.51)
              side.box(0,eaves+.077,.157,unit,.128,.462,wall)
              if(door!==1 && eaves>2.612){
                const color=pick(decor,[0x316455,0x994735,0xf0cd88,0x29414a])
                side.box(0,eaves-.19,.52,unit-.07,.181,1.077,color)
                side.box(0,eaves-.306,1.027,unit-.07,.151,.091,color)
                card(signs,side.point,0,eaves-.237,1.076,unit*.68,.39,sign.uv(pick(decor,[3,6,8,12,14,15])))
              }
            }
          }
          if(highland) {
            siding.face(p(-w*.5,-4,-depth-.08),p(w*.5,-4,-depth-.08),p(w*.5,3.4,-depth-.08),p(-w*.5,3.4,-depth-.08),accent,[0,0,3,1])
          }
          const rear=p(0,0,-depth-.12)
          const rearY=elevation(rear[0]-coast(rear[2]),rear[2])
          const service=paintBoxAt(close,rear[0],rearY,rear[2],yaw+Math.PI)
          for(const k of [-1,1]){
            const height=Math.min(3.186,podium+y-rearY-.27)
            if(height<1.98)continue
            service.box(k*w*.214,height+.038,.124,w*.37,.151,.41,trim)
            card(lobby,service.point,k*w*.214,height/2-.224,.061,w*.35,height+.445,[.339,.001,.658,1],0xb0a79a,.65)
          }
        }
      }
      const visibility=(builder:Build,material:T.Material,range:number,casts=false)=>
        detail.register(builder.mesh(scene,material,casts),range)
      visibility(bulk,shell,540,true)
      visibility(cases,matte,335,true)
      visibility(close,matte,149,true)
      visibility(detailLayer,matte,74)
      visibility(darkGlass,glass,268)
      visibility(tiles,roof,360)
      visibility(signs,sign.mat,232)
      paintings.forEach((g,i)=>visibility(g,art[i],168))
      visibility(siding,plaster,118)
      visibility(lobby,entrance,170)
      visibility(stores,food,170)
      for(let i=0;i<3;i++)visibility(facadeLayers[i],faces[i],396)
    }
  }
  for(let row=0;row<4;row++) {
    for(let j=0;j<104;j++) {
      const z=24*j-1248
      const x=coast(z)-923-row*56-rng(0,36)
      const w=rng(15,35), d=rng(15,28)
      const h=rng(26,86)+row*12
      const shade=pick(rng,concrete)
      skyline.box([x,h/2+121,z],[w,h,d],shade,rng(-.09,.09),.63,[0,0,1,h/22])
      high.box([x,h+122,z],[w*.5,4,d*.6],shade)
    }
  }
  skyline.mesh(scene,faces[0],false)
  high.mesh(scene,matte,false)
}
