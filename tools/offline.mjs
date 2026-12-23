import { build } from 'vite'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { extname } from 'node:path'
import { zipSync, strToU8 } from 'fflate'

const folder='release'
mkdirSync(folder,{recursive:true})
const result=await build({
  configFile:false,base:'./', logLevel:'warn',build:{
    target:'es2022',write:false,assetsInlineLimit:1000000,cssCodeSplit:false,chunkSizeWarningLimit:1100,
    modulePreload:false,
  }
})
const out=(Array.isArray(result)?result[0]:result).output
const ref=ext=>out.find(f=>f.fileName.endsWith(ext))
if(out.filter(c=>c.type==='chunk').length!==1)throw Error('Offline build requires one entry script')
const files={}
const types={'.mp3':'audio/mpeg','.bin':'application/octet-stream','.webp':'image/webp','.txt':'text/plain;charset=utf-8'}
const b64=path=>readFileSync('public/'+path).toString('base64')
const pack=path=>files[path]=types[extname(path)]+':'+b64(path)
for(const name of ['models','sound','textures']) {
  for(const file of readdirSync('public/'+name))pack(name+'/'+file)
}
const extra={}
for(const file of readdirSync('public/licenses'))extra['licenses/'+file]=readFileSync('public/licenses/'+file)
const notices=readFileSync('public/CREDITS.txt','utf8')+'\n\n'+Object.values(extra).map(data=>data.toString('utf8')).join('\n\n')
files['CREDITS.txt']=types['.txt']+':'+Buffer.from(notices).toString('base64')
const js=ref('.js').code.replace(/<\/script/gi,'<\\/script')
const css=String(ref('.css').source).replaceAll('../cover.jpg','data:image/jpeg;base64,'+b64('cover.jpg'))
let html=String(ref('.html').source)
  .replace(/<link rel="preload"[^>]+>/g,'')
  .replace(/<script [^>]+src="[^"]*\.js"[^>]*><\/script>/,'')
  .replace(/<link [^>]*href="[^"]*\.css"[^>]*>/,()=>'<style>'+css+'</style>')
  .replaceAll('./icon.svg','data:image/svg+xml;base64,'+b64('icon.svg'))
  .replace('</body>',()=>'<script type="application/json" id="orla-data">'+JSON.stringify(files)+'</script><script type="module">'+js+'</script></body>')
html=html.replaceAll('./orla.svg','data:image/svg+xml;base64,'+b64('orla.svg'))
const missing=html.match(/(?:src|href)="\.{0,2}\/[^"]{0,120}/g)
if(missing)throw new Error('Unbundled references '+JSON.stringify(missing))
writeFileSync(folder+'/ORLA.html',html)
const manual=`ORLA — BMX STORY  |  RIO DE JANEIRO

Распакуйте архив и откройте ORLA.html двойным щелчком в современном
браузере с поддержкой WebGL 2. Сервер, интернет и установка не нужны.

WASD или стрелки — движение, Shift — ускорение, пробел — прыжок.
E — на заднем колесе, Q в воздухе — вращение руля, B — звонок.
C — камера, X — оглянуться, F — фото, M — карта, Esc — пауза.
T — освещение, Y — после дождя, N — радио, V — звук.
R — возврат на маршрут, J — повтор заезда, Tab — управление.
Рекорды и настройки хранятся в текущем браузере, если он разрешает
локальное хранилище для файлов. Версия Pages хранит их отдельно.

https://github.com/troyan-dy/bmx-story
Сведения о музыке и материалах находятся в CREDITS.txt.
`
const zip=zipSync({
  'ORLA.html':strToU8(html),'README.txt':strToU8('\ufeff'+manual),
  'CREDITS.txt':strToU8(notices),...extra,
},{level:7})
writeFileSync(folder+'/ORLA-Offline.zip',zip)
console.log('Portable HTML',html.length,'bytes, archive',zip.length,'bytes')
