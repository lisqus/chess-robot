const $=id=>document.getElementById(id);
const G={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
let game=new Chess(),human='w',flipped=false,sel=null,gen=0,thinking=false,ready=false;
let engine,onLine=()=>{},queue=Promise.resolve(),searching=false,before=null,audio;

function beep(f,d=.09){try{audio=audio||new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;g.gain.value=.08;o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+d)}catch(e){}}
const say=t=>$('say').textContent=window.humanize?humanize(t):t; // humanize() is in features.js
function warn(t){$('warn').textContent=t;beep(130,.25)}
function status(t,busy){$('think').textContent=t;$('face').classList.toggle('busy',!!busy)}

/* Levels: [skill, depth, chance of a random move, Elo limit] */
const LEVELS={250:[0,1,.75],400:[0,1,.55],600:[0,1,.4],800:[0,1,.25],1000:[0,2,.12],1200:[2,4,0],1400:[4,8,0,1400],1600:[6,10,0,1600],1800:[8,11,0,1800],2000:[11,13,0,2000],2200:[14,15,0,2200],2500:[18,18,0,2500]};
$('level').innerHTML=Object.keys(LEVELS).map(k=>`<option value="${k}">About ${k}</option>`).join('')+'<option value="max">Maximum (3 s a move)</option><option value="beast">BEAST (up to 15 s a move)</option>';
$('level').value='1200';

/* Engine */
const BACKUP='https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
function boot(backup){
 let timer;
 const fail=why=>{
  clearTimeout(timer);if(engine)engine.terminate();
  if(!backup){status('Trying the backup engine…',true);return boot(true)}
  status('No engine could start: '+why);
 };
 try{
  engine=new Worker(backup?URL.createObjectURL(new Blob([`importScripts("${BACKUP}")`],{type:'text/javascript'})):'stockfish.js');
 }catch(e){return fail(e.message)}
 timer=setTimeout(()=>fail('it took too long'),backup?60000:180000);
 engine.onerror=e=>{e.preventDefault();if(!ready)fail(e.message||'file blocked')};
 engine.onmessage=e=>{
  const l=String(e.data);
  if(l==='uciok'){engine.postMessage('setoption name Hash value '+(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.maxTouchPoints>1?16:128));engine.postMessage('isready')}
  else if(l==='readyok'&&!ready){clearTimeout(timer);ready=true;$('face').dataset.engine=backup?'Backup engine':'Main engine';$('warn').textContent='';status('Ready.');turn()}
  else onLine(l);
 };
 engine.postMessage('uci');
}
function search(id,opts,go,onInfo){
 const moves=game.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).join(' ');
 return queue=queue.then(()=>new Promise(done=>{
  if(id!==gen)return done(null);
  let info={};searching=true;
  onLine=l=>{
   const m=l.match(/depth (\d+).*?score (cp|mate) (-?\d+).*? pv (.+)/);
   if(m&&!/bound/.test(l)){info={depth:+m[1],type:m[2],v:+m[3],pv:m[4].split(' ')};if(id===gen&&onInfo)onInfo(info)}
   if(l.startsWith('bestmove')){searching=false;done({...info,best:l.split(' ')[1]})}
  };
  for(const [k,v] of Object.entries(opts))engine.postMessage(`setoption name ${k} value ${v}`);
  engine.postMessage('position startpos'+(moves?' moves '+moves:''));
  engine.postMessage(go);
 }));
}
function cancel(){gen++;thinking=false;if(searching)engine.postMessage('stop')}

/* Evaluation: score is always from White's side */
function white(i){const s=game.turn()==='w'?1:-1;return i.type==='mate'?s*Math.sign(i.v)*(10000-Math.abs(i.v)):s*i.v}
function showEval(i){
 if(!i.type)return;
 const c=white(i),mate=i.type==='mate';
 $('fill').style.height=(mate?(c>0?100:0):50+50*Math.tanh(c/500))+'%';
 $('score').textContent=mate?`Mate in ${Math.abs(i.v)} for ${c>0?'White':'Black'}`:`${c>0?'White +':c<0?'Black +':'Even '}${(Math.abs(c)/100).toFixed(2)}`;
}
function san(uci){const c=new Chess(game.fen()),m=c.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});return m?m.san:uci}

/* Easier levels play like a person: look a limited way ahead, consider several
   sensible moves, and pick among them. Weaker levels stray further from the best one,
   but never past a limit, so there are no random giveaways.
   [rating, depth, how much it wanders, worst allowed drop in winning chances (%)] */
