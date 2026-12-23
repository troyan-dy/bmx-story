import { icon } from './icons.ts'
import type { Icon } from './icons.ts'

export const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export const kbd=(v:string)=>`<kbd>${v}</kbd>`
export function action(op:string,pic:Icon,label:string,cls='tool',key='') {
  return `<button type="button" class="${cls}" data-op="${op}" aria-label="${label}" title="${label}${key?' · '+key:''}">${icon(pic)}</button>`
}
export const tool=(op:string,pic:Icon,label:string,key='')=>action(op,pic,label,'tool',key)
export const bigButton=(op:string,pic:Icon,text:string,key='',primary=false)=>
  `<button class="choice${primary?' main':''}" data-op="${op}"><span>${icon(pic)}${text}</span>${key?kbd(key):icon('right')}</button>`
const move=(op:string,pic:Icon,label:string,cls='')=>
  `<button type="button" data-move="${op}" class="move ${cls}" aria-label="${label}">${icon(pic)}</button>`
export const sun=(cls='sun-mark')=>`<svg viewBox="0 0 64 64" class="${cls}" aria-hidden="true" fill="currentColor">
  <path d="M5 34A27 27 0 0 1 59 32C32 18 26 42 5 34Zm1 6c24 10 31-15 54-2l-3 7C37 31 30 55 9 47Zm7 13c15 4 25-12 40-3-9 13-29 15-40 3Z"/>
</svg>`

export function mountUI() {
  const panel=get('overlay')
  panel.innerHTML=`
    <div id="home" class="view">
      <div class="brand">${sun()} <b>BMX STORY</b></div>
      <div class="toolbar">
        ${tool('audio','sound','Звук','V')}${tool('fullscreen','expand','На весь экран','L')}${tool('settings','gear','Настройки')}
      </div>
      <div class="home-stack">
        <h1 class="logo"><img src="./orla.svg" alt="ORLA"><span>Rio de Janeiro</span></h1>
        <nav class="menu-list" aria-label="Главное меню">
          ${bigButton('start','play','Свободная езда','Enter',true)}
          ${bigButton('races','flag','Заезды')}
          ${bigButton('map','map','Карта Рио','M')}
        </nav>
      </div>
      <div class="home-bottom">
        <button data-op="help" class="link-button">${icon('controls')}Управление</button>
        <button data-op="time" class="link-button" id="home-time"></button>
      </div>
      <div class="home-place">${icon('pin')}<span>Copacabana</span></div>
    </div>

    <div id="hud" class="view" hidden>
      <div class="toolbar hud-tools">
        ${tool('photo','camera','Фоторежим','F')}${tool('camera','view','Камера','C')}${tool('pause','pause','Пауза','Esc')}
      </div>
      <div id="event" hidden>
        <div class="event-label" id="event-type"></div>
        <div class="event-name" id="event-name"></div>
        <div class="event-clock"><strong id="event-clock"></strong><span id="event-progress"></span></div>
        <div class="event-line"><i id="event-line"></i></div>
      </div>
      <div id="gps" hidden><span id="turn">${icon('up')}</span><span id="gps-range"></span></div>
      <div class="location">
        <button id="mini" aria-label="Открыть карту" data-op="map">
          <canvas id="minimap" width="384" height="384"></canvas>
        </button>
        <div class="district"><b id="street"></b><span id="region"></span></div>
      </div>
      <div class="speedometer">
        <div class="score" id="score"></div>
        <div class="speed"><strong id="speed">0</strong><span>км/ч</span></div>
        <div class="power">${icon('bolt')}<div><i id="power"></i></div></div>
      </div>
      <div id="hint"></div>
      <div id="countdown" hidden></div>
    </div>
    <div id="touch" class="view" hidden>
      <div class="pad-left">
        ${move('left','left','Налево')}${move('right','right','Направо')}
      </div>
      <div class="pad-right">
        ${move('brake','down','Тормоз')}${move('pedal','up','Ехать','pedal')}
        ${move('sprint','bolt','Ускорение','sprint')}${move('jump','jump','Прыжок','jump')}
        ${move('manual','bike','Вилли','manual')}${move('spin','spin','Барспин','spin')}
      </div>
    </div>
    <div class="view photo" id="photo" hidden>
      <div class="toolbar">
        ${tool('hide-photo','eye','Скрыть панель','H')}${tool('escape','close','Вернуться к игре','Esc')}
      </div>
      <div class="photo-controls">
        <div class="kicker">${icon('photo')} Фоторежим</div>
        <div id="sliders"></div>
        <div class="photo-row">
          ${tool('time','sun','Освещение','T')}${tool('photo-reset','refresh','Сбросить ракурс')}
          <button data-op="capture" class="solid">${icon('save')} Снять</button>
        </div>
        <p class="photo-tips">Веди мышью для обзора. Колесо меняет дистанцию, Q и E — высоту.</p>
      </div>
    </div>
    <div id="toast" role="status" aria-live="polite"></div>
    <div id="trick"></div>
    <div id="flash"></div>
    <dialog id="dialog" aria-labelledby="modal-heading"></dialog>
  `
}

export function header(title:string,overline:string,back='escape'){
  return `<div class="modal-head"><div class="kicker">${sun()}${overline}</div>
    ${tool(back,'close','Закрыть','Esc')}</div><h2 id="modal-heading">${title}</h2>`
}

const keys=[
  ['W / ↑','Крутить педали'],['S / ↓','Тормозить, затем назад'],['A D / ← →','Поворачивать'],['Shift + W','Ускорение'],
  ['Пробел','Прыжок'],['E','Ехать на заднем колесе'],['Q в прыжке','Вращать руль'],['B','Велозвонок'],
  ['C / X','Смена камеры / взгляд назад'],['Мышь','Осмотреться'],['M / F','Карта / фоторежим'],
  ['T / H','Освещение / скрыть интерфейс'],['N / V','Радио / весь звук'],['R / J','Вернуться на маршрут / повторить заезд'],
  ['Esc / P','Пауза'],['L','Полный экран'],['Y','После дождя'],['G','Соперник из лучшего заезда'],
]
export function help(pad:boolean,touch:boolean) {
  const padKeys=[
    ['RT / LT','Газ / тормоз'],['L / R','Руль / обзор'],['RB','Ускорение'],['A / B','Прыжок / барспин'],
    ['X / Y','Вилли / камера'],['LB','Звонок'],['R3 / L3','Фото / оглянуться'],['Select / Start','Карта / пауза'],
    ['↑ / ↓','Радио / на маршрут'],['← / →','Освещение / интерфейс'],
  ]
  const touchKeys=[['‹  ›','Повороты'],['↑ / ↓','Педали / тормоз'],['Молния','Ускорение'],['Стрелка с чертой','Прыжок'],['Велосипед','Вилли'],['Вращение','Прыжок с барспином'],['Свайп','Осмотреться'],['Мини-карта','Карта и быстрый переезд']]
  const notes=touch ? touchKeys:pad?padKeys:keys
  return header('Управление',touch?'Сенсорный экран':pad?'Геймпад':'Клавиатура и мышь')+
    `<div class="help-grid">${notes.map(([key,label])=>`<div>${kbd(key)}<span>${label}</span></div>`).join('')}</div>
     <p class="note">Жёлтые точки на карте отмечают красивые виды. Подъедь к значку камеры, чтобы открыть место в коллекции. В заезде проезжай через жёлтые ворота по порядку.</p>
     <button class="solid" data-op="escape">${icon('check')} Понятно</button>`
}
