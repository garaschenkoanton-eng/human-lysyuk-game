export const layouts = [
  ['###############','#S....#...C...#','#.###.#.#####.#','#...#.......#.#','###.###.###.#.#','#...C...#...#.#','#.###.#.#.###.#','#.....#...#...#','#.###.###.#.#.#','#...#.....P...#','###.###.###.#.#','#...H...C...#E#','###############'],
  ['###############','#S......#C....#','#.###.#.#.###.#','#...#.#.....#.#','#.#.#.#####.#.#','#.#...C...#.#.#','#.#####.#.#.#.#','#.....#.#...#.#','###.#.#.###.#.#','#C..#.#...P...#','#.###.###.###.#','#.....H......E#','###############'],
  ['###############','#S..#....C...E#','#.#.#.###.###.#','#.#...#.......#','#.#####.#####.#','#.....#.....#.#','###.#.###.#.#.#','#C..#.....#...#','#.###.###.###.#','#....P..#.....#','#.#####.#.###.#','#....C..#...H.#','###############'],
];
export const districts = ['Триумфальная арка', 'Дворы на Амуре', 'Ночной рынок'];
export const modes = { easy: ['Прогулка', .57, 85, 1], normal: ['Погоня', .69, 70, 2], hard: ['Без пощады', .82, 55, 3] };
export const dirs = [[1,0],[0,1],[-1,0],[0,-1]];
export const same = (a,b) => a[0] === b[0] && a[1] === b[1];
export const tile = (map,p) => map[p[1]]?.[p[0]] ?? '#';
export function nextStep(map, a, b) {
  const queue = [[a,a]], seen = new Set([a.join()]);
  for (let i=0; i<queue.length; i++) {
    const [p,first] = queue[i];
    if (same(p,b)) return first;
    for (const d of dirs) {
      const n = [p[0]+d[0],p[1]+d[1]], key=n.join();
      if (seen.has(key) || tile(map,n)==='#') continue;
      seen.add(key);
      queue.push([n,i===0?n:first]);
    }
  }
  return a;
}
export function create(level, mode) {
  const map = layouts[level];
  const scan = c => map.flatMap((row,y) => Array.from(row, (ch,x) => ch===c ? [x,y] : null).filter(Boolean));
  return {level,mode,map,player:scan('S')[0],hunter:scan('H')[0],exit:scan('E')[0],items:scan('C'),bonus:scan('P')[0],
    patrols:scan('C').slice(0,2).map((p,i)=>({p,home:p,phase:i})),time:0,nextPlayer:0,nextHunter:5,nextPatrol:1,
    slow:0, shield:0, freeze:0, sprint:0, ability:'', result:'', picked:0, bonusTaken:false};
}
export function tick(g, dt, dir) {
  if(g.result) return;
  const [,speed,limit] = modes[g.mode];
  g.time+=dt;
  if(g.time>=limit){g.result='lost';return;}
  if(dir && g.time>=g.nextPlayer){
    g.nextPlayer=g.time+(g.time<g.slow ? .27 : g.time<g.sprint ? .10 : .17);
    const n=[g.player[0]+dir[0],g.player[1]+dir[1]];
    if(tile(g.map,n)!=='#')g.player=n;
    const idx=g.items.findIndex(p=>same(p,g.player));
    if(idx>=0){g.items.splice(idx,1);g.picked++;}
    if(!g.bonusTaken && same(g.bonus,g.player)){
      g.bonusTaken=true; g.shield=g.time+6; g.sprint=g.time+9; g.freeze=g.time+3;
    }
    if(!g.items.length && same(g.player,g.exit)){g.result='won';return;}
  }
  if(g.time>=g.nextPatrol){
    g.nextPatrol=g.time+.68;
    for(const o of g.patrols){
      const d=dirs[o.phase%4], q=[o.p[0]+d[0],o.p[1]+d[1]];
      o.phase++;
      if(tile(g.map,q)==='.' && Math.abs(q[0]-o.home[0])+Math.abs(q[1]-o.home[1])<=2)o.p=q;
    }
  }
  if(g.time>=5 && g.time>=g.freeze && g.time>=g.nextHunter){
    let interval=.17/speed;
    const step=Math.floor((g.time-5)*5);
    g.ability='';
    if(step%49<3){g.ability='Рывок';interval*=.72;}
    g.hunter=nextStep(g.map,g.hunter,g.player);
    const range=Math.abs(g.hunter[0]-g.player[0])+Math.abs(g.hunter[1]-g.player[1]);
    if(step%61>=57 && range<=4 && (g.hunter[0]===g.player[0] || g.hunter[1]===g.player[1])){
      g.ability='Вспышка'; if(g.time>=g.shield)g.slow=Math.max(g.slow,g.time+.7);
    }
    if(step%93>=90 && range<=3){g.ability='Ноутбук';if(g.time>=g.shield)g.slow=Math.max(g.slow,g.time+1.1);}
    g.nextHunter=g.time+interval;
  }
  if(g.time>=g.shield){
    if(g.patrols.some(o=>same(o.p,g.player)))g.slow=Math.max(g.slow,g.time+.55);
    if(g.time>=5 && same(g.player,g.hunter))g.result='lost';
  }
}
export function points(g){
  return Math.max(0,Math.floor((modes[g.mode][2]-g.time)*20))*modes[g.mode][3]+g.picked*180+(g.bonusTaken?150:0);
}

