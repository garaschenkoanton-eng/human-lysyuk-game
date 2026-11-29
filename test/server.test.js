import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {identity,serve} from '../server/api.mjs';
const token='test-secret';
function signed(chat,age=0){
  const data=new URLSearchParams({user:JSON.stringify({id:47,username:'sample'}),auth_date:String(Math.floor(Date.now()/1000)-age),chat_type:'supergroup',chat_instance:chat});
  data.sort();
  const secret=createHmac('sha256','WebAppData').update(token).digest();
  data.set('hash',createHmac('sha256',secret).update([...data].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  return data.toString();
}
test('Telegram signature, expiry and immutable identity',()=>{
  assert.equal(identity(signed('123'),token).id,47);
  assert.equal(identity(signed('123').replace('123','456'),token),null);
  assert.equal(identity(signed('123',3601),token),null);
  assert.equal(identity(signed('123')+'&chat_instance=456',token),null);
});
test('SQLite persists and isolates Telegram groups',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'lysyuk-'));
  const config={token,origin:'https://example.test',path:join(dir,'records.sqlite')};
  const start=async()=>{
    const s=serve(config).listen(0,'127.0.0.1');
    await once(s,'listening');
    const call=(chat,action,entry)=>fetch('http://127.0.0.1:'+s.address().port,{method:'POST',headers:{Origin:config.origin,'Content-Type':'application/json'},body:JSON.stringify({action,entry,initData:signed(chat)})});
    return {s,call};
  };
  let live=await start();
  try{
    assert.equal((await live.call('123','save',{level:0,mode:'hard',timeMs:23000,bonus:false,id:9,points:999999})).status,200);
    await new Promise(r=>live.s.close(r));live=await start();
    const [row]=await (await live.call('123','list')).json();
    assert.equal(row.name,'@sample');assert.notEqual(row.points,999999);
    assert.deepEqual(await (await live.call('456','list')).json(),[]);
    assert.equal((await live.call('123','save',{level:0,mode:'wrong',timeMs:0})).status,400);
  }finally{await new Promise(r=>live.s.close(r));await rm(dir,{recursive:true,force:true});}
});

