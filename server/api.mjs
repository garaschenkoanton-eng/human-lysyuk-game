import { pathToFileURL } from 'node:url';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { create, modes, points } from '../src/engine.js';
export function identity(initData,token,now=Date.now()){
  if(!token||typeof initData!=='string'||initData.length>12000)return null;
  const data=new URLSearchParams(initData);
  if(new Set(data.keys()).size!==data.size)return null;
  const hash=data.get('hash');
  if(!/^[a-f0-9]{64}$/.test(hash??''))return null;
  data.delete('hash');data.sort();
  const secret=createHmac('sha256','WebAppData').update(token).digest();
  const signed=createHmac('sha256',secret).update([...data].map(([k,v])=>k+'='+v).join('\n')).digest();
  if(!timingSafeEqual(signed,Buffer.from(hash,'hex')))return null;
  const age=now/1000-Number(data.get('auth_date'));
  if(!Number.isFinite(age)||age < -30||age>3600||!['group','supergroup'].includes(data.get('chat_type')))return null;
  try{
    const user=JSON.parse(data.get('user'));
    const chat=data.get('chat_instance');
    if(!Number.isSafeInteger(user.id)||user.id<=0||!/^[-]?\d{1,22}$/.test(chat??''))return null;
    return {id:user.id,chat,name:(user.username?'@'+user.username:[user.first_name,user.last_name].filter(Boolean).join(' ')).slice(0,80)||'Игрок'};
  }catch{return null;}
}
export function record(entry,who){
  const {level,mode,timeMs,bonus}=entry??{};
  if(!Number.isInteger(level)||level<0||level>2||!Object.hasOwn(modes,mode)||!Number.isInteger(timeMs)||timeMs<1500||timeMs>=modes[mode][2]*1000||typeof bonus!=='boolean')return null;
  const g=create(level,mode);
  return {...who,level,mode,timeMs,points:points({...g,time:timeMs/1000,bonusTaken:bonus,picked:g.items.length}),date:new Date().toISOString()};
}
export function serve({token,origin,path}){
  const db=new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (chat TEXT,id INTEGER,level INTEGER,mode TEXT,name TEXT,points INTEGER,timeMs INTEGER,date TEXT,PRIMARY KEY(chat,id,level,mode));');
  const list=db.prepare('SELECT name,points,timeMs,level,mode,date FROM records WHERE chat=? ORDER BY points DESC,timeMs ASC,date ASC LIMIT 25');
  const save=db.prepare('INSERT INTO records VALUES (@chat,@id,@level,@mode,@name,@points,@timeMs,@date) ON CONFLICT(chat,id,level,mode) DO UPDATE SET name=excluded.name,points=excluded.points,timeMs=excluded.timeMs,date=excluded.date WHERE excluded.points>records.points OR (excluded.points=records.points AND excluded.timeMs<records.timeMs)');
  const http=createServer(async(req,res)=>{
    const respond=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(data===undefined?'':JSON.stringify(data));};
    if(req.url!=='/'||req.headers.origin!==origin){respond(403);return;}
    res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    if(req.method==='OPTIONS'){respond(204);return;}
    if(req.method!=='POST'){respond(405);return;}
    try{
      const chunks=[];let length=0;
      for await(const chunk of req){length+=chunk.length;if(length>16000){respond(413);return;}chunks.push(chunk);}
      const {action,initData,entry}=JSON.parse(Buffer.concat(chunks).toString());
      const who=identity(initData,token);
      if(!who){respond(401);return;}
      if(action==='list'){respond(200,list.all(who.chat));return;}
      const row=action==='save'&&record(entry,who);
      if(!row){respond(400);return;}
      save.run(row);respond(200,{ok:true});
    }catch{if(!res.headersSent)respond(400);}
  });
  http.once('close',()=>db.close());
  return http;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {BOT_TOKEN,WEB_ORIGIN,DB_PATH,PORT}=process.env;
  if(!BOT_TOKEN||!WEB_ORIGIN)throw Error('Set BOT_TOKEN and WEB_ORIGIN');
  serve({token:BOT_TOKEN,origin:WEB_ORIGIN,path:DB_PATH||'leaderboard.sqlite'}).listen(Number(PORT)||8080,'0.0.0.0');
}


