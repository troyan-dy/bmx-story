import { KITS } from '../rider/kit.ts'
import { CAMERAS } from '../game/camera.ts'
import { QUALITIES } from '../game/render.ts'
import { SONGS } from '../game/audio.ts'
import { LOOKOUTS } from '../core/map.ts'
import { COURSES, displayResult, medal, metric, SPOTS } from '../core/routes.ts'
import type { Course, Challenge } from '../core/routes.ts'
import type { Profile } from '../core/profile.ts'
import { bigButton, header, kbd, tool } from './layout.ts'
import { icon } from './icons.ts'
import { asset } from '../resources.ts'

export const TIMES=['Рассвет','День','Закат','Сумерки']
const medals={gold:'Золото',silver:'Серебро',bronze:'Бронза',finish:'Финиш'}
const fmt=(n:number)=>String(n).padStart(2,'0')
function medallion(c:Course,p:Profile) {
  const best=p.best[c.id]
  if(best===undefined)return `<span class="muted">Первый старт</span>`
  return `<span class="result ${medal(c,best)}">${icon('medal')} ${displayResult(c,best)}</span>`
}
function targets(c:Course){
  return `<div class="goals">${c.targets.map((val,i)=>`<div class="${['gold','silver','bronze'][i]}">${icon('medal')}${displayResult(c,val)}</div>`).join('')}</div>`
}
export function races(p:Profile,selected:number) {
  const c=COURSES[selected]
  return header('Заезды','Rio de Janeiro')+
    `<div class="races-grid"><div class="options">
      ${COURSES.map((r,i)=>`<button data-op="race-${i}" class="option" aria-pressed="${selected===i}">
        <em>${fmt(i+1)}</em><div><strong>${r.name}</strong>${medallion(r,p)}</div>${icon('right')}
      </button>`).join('')}
    </div>
    <div class="race-detail">
      <div class="race-preview"><canvas id="route-map" aria-label="Схема маршрута"></canvas></div>
      <b class="event-label">${c.theme} · ${c.freestyle ? '75 секунд' : metric(c.length)+' · '+c.gates.length+' точек'}</b>
      <h3>${c.place}</h3>
      <p class="note">${c.hint}</p>
      ${targets(c)}
      <button class="solid" data-op="begin">${icon('flag')} Начать заезд</button>
    </div></div>`
}
export function mapPanel(p:Profile,selected:number,session:boolean) {
  const spot=SPOTS[selected]
  return header('Карта Рио','Свободная езда')+`
    <div class="map-main">
      <canvas id="city-map" aria-label="Карта районов и видовых точек"></canvas>
      <div class="map-options">
        ${SPOTS.map((s,i)=>`<button class="stop" data-op="spot-${i}" aria-pressed="${selected===i}">
          <em>${i+1}</em>${s.name}
        </button>`).join('')}
      </div>
    </div>
    <div class="map-bottom">
      <div class="collection"><b>${icon('camera')} Видовые точки · ${p.seen.filter(Boolean).length} / ${LOOKOUTS.length}</b>
      <small>${session?'Быстрый переезд завершит текущий заезд.':'Заезжай в жёлтые точки, чтобы открыть все виды.'}</small></div>
      <button data-op="travel" class="solid">${icon('pin')} ${spot.name} ${icon('arrow')}</button>
    </div>`
}

const cycle=(op:string,name:string,value:string)=>`<div class="setting-row"><span>${name}</span><div class="cycle">
  ${tool(op+'-prev','left','Назад · '+name)}<strong>${value}</strong>${tool(op+'-next','right','Далее · '+name)}</div></div>`
const toggle=(op:string,name:string,on:boolean)=>`<button class="setting-row toggle" data-op="${op}" role="switch" aria-checked="${on}">
  <span>${name}</span><i></i></button>`

export function settings(p:Profile,suggested:number,max:number) {
  return header('Настройки','Параметры игры')+`
    <div class="settings-grid">
      <div><h3>Мир и райдер</h3>
        ${max>0?cycle('quality','Графика',p.quality<0?'Авто · '+QUALITIES[suggested]:QUALITIES[p.quality]):'<div class="setting-row">Графика · Экономия</div>'}
        ${cycle('lighting','Свет',TIMES[p.time])}
        ${toggle('wet','После дождя',p.wet)}
        ${cycle('view','Камера',CAMERAS[p.camera])}
        ${cycle('kit','Форма',KITS[p.kit].name)}
        ${toggle('assist','Помощь на велодорожке',p.guide)}
      </div>
      <div><h3>Звук и интерфейс</h3>
        ${toggle('audio','Звук',p.audio)}
        <label class="setting-row">Громкость<input id="volume" type="range" min="0" max="1" step=".01" value="${p.volume}"></label>
        ${toggle('music','Радио',p.music)}
        ${cycle('track','Трек',SONGS[p.track])}
        ${toggle('hud','Показывать интерфейс',p.showHud)}
        ${toggle('ghost','Соперник из лучшего заезда',p.ghost)}
      </div>
    </div>
    <div class="prefs-foot"><a href="${asset('CREDITS.txt')}" target="_blank" rel="noopener">${icon('info')} Авторы и лицензии</a>
      <button data-op="escape" class="solid">${icon('check')} Готово</button></div>`
}
export function pause(c:Challenge,p:Profile) {
  const now=c.course
  return header('Пауза',now?.name??'Свободная езда')+`
    <nav class="menu-list">
      ${bigButton('resume','play','Продолжить','Esc',true)}
      ${now ? bigButton('retry','refresh','Повторить заезд','J') : bigButton('map','map','Карта Рио','M')}
      ${bigButton('races','flag','Заезды')}
      ${bigButton('photo','camera','Фоторежим','F')}
      ${bigButton('settings','gear','Настройки')}
      ${bigButton('help','controls','Управление')}
      ${bigButton('home','home','Главное меню')}
    </nav>
    <div class="personal"><span>${icon('bike')} ${p.km.toFixed(2).replace('.',',')} км</span>
      <span>${icon('camera')} ${p.seen.filter(Boolean).length}/${LOOKOUTS.length}</span>
      <span>${icon('bolt')} ${p.highScore}</span></div>`
}
export function finish(challenge:Challenge) {
  const c=challenge.course!,value=challenge.result!
  const m=medal(c,value)
  return `<div class="kicker">${icon('flag')} ${c.name}</div>
    <h2 class="${m}" id="modal-heading">${medals[m]}</h2>
    <div class="final-time">${displayResult(c,value)}</div>
    <strong class="best">${challenge.personalBest?'Личный рекорд':'Заезд завершён'}</strong>
    ${targets(c)}
    <div class="menu-list">
      ${bigButton('retry','refresh','Повторить','Enter',true)}
      ${bigButton('races','flag','Другие заезды')}
      ${bigButton('free','bike','Свободная езда')}
    </div>`
}
export function tip(pad:boolean,mobile:boolean) {
  if(mobile)return 'Удерживай ↑ для движения. Поворачивай кнопками слева.'
  const list=pad?[['RT','Педали'],['L','Руль'],['A','Прыжок'],['RB','Ускорение']]:
    [['W','Педали'],['A D','Руль'],['S','Тормоз'],['Пробел','Прыжок'],['Shift','Ускорение'],['Tab','Все клавиши']]
  return list.map(([key,text])=>`<span>${kbd(key)}${text}</span>`).join('')
}
