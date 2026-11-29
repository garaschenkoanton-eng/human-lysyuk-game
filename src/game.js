import { create, districts, dirs, modes, points, same, tick } from './engine.js';
import { server, telegramLink } from './config.js';
const $ = id => document.getElementById(id);
const ctx = $('canvas').getContext('2d');
const sound = new window.EscapeSound(read('sound',true));
const gameUrl = telegramLink || location.origin + location.pathname;
const keys = new Map();
const controls = document.querySelectorAll('[data-d]');
const keyDir = { ArrowRight:0, ArrowDown:1, ArrowLeft:2, ArrowUp:3, KeyD:0,KeyS:1,KeyA:2,KeyW:3 };
let g, paused, previous, introAt, shared, resultText;
function read(key, fallback){try{return JSON.parse(localStorage.getItem('lysyuk:'+key)) ?? fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem('lysyuk:'+key,JSON.stringify(value));}catch{}}
function options(el,list){for(const [value,label] of list)el.add(new Option(label,value));}
options($('district'),districts.map((d,i)=>[i,d]));
options($('mode'),Object.entries(modes).map(([k,v])=>[k,v[0]]));
$('mode').value='normal';
function soundLabel(){$('mute').textContent=sound.enabled?'Звук вкл.':'Звук выкл.';$('mute').setAttribute('aria-pressed',String(!sound.enabled));}
$('mute').onclick=()=>{void sound.toggle(!sound.enabled);save('sound',sound.enabled);soundLabel();};
soundLabel();
function panel(id){for(const p of ['intro','play','result'])$(p).hidden=p!==id;}
$('skip').onclick=async()=>{
  $('splash').hidden=true;$('setup').hidden=false;
  if(await sound.unlock() && !g && sound.beginIntro())introAt=performance.now();
};
function begin(){
  sound.endIntro();introAt=undefined;g=create(Number($('district').value),$('mode').value);
  paused=false;previous=undefined;keys.clear();$('pause').textContent='Пауза';
  panel('play');sound.reset();void sound.unlock();draw();
}
$('start').onclick=$('again').onclick=begin;
$('menu').onclick=()=>{g=undefined;panel('intro');};
$('rules').onclick=()=>$('rulesDialog').showModal();
function pause(value){
  if(!g||g.result)return;
  paused=value;keys.clear();previous=undefined;sound.pause(value);
  $('pause').textContent=value?'Продолжить':'Пауза';draw();
}
$('pause').onclick=()=>pause(!paused);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true);});
window.addEventListener('blur',()=>keys.clear());
document.addEventListener('keydown',e=>{
  if(!g||g.result||paused||!(e.code in keyDir)||e.altKey||e.ctrlKey||e.metaKey)return;
  e.preventDefault();keys.set(e.code,keyDir[e.code]);
});
document.addEventListener('keyup',e=>keys.delete(e.code));
for(const control of controls){
  control.onpointerdown=e=>{if(paused||!g||g.result)return;e.preventDefault();control.setPointerCapture(e.pointerId);keys.set(e.pointerId,Number(control.dataset.d));};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])control.addEventListener(event,e=>keys.delete(e.pointerId));
}
function fill(color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function dot(p,color,r=6){ctx.fillStyle=color;ctx.beginPath();ctx.arc(p[0]*32+16,p[1]*32+16,r,0,Math.PI*2);ctx.fill();}
function sprite(p,hunter){
  const x=p[0]*32,y=p[1]*32, bob=(!paused && Math.floor(g.time*12)%2)*2;
  fill('#101625',x+5,y+23,23,6);
  fill(hunter?'#111122':'#ffe086',x+7,y+11+bob,18,15);
  fill(hunter?'#354967':'#ee7355',x+10,y+5+bob,13,12);
  fill(hunter?'#fe6144':'#101625',x+13,y+9+bob,9,4);
  fill(hunter?'#e0d8ae':'#f5a44c',x+21,y+17+bob,6,5);
}
function draw(){
  if(!g||!ctx)return;
  const walls=['#476173','#665268','#3c6170'];
  g.map.forEach((row,y)=>Array.from(row,(c,x)=>{
    const wx=x*32,wy=y*32;
    fill(c==='#'?walls[g.level]:(x+y)%2?'#1a3043':'#1d354a',wx,wy,32,32);
    if(c==='#'){fill('#26384b',wx,wy+25,32,7);fill('#728392',wx+2,wy+2,28,2);fill('#162536',wx,wy+13,32,2);fill('#162536',wx+((y%2)*12+7),wy+2,2,11);}
  }));
  const [ex,ey]=g.exit;
  fill(g.items.length?'#715647':'#69e790',ex*32+4,ey*32+3,24,26);
  fill('#172523',ex*32+9,ey*32+7,14,21);
  for(const p of g.items)dot(p,'#ffd062',4+Math.sin(g.time*7)*1.2);
  if(!g.bonusTaken)dot(g.bonus,'#6debff',8+Math.sin(g.time*8)*1.5);
  for(const {p} of g.patrols){fill('#ef5d55',p[0]*32+5,p[1]*32+21,22,4);fill('#efbf95',p[0]*32+20,p[1]*32+14,3,9);}
  if(g.time<g.shield)dot(g.player,'#4abdde',14);
  sprite(g.hunter,true);sprite(g.player,false);
  $('clock').textContent=Math.max(0,Math.ceil(modes[g.mode][2]-g.time))+' сек.';
  $('items').textContent='Плёнки '+g.picked+'/'+(g.items.length+g.picked);
  $('banner').textContent=paused?'Пауза':g.time<5?'Фора · '+Math.ceil(5-g.time):g.time<g.freeze?'Лысюк застыл!':g.ability;
  for(const control of controls)control.classList.toggle('active',[...keys.values()].includes(Number(control.dataset.d)));
}
const tg=()=>window.Telegram?.WebApp;
async function api(action,entry){
  if(!server||!tg()?.initData)throw Error('No group context');
  const r=await fetch(server,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,initData:tg().initData,entry}),signal:AbortSignal.timeout(6500)});
  if(!r.ok)throw Error('Leaderboard unavailable');
  return r.json();
}
const local=()=>read('records',[]);
const fmt=ms=>(ms/1000).toFixed(2).replace('.',',')+' с';
function finish(){
  const won=g.result==='won';
  $('outcome').textContent=won?'Кадр удался!':'Лысюк тебя снял!';
  $('stats').textContent=won?points(g)+' очков · '+fmt(g.time*1000):'Ещё дубль?';
  $('share').hidden=!won;
  panel('result');sound.effect(won?'win':'lose');
  if(!won)return;
  const entry={level:g.level,mode:g.mode,timeMs:Math.round(g.time*1000),bonus:g.bonusTaken};
  shared={...entry,points:points({...g,time:entry.timeMs/1000}),name:'Ты',date:new Date().toISOString()};
  resultText='Ушёл от Лысюка! '+districts[entry.level]+' · '+modes[entry.mode][0]+' · '+shared.points+' очков · '+fmt(entry.timeMs);
  const rows=local().concat(shared).sort((a,b)=>b.points-a.points||a.timeMs-b.timeMs).slice(0,20);
  save('records',rows);void api('save',entry).catch(()=>{});
}
$('share').onclick=()=>{
  const url='https://t.me/share/url?'+new URLSearchParams({url:gameUrl,text:resultText});
  if(tg()?.initData && tg().openTelegramLink)tg().openTelegramLink(url);
  else window.open(url,'_blank','noopener');
};
function showRows(rows,label){
  $('recordStatus').textContent=label+(rows.length?'':' · пока без результатов');
  $('rows').replaceChildren();
  for(const r of rows){
    const el=$('rows').insertRow();
    for(const v of [r.name,r.points,fmt(r.timeMs),districts[r.level],modes[r.mode]?.[0],new Date(r.date).toLocaleString('ru-RU')])el.insertCell().textContent=v;
  }
}
$('records').onclick=async()=>{
  $('recordDialog').showModal();
  showRows(local(),'Рекорды на этом устройстве');
  try{showRows(await api('list'),'Рекорды этой группы');}catch{}
};
function frame(now){
  if(introAt!==undefined){
    sound.intro((now-introAt)/1000);
    if(now-introAt>3600){sound.endIntro();introAt=undefined;}
  }
  if(g&&!g.result&&!paused&&!document.hidden){
    const dt=previous===undefined?0:Math.min((now-previous)/1000,.08);
    const before=g.picked, bonus=g.bonusTaken, pos=g.player;
    tick(g,dt,dirs[[...keys.values()].at(-1)]);
    if(g.picked!==before||g.bonusTaken!==bonus)sound.effect('key');
    sound.tick(g.time,!same(pos,g.player),g.time<g.slow);
    if(g.result)finish();else draw();
  }
  previous=now;requestAnimationFrame(frame);
}
if(location.hash.includes('tgWebApp')){
  const sdk=document.createElement('script');
  sdk.src='https://telegram.org/js/telegram-web-app.js';
  sdk.onload=()=>{tg()?.ready();tg()?.expand();tg()?.onEvent('deactivated',()=>pause(true));};
  document.head.append(sdk);
}
requestAnimationFrame(frame);

