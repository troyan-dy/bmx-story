import { print } from '../gfx/assets.ts'
import { pbr } from '../gfx/shape.ts'
import { night } from '../gfx/night.ts'
import type { XYZ } from '../gfx/shape.ts'
import type { Build, UV } from './build.ts'

const plates:[string,string,string,string][]=[
  ['BOSSA','HOTEL','#143a3f','#ffd893'],['AZUL','apartamentos','#104f78','#ffffff'],
  ['MARÉ ALTA','BAR','#d87937','#fff3c9'],['CAFEZAL','cafeteria','#60231d','#fff3c8'],
  ['PÉROLA','HOTEL','#e3d8b8','#262c35'],['GAIVOTA','pousada','#345b54','#f4e7c4'],
  ['CARIOCA','MERCADO','#eac046','#164932'],['LAGOA','DESIGN','#2e353f','#eeeeeb'],
  ['SURFE','RIO','#c74932','#ffdd88'],['PÃO DO RIO','padaria','#f6d893','#793820'],
  ['COCO GELADO','NATURAL','#155734','#f7f482'],['AURORA','HOTEL','#342e33','#ecbe7a'],
  ['CAJU','sucos','#ed8637','#fffae1'],['TROPICÁLIA','MODA','#3c5a68','#d9f9b9'],
  ['BRASIL','esportes','#f4d43a','#063e51'],['SOL DO RIO','pousada','#074954','#fff8e9'],
  ['Av. Atlântica','','#10507c','#ffffff'],['Rua Santa Clara','','#175383','#ffffff'],
  ['Rua Bolívar','','#0b4878','#ffffff'],['Av. N. S. Copacabana','','#135080','#ffffff'],
  ['Leme  ↑','','#096842','#f6f7ee'],['← Santa Teresa','','#08704d','#f6f7ee'],
  ['Arpoador  ↑','','#046549','#f6f7ee'],['Copacabana  →','','#086d47','#f6f7ee'],
  ['CICLOVIA','RIO','#b93426','#fffde8'],['PRAIA','LIVRE','#edb636','#163245'],
  ['ORLA','R I O','#fdd12f','#102e35'],['ÁGUA DE COCO','','#f0ca28','#125235'],
  ['AÇAÍ','da praia','#462443','#ffdb62'],['MIRANTE','RIO','#8a4925','#ffffff'],
  ['PARQUE','BIKE','#117676','#eaf5dd'],['MATE','gelado','#cf4430','#ffdd95'],
  ...Array.from({length:6},(_,i):[string,string,string,string]=>['POSTO 0'+(i+1),'RIO','#ffca23','#1b313c']),
  ['SALVA-VIDAS','','#bc2d21','#fff6cf'],['BOMBEIROS','','#ecb328','#a32119'],
  ['BICICLETAS','','#155e68','#efedda'],['LAPA  ↑','','#148053','#ffffff'],
  ['HOTEL ATLÂNTICO','','#163647','#fcdf98'],['RIO DE JANEIRO','','#0a5980','#ffffff'],
  ['COPACABANA','','#193744','#fff8db'],['VISTA DO MAR','','#993b30','#fff3ce'],
  ['CERVEJARIA','','#921b18','#e1b343'],['BOM DIA!','','#f0c432','#424734'],
]

export function signs() {
  const map=print(2048,2048,c=>{
    plates.forEach(([text,sub,bg,fg],i)=>{
      c.save()
      c.translate(i%4*512,Math.floor(i/4)*144)
      c.scale(1,.9)
      c.fillStyle=bg
      c.fillRect(0,0,512,160)
      c.fillStyle=fg
      c.strokeStyle=fg
      if(i>=16 && i<24 || i>=32 && i<38) {
        c.lineWidth=4
        c.strokeRect(12,12,488,136)
      }
      c.textBaseline='middle'
      c.textAlign='center'
      const serif = [0,4,5,11,15,42,45].includes(i)
      c.font=serif ? 'bold 67px Georgia, serif' : '900 '+(sub?68:74)+'px Arial, sans-serif'
      c.fillText(text,256,sub ? 65 : 84,462)
      if(sub) {
        c.font=serif?'bold 26px Arial':'italic bold 32px Georgia'
        c.fillText(sub,256,118,439)
      }
      c.restore()
    })
    for(let i=0;i<8;i++){
      const left=i*256
      c.save()
      c.translate(left+128,2048-128)
      c.fillStyle='#fffcf1'
      c.fillRect(-128,-128,256,256)
      c.beginPath()
      c.arc(0,0,114,0,Math.PI*2)
      c.lineWidth=19
      c.strokeStyle='#c51412'
      c.stroke()
      c.textAlign='center'
      c.fillStyle='#151a1d'
      c.font='900 117px Arial'
      c.fillText(['50','40','30','20','E','60','E','P'][i],0,26,169)
      c.font='bold 30px Arial'
      if(i!==4 && i<6)c.fillText('km/h',0,72)
      if(i===4) {
        c.beginPath()
        c.moveTo(-86,79);c.lineTo(86,-79)
        c.stroke()
      }
      c.restore()
    }
  })
  const mat=pbr(0xffffff,.53,0,{map,vertexColors:true,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.052})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.blueHour=night
    shader.fragmentShader='uniform float blueHour;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=1.+12.*blueHour;
    `)
  }
  const uv = (id:number):UV=> {
    const x=(id%4)*512, y=Math.floor(id/4)*144
    return [(x+4)/2048,1-(y+140)/2048,(x+508)/2048,1-(y+4)/2048]
  }
  return {mat,uv}
}
export type Signs=ReturnType<typeof signs>
export type Local=(x:number,y:number,z:number)=>XYZ
export function card(layer:Build,point:Local,x:number,y:number,z:number,w:number,h:number,uv:UV=[0,0,1,1],color=0xffffff,shade=1) {
  const l=x-w*.5,r=x+w*.5,b=y-h*.5,t=y+h*.5
  layer.face(point(l,b,z),point(r,b,z),point(r,t,z),point(l,t,z),color,uv,shade)
}