const HUMAN=[[250,3,14,32],[400,3,12,28],[600,4,10,24],[800,4,8,19],[1000,5,6.5,16],[1200,6,5.5,13],[1400,7,4.5,11],[1600,8,3.5,9],[1800,9,3,7],[2000,10,2.2,6],[2200,11,1.6,4.5],[2500,13,1,3]];
function humanMove(id,rating){
 const [,depth,wander,limit]=HUMAN.find(h=>h[0]>=rating)||HUMAN[HUMAN.length-1];
 const moves=game.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).join(' ');
 const chance=(type,v)=>type==='mate'?(v>0?100:0):100/(1+Math.exp(-.00368*v));
 return queue=queue.then(()=>new Promise(done=>{
  if(id!==gen)return done(null);
  const lines={};searching=true;
  onLine=l=>{
   const m=l.match(/multipv (\d+) .*?score (cp|mate) (-?\d+).*? pv (\S+)/);
   if(m&&!/bound/.test(l))lines[m[1]]={move:m[4],win:chance(m[2],+m[3])};
   if(!l.startsWith('bestmove'))return;
   searching=false;engine.postMessage('setoption name MultiPV value 1');
   const all=Object.values(lines).sort((a,b)=>b.win-a.win);
   if(!all.length)return done(l.split(' ')[1]);
   const ok=all.filter(c=>all[0].win-c.win<=limit).map(c=>({...c,w:Math.exp((c.win-all[0].win)/wander)}));
   let r=Math.random()*ok.reduce((t,c)=>t+c.w,0);
   done((ok.find(c=>(r-=c.w)<=0)||ok[0]).move);
  };
  ['UCI_LimitStrength value false','Skill Level value 20','MultiPV value 8'].forEach(o=>engine.postMessage('setoption name '+o));
  engine.postMessage('position startpos'+(moves?' moves '+moves:''));
  engine.postMessage('go depth '+depth+' movetime 3000');
 }));
}

/* Turn flow: full-strength analysis first, then the AI picks its move */
async function turn(){
 if(!ready)return;
 const id=gen,ai=game.turn()!==human;
 if(game.game_over())return;
 thinking=ai;
 status(ai?'Calculating…':'Your move. Checking the position…',true);
 const a=await search(id,{'UCI_LimitStrength':false,'Skill Level':20},'go movetime 1200',i=>{showEval(i);if(ai)status(`Calculating, depth ${i.depth}…`,true)});
 if(!a||id!==gen)return;
 showEval(a);
 const now=a.type?white(a):null;
 if(ai){
  if(before&&now!==null){
   const loss=(before.score-now)*(human==='w'?1:-1),n=game.history().length;
   if(before.ply===n-1)say(loss>=250?`Blunder. ${before.best} was much stronger.`:loss>=100?`Inaccurate. I preferred ${before.best}.`:'Solid move.');
  }
  const mating=a.type==='mate'&&a.v>0;
  const lv=$('level').value,strong=lv==='max'||lv==='beast';
  const winning=mating||(a.type==='cp'&&a.v>=700);
  if(winning)say(!strong?'I am ahead, but keep fighting.':mating?`Resistance is pointless. Checkmate in ${a.v}.`:'Further moves are pointless. I will win.');
  let best=a.best;
  if(strong){
   if(!mating){
    let ms=lv==='beast'?15000:5000;
    if(+$('time').value)ms=Math.max(500,Math.min(ms,clock[game.turn()]*50));
    /* BEAST moves early once its choice has held for 8 depths (after at least 8 s).
       While it keeps changing its mind, it can use the full 15 s. */
    const start=Date.now();let pick,since=0,stopped=false;
    if(game.moves().length>1)best=(await search(id,{},'go movetime '+ms,i=>{
     status(`${lv==='beast'?'BEAST mode':'Deep search'}, depth ${i.depth}…`,true);
     if(i.pv[0]!==pick){pick=i.pv[0];since=i.depth}
     else if(lv==='beast'&&!stopped&&i.depth-since>=8&&Date.now()-start>=15000){stopped=true;engine.postMessage('stop')}
    }))?.best;
   }
  }else{
   best=await humanMove(id,+lv||1200);
  }
  if(!strong){ /* pause like a person: quick when forced, sometimes a longer think */
   status('Hmm…',true);
   await new Promise(r=>setTimeout(r,game.moves().length===1?300:500+Math.random()**2*2500));
  }
  if(id!==gen||!best)return;
  thinking=false;
  apply({from:best.slice(0,2),to:best.slice(2,4),promotion:best[4]});
 }else{
  if(a.best&&now!==null)before={score:now,best:san(a.best),ply:game.history().length};
  if(a.type==='mate')say(a.v>0?`You have a forced mate in ${a.v}. Find it.`:`Your move is pointless. I will checkmate you in ${-a.v}.`);
  else if(a.type==='cp'&&a.v<=-700)say('You can keep playing, but I will win.');
  status('Your move.');
 }
}
function apply(mv){
 const m=game.move(mv);
 if(!m)return false;
 sel=null;$('warn').textContent='';
 beep(m.captured?260:520);
 render();
 if(game.game_over()){
  const t=game.in_checkmate()?`Checkmate. ${game.turn()===human?'I win.':'You win!'}`:game.in_stalemate()?'Draw by stalemate.':game.in_threefold_repetition()?'Draw by threefold repetition.':game.insufficient_material()?'Draw: not enough material to mate.':'Draw by the fifty-move rule.';
  say(t);status('Game over.');$('score').textContent=t;
  if(game.in_checkmate())$('fill').style.height=game.turn()==='w'?'0%':'100%';
  cancel();
 }else{
  if(game.in_check()){beep(880,.2);say('Check!')}
  if(searching)engine.postMessage('stop');
  gen++;turn();
 }
 return true;
}

