import { Build, paintBoxAt } from './build.ts'
import type { XYZ } from '../gfx/shape.ts'
import { TAU } from '../core/math.ts'

const white=0xffffff, black=0x141b20, chrome=0xb9c0bb
const light=0xeaf9ff, brake=0xf0200a
type Slice=[number,number,number,number]
type Facet=(p:(s:number,t:number)=>XYZ, from:number, end:number, tint:number)=>void

function panel(build:Build):Facet {
  return (p,from,end,tint)=>build.face(p(-1,from),p(1,from),p(1,end),p(-1,end),tint,[0,0,1,1],.78)
}

function tires(layer:Build,width:number,front:number,rear:number,r=.338,spokes=8) {
  for(const z of [front,rear])for(const side of [-1,1]){
    const x=side*width
    layer.rod([x-.119,r,z],[x+.119,r,z],r,0x15181c,r,20)
    const b=x+side*.121
    layer.rod([b,r,z],[b+side*.01,r,z],r*.72,0x484d50,r*.72,18)
    layer.rod([b+side*.01,r,z],[b+side*.02,r,z],r*.246,chrome,r*.246,12)
    for(let i=0;i<spokes;i++) {
      const t=TAU*i/spokes
      const start:XYZ=[b+side*.016,r+r*.2*Math.sin(t),z+r*.2*Math.cos(t)]
      layer.rod(start,[b+side*.009,r+r*.675*Math.sin(t+.114),z+r*.675*Math.cos(t+.114)],r*.079,chrome,r*.044,4)
    }
  }
}

function car(kind:number) {
  const taxi=kind===1, crossover=kind===2
  const body=new Build(), trim=new Build(), glass=new Build(), lights=new Build()
  const z0=-1.349,z1=1.376
  const h=crossover?.09:0
  // Beltline loft and the rounded wheel arch cutouts.
  const stations:Slice[]=[
    [-2.27,.604,.41,.843],[-2.23,.783,.32,.936],[-2.13,.862,.253,.97],[-1.95,.889,.23,.973],
    [-1.77,.898,.216,.971],[-1.694,.905,.57,.97],[-1.55,.91,.707,.97],[-1.35,.912,.753,.969],
    [-1.17,.92,.717,.965],[-1.01,.92,.558,.961],[-.936,.925,.195,.96],
    [-.4,.912,.186,.951],[.47,.906,.19,.936],[.961,.899,.205,.917],
    [1.046,.901,.561,.909],[1.2,.898,.711,.904],[1.374,.893,.755,.891],
    [1.556,.892,.709,.862],[1.72,.877,.569,.829],[1.795,.857,.202,.788],
    [1.974,.842,.228,.742],[2.114,.782,.236,.672],[2.182,.68,.262,.63],[2.197,.535,.33,.606],
  ]
  const sections=stations.map(([z,w,b,t])=>{
    t+=h
    return [[-w*.896,b,z],[-w*.982,b+.079,z],[-w,t-.187,z],[-w,t-.077,z],[-w*.966,t-.006,z],[-w*.837,t+.017,z],[0,t+.032,z],
      [w*.837,t+.017,z],[w*.966,t-.006,z],[w,t-.077,z],[w,t-.187,z],[w*.982,b+.079,z],[w*.896,b,z]] as XYZ[]
  })
  for(let i=1;i<sections.length;i++) {
    const a=sections[i-1],b=sections[i]
    for(let j=0;j<a.length-1;j++){
      body.face(a[j],b[j],b[j+1],a[j+1],j===0||j===11 ? 0x9898a5:white)
    }
  }
  for(const k of [0,sections.length-1]){
    const a=sections[k]
    for(let i=0;i<6;i++)body.face(a[i],a[12-i],a[11-i],a[i+1],white)
  }
  trim.box([0,.382,0],[1.61,.338,4.14],black)
  trim.box([0,.626,1.9],[1.48,.24,.337],black)
  for(const s of [-1,1]) {
    const x=.907*s
    trim.box([x,.212,0],[.03,.095,1.91],black)
    if(taxi)trim.box([s*.918,.72,0],[.027,.1,3.54],0x143167)
    for(const z of [-.765,.267]) {
      trim.box([x,.821+h,z],[.031,.038,.173],chrome)
      trim.box([s*.918,.594,z-.135],[.007,.58,.012],0x343b3c)
    }
    const rear=crossover?-2.01:-1.55
    const roof=crossover?-1.749:-.842
    const top=crossover?1.66:1.482
    const p=(z:number,y:number,d:number):XYZ=>[s*d,y,z]
    body.face(p(rear,.931+h,.803),p(roof,top-.041,.678),p(.317,top-.061,.68),p(1.047,.919+h,.826),white)
    glass.face(p(rear+.23,.988+h,.854),p(roof+.06,top-.083,.702),p(-.228,top-.087,.71),p(-.189,.967+h,.86),0x445861)
    glass.face(p(-.139,.968+h,.855),p(-.155,top-.091,.708),p(.277,top-.115,.713),p(.952,.959+h,.859),0x435865)
    trim.rod(p(rear+.09,.967+h,.86),p(.976,.953+h,.864),.016,chrome)
    trim.rod(p(-.164,.978+h,.849),p(-.193,top-.081,.707),.043,black)
    trim.rod(p(roof+.055,top-.069,.709),p(.31,top-.096,.721),.021,black)
    body.rod(p(.89,1.001+h,.833),p(.735,1.057+h,.98),.029,white)
    body.ellipsoid(p(.697,1.067+h,.997),[.115,.069,.075],white,8)
    trim.box(p(-2.163,.856+h,.576),[.48,.14,.12],0x390e0c)
    lights.box(p(-2.228,.852+h,.573),[.438,.101,.034],brake)
    lights.box(p(-2.19,.852+h,.762),[.168,.102,.069],0xfe5116,s*-.315)
    lights.box(p(2.058,.639+h,.564),[.402,.102,.108],light,s*.36)
    lights.box(p(2.11,.345,.57),[.221,.031,.067],light)
    if(crossover)trim.rod(p(-1.59,top+.036,.586),p(.172,top+.036,.601),.027,chrome)
  }
  const top=crossover?1.66:1.482,rear=crossover?-2.01:-1.55,roof=crossover?-1.749:-.842
  const cap=panel(body)
  cap((s,t)=>[s*(.68+.132*t),top-.062-(top-1.012-h)*t,.319+.73*t],0,1,white)
  cap((s,t)=>[s*(.68+.133*t),top-.038-(top-.981-h)*t,roof+(rear-roof)*t],0,1,white)
  panel(glass)((s,t)=>[s*(.635+.131*t),top-.042-(top-1.026-h)*t,.329+.737*t],.039,.962,0x52646b)
  panel(glass)((s,t)=>[s*(.623+.121*t),top-.038-(top-.996-h)*t,roof-.015+(rear-roof)*t],.052,.953,0x42515b)
  body.box([0,top-.06,(.35+roof)/2],[1.38,.111,.39-roof],white)
  if(taxi) {
    trim.box([0,top+.074,-.068],[.41,.138,.18],0x242729)
    lights.box([0,top+.083,-.07],[.361,.096,.187],0xffe6a1)
  }
  trim.box([0,.526,2.184],[.741,.177,.04],black)
  trim.box([0,.318,2.156],[.896,.104,.051],black)
  for(let i=0;i<3;i++)trim.box([0,.483+.049*i,2.207],[.692,.009,.012],chrome)
  trim.box([0,.512,-2.27],[.424,.131,.037],0xf1edc7)
  trim.box([0,.535,-2.292],[.348,.046,.006],0x4b5356)
  trim.box([0,.402,2.205],[.417,.12,.02],0xd4d7d4)
  trim.box([0,.315,-2.223],[1.517,.09,.04],black)
  tires(trim,.817,z1,z0)
  return [body.finish(),trim.finish(),glass.finish(),lights.finish()]
}

