import { get, mountUI } from './ui/layout.ts'
import { readProfile } from './core/profile.ts'
import { createWorld } from './game/render.ts'
import { start } from './game/app.ts'

function fatal(message:string) {
  const panel=get('loading')
  panel.hidden=false
  panel.style.opacity='1'
  get('overlay').hidden=true
  get('loading-text').textContent=message
  get('percent').hidden=true
  get('progress').hidden=true
  get('restart').hidden=false
}

async function boot() {
  const canvas=get<HTMLCanvasElement>('scene')
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    fatal('Графический контекст потерян. Перезагрузи игру.')
  })
  const prefs=readProfile()
  mountUI()
  const progress=(value:number)=>{
    get<HTMLProgressElement>('progress').value=value
    get('percent').textContent=Math.round(100*value)+'%'
    get('loading-text').textContent=value<.47?'Загружаем Рио':value<.76?'Строим улицы':'Готовим велосипед'
  }
  const world=await createWorld(canvas,prefs,progress)
  progress(.94)
  start(canvas,world,prefs)
  progress(1)
  get('overlay').hidden=false
  requestAnimationFrame(()=>{
    get('loading').style.opacity='0'
    get('loading').style.pointerEvents='none'
    window.setTimeout(()=>get('loading').hidden=true,350)
  })
}
boot().catch(error=>{
  console.error(error)
  fatal(String(error).includes('WebGL')?'Для игры нужен WebGL 2. Проверь аппаратное ускорение браузера.':'Не удалось загрузить игру. Проверь соединение и попробуй снова.')
})