/* Board and input */
function render(){
 const b=$('board'),last=game.history({verbose:true}).pop(),grid=game.board();
 const dots=sel?game.moves({square:sel,verbose:true}):[];
 b.innerHTML='';
 for(let i=0;i<64;i++){
  const n=flipped?63-i:i,r=n>>3,f=n%8,s='abcdefgh'[f]+(8-r),p=grid[r][f],e=document.createElement('button');
  e.className='sq'+((r+f)%2?' d':'');e.dataset.s=s;e.dataset.f=s[0];e.dataset.r=s[1];
  e.setAttribute('aria-label',s+(p?' '+p.color+p.type:''));
  if(last&&(s===last.from||s===last.to))e.classList.add('last');
  if(s===sel)e.classList.add('sel');
  if(p&&p.type==='k'&&p.color===game.turn()&&game.in_check())e.classList.add('chk');
  if(dots.some(m=>m.to===s))e.classList.add('dot',...(p?['cap']:[]));
  if(p)e.innerHTML=`<span class="pc ${p.color}${p.type}">${G[p.type]}\uFE0E</span>`;
  e.onclick=ev=>{if(ev.detail===0)press(s)};
  b.appendChild(e);
 }
 $('bar').classList.toggle('flip',flipped);
 $('pgn').textContent=game.pgn()||'Moves will appear here.';
 $('pgn').scrollTop=1e6;
}
const mine=s=>{const p=game.get(s);return p&&p.color===human};
function press(s){
 if(game.game_over())return warn('The game is over. Start a new game.');
 if(!ready)return warn('Wait for the engine to finish loading.');
 if(game.turn()!==human||thinking)return warn('Not your turn. I am still thinking.');
 if(mine(s)){sel=s;$('warn').textContent='';render()}
 else if(sel)attempt(sel,s);
 else if(game.get(s))warn('That is my piece.');
}
function attempt(from,to){
 const legal=game.moves({square:from,verbose:true}).filter(m=>m.to===to);
 if(!legal.length){
  sel=null;render();
  return warn(`Illegal move ${from} to ${to}. `+(game.in_check()?'You must get your king out of check.':'That piece cannot go there, or your king would be left in check.'));
 }
 if(!legal[0].promotion)return apply({from,to});
 const d=$('promo');d.innerHTML='Promote to<br>';
 for(const t of 'qrbn'){const x=document.createElement('button');x.textContent=G[t]+'\uFE0E';x.onclick=()=>{d.close();apply({from,to,promotion:t})};d.appendChild(x)}
 d.showModal();
}
let drag=null;
$('board').onpointerdown=e=>{
 const q=e.target.closest('.sq');if(!q)return;e.preventDefault();
 const s=q.dataset.s,piece=q.firstChild;
 press(s);
 if(sel===s&&piece){const g=piece.cloneNode(true);g.classList.add('ghost');g.style.left=e.clientX+'px';g.style.top=e.clientY+'px';document.body.appendChild(g);drag={s,g}}
};
onpointermove=e=>{if(drag){drag.g.style.left=e.clientX+'px';drag.g.style.top=e.clientY+'px'}};
onpointerup=onpointercancel=e=>{
 if(!drag)return;
 const {s,g}=drag;drag=null;g.remove();
 const q=document.elementFromPoint(e.clientX,e.clientY)?.closest('.sq');
 if(e.type==='pointerup'&&q&&q.dataset.s!==s&&sel===s)attempt(s,q.dataset.s);
};

/* Controls */
function reset(){
 cancel();if($('promo').open)$('promo').close();
 game=new Chess();human=$('side').value;flipped=human==='b';sel=before=null;
 say('Good luck.');$('warn').textContent='';$('score').textContent='Even 0.00';$('fill').style.height='50%';
 if(ready)engine.postMessage('ucinewgame');
 render();turn();
}
$('new').onclick=$('side').onchange=reset;
$('flip').onclick=()=>{flipped=!flipped;render()};
$('undo').onclick=()=>{
 if(game.history().length<(human==='w'?1:2))return warn('There is no move of yours to undo.');
 cancel();if($('promo').open)$('promo').close();
 do game.undo();while(game.turn()!==human);
 sel=before=null;say('Move taken back.');$('warn').textContent='';render();turn();
};
render();boot();
