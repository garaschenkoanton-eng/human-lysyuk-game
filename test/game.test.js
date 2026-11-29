import test from 'node:test';
import assert from 'node:assert/strict';
import { create, modes, nextStep, same, tick, tile } from '../src/engine.js';

function win(level,mode){
  const g=create(level,mode);
  const route=[];
  const search=(state,targets)=>{
    if(!targets.length)return state.result==='won'?state:null;
    for(const target of targets){
      if(same(target,state.exit)&&state.items.length)continue;
      if(same(target,state.bonus)&&state.bonusTaken)continue;
      const clone=structuredClone(state);
      let t=0;
      while(!same(clone.player,target)&&!clone.result&&t++<850){
        const q=nextStep(clone.map,clone.player,target);
        if(same(q,clone.player))break;
        tick(clone,.01,[q[0]-clone.player[0],q[1]-clone.player[1]]);
      }
      if(clone.result==='lost'||!same(clone.player,target))continue;
      if(clone.result==='won'){route.unshift(target);return clone;}
      const answer=search(clone,targets.filter(x=>x!==target));
      if(answer){route.unshift(target);return answer;}
    }
    return null;
  };
  return search(g,[...g.items,g.bonus,g.exit]);
}
for(let level=0;level<3;level++)for(const mode of Object.keys(modes)){
  test('actual escape '+level+' '+mode,()=>assert.equal(win(level,mode)?.result,'won'));
}
test('head start, pathfinding, obstacle movement, wall and timeout',()=>{
  const g=create(0,'normal');
  const start=g.hunter, patrols=g.patrols.map(p=>p.p);
  tick(g,4.99,[-1,0]);assert.deepEqual(g.player,[1,1]);assert.deepEqual(g.hunter,start);
  const expected=nextStep(g.map,start,g.player);
  tick(g,.02);
  assert.notDeepEqual(g.hunter,start);assert.deepEqual(g.hunter,expected);
  assert.notDeepEqual(g.patrols.map(p=>p.p),patrols);
  for(const p of [g.player,g.hunter,...g.patrols.map(x=>x.p)])assert.notEqual(tile(g.map,p),'#');
  tick(g,100);assert.equal(g.result,'lost');
});
test('three hunter abilities and bonus effects',()=>{
  for(const [name,time] of [['Рывок',5],['Вспышка',16.5],['Ноутбук',23.1]]){
    const g=create(0,'hard');g.player=[4,1];g.hunter=[1,1];g.time=time;
    tick(g,.01);
    assert.equal(g.ability,name);
    if(name!=='Рывок')assert(g.slow>g.time);
  }
  const g=create(0,'normal');
  g.player=[g.bonus[0]-1,g.bonus[1]];
  tick(g,.01,[1,0]);
  assert(g.bonusTaken&&g.shield>g.time&&g.sprint>g.time&&g.freeze>g.time);
});