function bus() {
  const body=new Build(), trim=new Build(), glass=new Build(), lights=new Build()
  const {box:b}=paintBoxAt(body,0,0,0,0)
  b(0,1.79,0,2.46,2.88,10.4,white,.76)
  trim.box([0,3.342,-.9],[1.87,.245,4.73],0xd2d0c8)
  for(const s of [-1,1]) {
    for(let i=-4;i<=4;i++)glass.box([1.23*s,2.21,i*1.078],[.034,1.2,1.041],0x1d363d)
    glass.box([0,2.154,s*5.2],[2.337,1.594,.064],0x284652)
    trim.box([0,.583,s*5.2],[2.414,.372,.149],0x484c50)
    trim.box([s*1.232,1.419,0],[.046,.25,10.38],0x266da2)
    trim.box([s*1.237,.797,0],[.071,.55,10.31],0xe9a516)
    trim.box([s*1.23,1.59,0],[.073,.052,10.373],0xca4b24)
    trim.box([s*1.229,2.914,0],[.058,.158,10.355],black)
    trim.box([s*1.34,2.382,5.151],[.17,.421,.123],black)
    lights.box([s*.886,.914,5.21],[.498,.159,.124],light)
    lights.box([s*1.05,1.07,-5.24],[.188,.455,.14],brake)
  }
  for(let j=0;j<6;j++) trim.box([0,.798+j*.08,-5.222],[1.698,.04,.031],black)
  for (const z of [-2.57,4.41])glass.box([-1.26,1.594,z],[.061,2.5,1.19],0x15222e)
  tires(trim,1.144,2.79,-3.18,.55,10)
  return [body.finish(),trim.finish(),glass.finish(),lights.finish()]
}

export const vehicleModels = () => [car(0),car(1),car(2),bus()]
