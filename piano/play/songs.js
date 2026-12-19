// Songs: chord charts played along with the metronome.
const Songs=(()=>{
const ALIAS={maj:'',M:'',min:'m','-':'m',maj7:'maj7',M7:'maj7','Δ':'maj7','Δ7':'maj7',min7:'m7','-7':'m7',sus:'sus4','°':'dim',o:'dim','°7':'dim7',o7:'dim7','ø':'m7b5','ø7':'m7b5','+':'aug','2':'add9',add2:'add9',min9:'m9',min6:'m6',madd9:'m(add9)',M9:'maj9',mmaj7:'m(maj7)',mM7:'m(maj7)','7sus':'7sus4','m7(b5)':'m7b5','7(b9)':'7b9','7(#9)':'7#9'};
const pc=r=>(LV[LET.indexOf(r[0])]+acc(r.slice(1))+12)%12;
function chord(s){ const m=s.replace(/♯/g,'#').replace(/♭/g,'b').match(/^([A-Ga-g])([#b]?)([^/]*)(?:\/([A-Ga-g])([#b]?))?$/); if(!m) return null;
  const root=m[1].toUpperCase()+m[2], q=m[3] in ALIAS?ALIAS[m[3]]:m[3], t=TYPES.find(t=>t[1]==q); if(!t) return null; return {root,q,f:t[2],bass:m[4]?m[4].toUpperCase()+m[5]:null}; }
const simple=c=>{ const d=c.f.split(' '), q=d.includes('b5')&&d.includes('b3')?'dim':d.includes('#5')?'aug':d.includes('b3')?'m':d.includes('3')?'':c.q=='5'?'5':c.q.includes('sus2')?'sus2':'sus4'; return {root:c.root,q,f:TYPES.find(t=>t[1]==q)[2],bass:null}; };
const nice=c=>pretty(c.root)+c.q.replace(/b(?=\d)/g,'♭').replace('#','♯')+(c.bass?'/'+pretty(c.bass):'');
// -> {bars:[{sec,ch:[chord]}], bad:[text]}. With "|", bars are split there; without it every chord is a bar.
function chart(text){ const bars=[], bad=[]; let sec=''; const piped=text.includes('|');
  for(const part of text.split(/(\[[^\]]*\])/)){ if(part[0]=='['){ sec=part.slice(1,-1).trim().slice(0,40); continue; }
    for(const b of piped?part.split('|'):part.split(/[\s,]+/)){ const ch=[]; for(const w of b.split(/[\s,]+/).filter(Boolean)){ if(w=='.'){ ch.push(null); continue; } const c=chord(w); c?ch.push(c):bad.push(w); } if(ch.some(Boolean)){ bars.push({sec,ch}); sec=''; } } }
  return {bars:bars.slice(0,400),bad}; }
function clean(s){ const o={}; if(!s||typeof s.title!='string'||typeof s.chords!='string') return null; o.title=s.title.slice(0,80); o.artist=typeof s.artist=='string'?s.artist.slice(0,80):''; const m=/^(\d{1,2})\/(2|4|8|16)$/.exec(s.time||'4/4'); o.time=m&&+m[1]>0&&+m[1]<17?m[0]:'4/4'; o.bpm=Math.min(260,Math.max(30,+s.bpm||90)); o.chords=s.chords.slice(0,2000); o.full=typeof s.full=='string'?s.full.slice(0,6000):''; if(typeof s.audio=='string'&&/^[\w-]+\.(mp3|m4a)$/.test(s.audio)&&Array.isArray(s.barTimes)&&s.barTimes.every(Number.isFinite)){ o.audio=s.audio; o.barTimes=s.barTimes.slice(0,1000); } return chart(o.chords).bars.length?o:null; }

let song=null, mine=false, level='basic', seq=[], bars=[], sel=0, run=null, editing=null, num=4, den=4;
// Which keys and fingers to show. Basic: a plain root-position chord in one hand. Full: bass note left, nearest shape right.
function voice(c,prev){ const r=pc(c.root);
  if(level=='basic'){ let ns=semis(c.f).map(s=>(r>7?48:60)+r+s); if(ns.at(-1)>hi&&ns[0]-12>=lo) ns=ns.map(n=>n-12); const a=side=='l'&&ns[0]-12>=lo?ns.map(n=>n-12):ns; return handed(a,side); }
  let ds=c.f.split(' '); if(ds.length>4) ds=ds.filter(d=>d!='1'); if(ds.length>4) ds=ds.filter(d=>d!='5'); const pcs=ds.map(d=>(deg(d).s+r)%12); let best=null;
  for(let b=53;b<=66;b++) if(pcs.includes(b%12)){ const ns=pcs.map(p=>b+(p-b%12+12)%12).sort((x,y)=>x-y), ref=prev||[60,64,67]; const cost=ns.reduce((t,n)=>t+Math.min(...ref.map(p=>Math.abs(p-n))),0)+Math.abs(ns[0]-ref[0])*.5+(prev||b%12==r?0:9); if(!best||cost<best.cost) best={cost,ns}; }
  const base=Math.max(36,lo), bass=base+((c.bass?pc(c.bass):r)-base%12+12)%12, f=fingers(best.ns,'r'); return [{n:bass,hand:'l',finger:5},...best.ns.filter(n=>n!=bass).map((n,i)=>({n,hand:'r',finger:f[best.ns.indexOf(n)]}))]; }
const tracked=()=>!!(song&&song.audio&&$('#strack').checked);
function build(){ stop(); [num,den]=song.time.split('/').map(Number); bars=chart((level=='full'||tracked())&&song.full?song.full:song.chords).bars; if(level=='basic'&&tracked()) bars=bars.map(b=>({sec:b.sec,ch:[b.ch.find(Boolean)]})); // with the recording, Basic is one chord a bar
  if(!bars.length) bars=chart(song.chords).bars; seq=[]; let prev=null;
  bars.forEach((b,bi)=>{ const k=Math.min(b.ch.length,num); for(let i=0;i<k;i++){ if(!b.ch[i]) continue; const c=level=='basic'?simple(b.ch[i]):b.ch[i], v=voice(c,prev); prev=v.filter(x=>x.hand=='r').map(x=>x.n); if(!prev.length) prev=null; const by={}; c.f.split(' ').forEach(d=>by[(deg(d).s+pc(c.root))%12]=spell(c.root,d)); if(c.bass) by[pc(c.bass)]=c.bass; seq.push({c,v,by,bar:bi,at:bi*num+Math.round(i*num/k)}); } }); sel=0; render(); }
function render(){ const B=$('#bars'); B.textContent=''; bars.forEach((b,bi)=>{ if(b.sec) B.append(el('h3','',b.sec)); const d=el('div','bar'); seq.forEach((s,i)=>{ if(s.bar!=bi) return; s.e=el('span','',nice(s.c)); s.e.onclick=()=>{ if(run) return; show(i); strum(s.v.map(x=>x.n)); }; d.append(s.e); }); B.append(d); });
  $('#stitle').textContent=song.title; $('#smeta').textContent=(song.artist?song.artist+' · ':'')+song.time+' · '+Math.round(song.bpm)+' bpm'+(tracked()?' · tap a chord to start from there':''); $('#strk').style.display=song.audio?'':'none'; $('#sedit').style.display=mine?'':'none'; $$('#slevel button').forEach(b=>b.classList.toggle('on',b.dataset.v==level)); $$('#sside button').forEach(b=>b.classList.toggle('on',b.dataset.s==side)); $('#sside').style.display=level=='basic'?'':'none';
  const D=$('#dots'); D.textContent=''; for(let i=0;i<num;i++) D.append(el('i')); bpmText(); show(0); }
function show(i){ sel=i; const s=seq[i], n=seq[(i+1)%seq.length], fl=h=>s.v.filter(x=>x.hand==h).map(x=>x.finger).join(' '); seq.forEach((q,j)=>q.e.classList.toggle('cur',j==i)); s.e.scrollIntoView({block:'nearest'}); $('#snow').textContent=nice(s.c); $('#snext').textContent=seq.length>1?'Next: '+nice(n.c):'';
  $('#sfing').textContent=[fl('l')&&'Left: '+fl('l'),fl('r')&&'Right: '+fl('r')].filter(Boolean).join('     '); if(tab=='songs') setHints(s.v.map(x=>({...x,label:pretty(s.by[x.n%12]||SHARP[x.n%12])}))); }
const tempo=()=>song.bpm*$('#sspeed').value; function bpmText(){ if(song) $('#sbpm').textContent=Math.round(tempo())+' bpm'; }

/* Beats are scheduled on the audio clock; the screen follows the same clock. */
// Seconds into the recording for a beat number, from the measured bar times.
function beatTime(b){ const T=song.barTimes, i=Math.min(Math.floor(b/num),T.length-2); return T[i]+(b/num-i)*(T[i+1]-T[i]); }
let token=0;
async function start(){ stop(); const me=++token; let tr=null; AC.resume();
  if(tracked()){ const b=$('#sgo'); b.textContent='Loading…'; try{ await Track.load(song.audio); await new Promise(r=>setTimeout(r,20)); if(me!=token) return; const rate=+(+$('#sspeed').value).toFixed(2); Track.prepare(rate); tr={rate}; }catch{ if(me!=token) return; toast('Couldn’t load the backing track'); } b.textContent='Start'; }
  seq.forEach(s=>s.e.classList.remove('ok')); run={next:AC.currentTime+.12,beat:-num,q:[],hits:new Set(),tries:0}; if(tr){ const b0=seq[sel].bar*num, dur=(beatTime(b0+1)-beatTime(b0))/tr.rate; run.beat=b0-num; run.tr={...tr,b0,dur,x0:beatTime(b0),t0:run.next+.1+num*dur}; run.next=run.tr.t0-num*dur; Track.play(run.tr.t0,run.tr.x0,tr.rate); }
  run.first=run.tr?run.tr.b0:0; run.timer=setInterval(schedule,25); $('#sgo').textContent='Stop'; schedule(); frame(); }
function schedule(){ const r=run; if(!r) return; if(r.tr){ const k=r.tr, total=bars.length*num, when=b=>b<k.b0?k.t0-(k.b0-b)*k.dur:k.t0+(beatTime(b)-k.x0)/k.rate;
    while(r.beat<total&&when(r.beat)<AC.currentTime+.12){ const t=when(r.beat), i=((r.beat%num)+num)%num; if(t>AC.currentTime-.05) Metro.beat(Math.max(t,AC.currentTime),i,num,den,$('#smet').value,when(r.beat+1)-t,r.beat<k.b0); r.q.push({t,b:r.beat,i}); r.beat++; }
    if(r.beat>=total&&AC.currentTime>when(total)+1.5){ stop(); show(0); } return; }
  if(r.next<AC.currentTime-.3) r.next=AC.currentTime+.05; const total=bars.length*num;
  while(r.next<AC.currentTime+.12){ const dur=60/tempo(), i=((r.beat%num)+num)%num; Metro.beat(r.next,i,num,den,$('#smet').value,dur,r.beat<0); r.q.push({t:r.next,b:r.beat,i}); r.next+=dur; r.beat++; if(r.beat>=total) r.beat=0; } }
function release(){ if(run&&run.auto){ run.auto.forEach(n=>{ soundOff(n); down.delete(n); }); run.auto=null; } }
function frame(){ const r=run; if(!r) return; while(r.q.length&&r.q[0].t<=AC.currentTime){ const {b,i}=r.q.shift(); [...$('#dots').children].forEach((d,j)=>d.classList.toggle('on',j==i));
    if(b<r.first){ $('#snow').textContent=String(i+1); $('#snext').textContent='First: '+nice(seq[r.tr?sel:0].c); continue; }
    const k=seq.findIndex(s=>s.at==b), again=level=='full'&&$('#shear').checked&&!r.tr&&(den!=8||i%3==0); if(k>=0){ show(k); r.live=true; r.done=false; }
    if($('#shear').checked&&(k>=0||again)){ release(); r.auto=seq[sel].v.filter(x=>k>=0||x.hand=='r').map(x=>x.n); r.auto.forEach(n=>{ soundOn(n,k>=0?.6:.42); down.set(n,'down'); }); paint(); }
    heard(); }
  requestAnimationFrame(frame); }
function stop(){ token++; $('#sgo').textContent='Start'; if(!run) return; Track.stop(); release(); clearInterval(run.timer); run=null; $('#sgo').textContent='Start'; $$('#dots i').forEach(d=>d.classList.remove('on')); paint(); if(seq[sel]) show(sel); }
// Any octave counts. The bass note is a bonus in Full, so right hand alone still ticks.
function heard(){ if(tab!='songs'||!seq[sel]||run&&(!run.live||run.auto)) return; const s=seq[sel], R=s.v.filter(x=>level=='basic'||x.hand=='r').map(x=>x.n%12), all=new Set(s.v.map(x=>x.n%12)), got=new Set([...down.keys()].map(n=>n%12)); if(got.size&&R.every(p=>got.has(p))&&[...got].every(p=>all.has(p))){ s.e.classList.add('ok'); down.forEach((v,k)=>down.set(k,'good')); paint(); } }

function pick(s,m){ song=s; mine=m; $('#sform').hidden=true; $('#sview').hidden=false; $('#sspeed').value=1; $('#smet').value=s.audio&&$('#strack').checked?'off':data.met; build(); list(); }
function list(){ const B=$('#slist'); B.textContent=''; const add=(h,a,m)=>{ if(!a.length) return; B.append(el('h3','',h)); a.forEach(s=>{ const b=el('button',s===song?'on':''); b.append(el('span','',s.title)); b.onclick=()=>pick(s,m); B.append(b); }); }; add('From Grant',data.siteSongs,false); add('My songs',data.songs,true); }
function form(s){ stop(); editing=s; const f=$('#sform'); f.reset(); if(s) for(const k of ['title','time','bpm','chords','full']) f.elements[k].value=s[k]; f.hidden=false; $('#sview').hidden=true; f.querySelector('h1').textContent=s?'Edit song':'Add a song'; msg('Type the chords in order, one per bar.'); $('#sdel').style.display=s?'':'none'; setHints([]); f.elements.title.focus(); }
function msg(t,e){ $('#smsg').textContent=t; $('#smsg').classList.toggle('err',!!e); }
function read(){ const f=$('#sform'); if(!f.reportValidity()) return null; const v=Object.fromEntries(new FormData(f)), bad=[...chart(v.chords).bad,...chart(v.full).bad]; if(bad.length){ msg('I don’t know '+bad.slice(0,4).join(', ')+'. Chords look like F#m, A7, Bb or C/E.',true); return null; } const s=clean(v); if(!s) msg('Add at least one chord.',true); return s; }
$('#sform').onsubmit=e=>{ e.preventDefault(); const s=read(); if(!s) return; const i=data.songs.indexOf(editing); i>=0?data.songs[i]=s:data.songs.push(s); save(); pick(s,true); toast('Saved '+s.title); };
$('#scopy').onclick=async()=>{ const s=read(); if(!s) return; const o={title:s.title,time:s.time,bpm:s.bpm,chords:s.chords}; if(s.full) o.full=s.full; try{ await navigator.clipboard.writeText(JSON.stringify(o)); toast('Copied. Paste it into songs.json'); }catch{ toast('Couldn’t copy'); } };
$('#scancel').onclick=()=>{ const s=song||data.siteSongs[0]||data.songs[0]; if(s) pick(s,data.songs.includes(s)); }; $('#sdel').onclick=()=>{ data.songs=data.songs.filter(s=>s!==editing); save(); song=null; open(); toast('Deleted '+editing.title); };
$('#sadd').onclick=()=>form(null); $('#sedit').onclick=()=>form(song); $('#sgo').onclick=()=>run||$('#sgo').textContent!='Start'?stop():start(); $('#strack').onchange=()=>{ $('#smet').value=tracked()?'off':data.met; build(); }; $('#sspeed').onchange=()=>{ if(run&&run.tr) start(); }; $('#sspeed').oninput=bpmText;
$('#slevel').onclick=e=>{ if(e.target.dataset.v){ level=e.target.dataset.v; build(); } }; $('#sside').onclick=e=>{ if(e.target.dataset.s){ side=e.target.dataset.s; build(); } };
$('#smet').onchange=e=>{ data.met=e.target.value; save(); e.target.blur(); }; $('#shear').onchange=release;
function open(){ list(); if(song){ if($('#sform').hidden) build(); return; } const s=data.siteSongs[0]||data.songs[0]; s?pick(s,data.songs.includes(s)):form(null); }
async function init(){ data.songs=(Array.isArray(data.songs)?data.songs:[]).map(clean).filter(Boolean); data.siteSongs=(Array.isArray(data.siteSongs)?data.siteSongs:[]).map(clean).filter(Boolean); $('#smet').value=data.met;
  try{ const r=await fetch(WEB?'../songs.json':'/songs',{cache:'no-cache'}); if(!r.ok) return; const d=await r.json(); const t=!mine&&song&&song.title; data.siteSongs=(d.songs||[]).map(clean).filter(Boolean); save(); if(t&&!run){ song=data.siteSongs.find(s=>s.title==t)||null; if(tab=='songs') open(); } else list(); }catch{} }
return {init,open,stop:()=>stop(),heard,chart,get seq(){return seq},get run(){return run}};
})();
