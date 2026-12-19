const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const WEB=location.hostname!='127.0.0.1', SITE=WEB?location.origin:'https://music.gwstudio.com.au', // the Windows app serves this same folder from 127.0.0.1
 SHARP=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const name=n=>SHARP[n%12]+(Math.floor(n/12)-1);
let toastT; function toast(m){ $('#toast').textContent=m; $('#toast').classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>$('#toast').classList.remove('on'),2200); }

/* ---------- saved data ---------- */
let data={songs:[],siteSongs:[],met:'click',presets:[],done:[],range:'36-96',vol:.8,sound:'Grand Piano'}, saveT;
function save(){ clearTimeout(saveT); if(WEB){ try{ localStorage.setItem('gw-piano',JSON.stringify(data)); }catch{} return; } saveT=setTimeout(()=>fetch('/data',{method:'PUT',headers:{'X-GW-Piano':'1'},body:JSON.stringify(data)}).then(r=>{if(!r.ok)throw 0}).catch(()=>toast('Couldn’t save to disk')),250); }

/* ---------- keyboard ---------- */
let lo=36, hi=96, keys={};
const black=n=>[1,3,6,8,10].includes(n%12);
function buildKeys(){ const kb=$('#kb'); kb.textContent=''; keys={}; let W=0; for(let n=lo;n<=hi;n++) if(!black(n)) W++; let x=0; const w=100/W;
  for(let n=lo;n<=hi;n++){ const b=black(n), k=el('div','k '+(b?'b':'w')), kw=b?w*.6:w, kx=b?x-w*.3:x; k.style.left=kx+'%'; k.style.width=kw+'%'; keys[n]={e:k,x:kx/100,w:kw/100,b}; if(!b) x+=w; kb.append(k); } paint(); }
const down=new Map(); let hints=new Map(); // note -> {hand, finger, label}
function paint(){ const show=$('#names').checked, wide=innerWidth/(hi-lo)>13;
  for(const n in keys){ const k=keys[n], h=hints.get(+n), d=down.get(+n); k.e.className='k '+(k.b?'b':'w')+(h?(h.hand=='l'?' hintl':' hint'):'')+(d?' '+d:'');
    k.e.textContent= h&&h.label ? h.label : show&&!k.b&&(wide||n%12==0) ? (n%12==0?name(+n):SHARP[n%12]) : '';
    if(h&&h.finger) k.e.append(el('em','',h.finger)); } }
function setHints(list){ hints=new Map(list.map(h=>[h.n,h])); paint(); }

/* ---------- note input: MIDI, mouse/touch, computer keys ---------- */
function noteOn(n,vel=.7){ if(n<0||n>127) return; soundOn(n,vel); down.set(n,judge(n)); paint(); readout(); matchChord(); Songs.heard(); }
function noteOff(n){ if(AC.state=='running') soundOff(n); else setTimeout(()=>{ if(!down.has(n)) soundOff(n); },500); // the first tap unlocks sound, so let it ring
  down.delete(n); paint(); readout(); }
// Holding a key must not bring up the phone's Select All / Copy menu.
$('#kb').addEventListener('touchstart',e=>e.preventDefault(),{passive:false}); $('#kb').addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
for(const t of ['contextmenu','selectstart']) document.addEventListener(t,e=>{ if(!e.target.closest||!e.target.closest('input,textarea')) e.preventDefault(); });
const ptr=new Map();
function hit(e){ const r=$('#kb').getBoundingClientRect(), x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height; if(y<0||y>1) return null; let f=null;
  for(const n in keys){ const k=keys[n]; if(x>=k.x&&x<k.x+k.w){ if(k.b){ if(y<.61) return +n; } else f=+n; } } return f; }
$('#kb').onpointerdown=e=>{ $('#kb').setPointerCapture(e.pointerId); const n=hit(e); ptr.set(e.pointerId,n); if(n!=null) noteOn(n,.72); };
$('#kb').onpointermove=e=>{ if(!ptr.has(e.pointerId)) return; const n=hit(e), o=ptr.get(e.pointerId); if(n===o) return; if(o!=null) noteOff(o); if(n!=null) noteOn(n,.72); ptr.set(e.pointerId,n); };
$('#kb').onpointerup=$('#kb').onpointercancel=e=>{ const n=ptr.get(e.pointerId); if(n!=null) noteOff(n); ptr.delete(e.pointerId); };
const QW=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon'], qd={};
addEventListener('keydown',e=>{ if(e.target.matches('input:not([type=range]):not([type=checkbox]),select,textarea')||e.repeat||e.ctrlKey||e.metaKey||e.altKey) return; const i=QW.indexOf(e.code); if(i>=0){ qd[e.code]=60+i; noteOn(60+i,.7); e.preventDefault(); } });
addEventListener('keyup',e=>{ if(e.code in qd){ noteOff(qd[e.code]); delete qd[e.code]; } });
addEventListener('blur',()=>{ for(const c in qd){ noteOff(qd[c]); delete qd[c]; } });

let access;
function onMidi(e){ const [s,a,b]=e.data, c=s&0xf0; if(c==0x90&&b){ if(AC.state!='running') toast('Click anywhere to turn the sound on'); noteOn(a,b/127); } else if(c==0x80||c==0x90) noteOff(a); else if(c==0xb0){ if(a==64) setPedal(b>=64); else if(a==120||a==123){ panic(); down.clear(); paint(); } } else if(c==0xe0) setBend(((b<<7|a)-8192)/8192*200); }
function midiStatus(ok,t){ $('#midi').classList.toggle('ok',ok); $('#midi span').textContent=t; }
async function midi(auto){ if(!navigator.requestMIDIAccess) return midiStatus(false,'No MIDI here: use Chrome'); if(WEB&&auto===true){ let ok=false; try{ ok=(await navigator.permissions.query({name:'midi'})).state=='granted'; }catch{} if(!ok) return midiStatus(false,'Connect keyboard'); } try{ access=access||await navigator.requestMIDIAccess(); access.onstatechange=scan; scan(); }catch(e){ midiStatus(false,'MIDI blocked: click to retry'); } }
function scan(){ const ins=[...access.inputs.values()].filter(i=>i.state=='connected'); ins.forEach(i=>i.onmidimessage=onMidi); if(!ins.length) panicKeys(); midiStatus(ins.length>0, ins.length?ins.map(i=>i.name).join(', '):'Plug in a keyboard'); }
function panicKeys(){ panic(); down.clear(); paint(); readout(); }
$('#midi').onclick=()=>{ panicKeys(); AC.resume(); midi(); };

/* ---------- chords ---------- */
const TYPES=[['Major','','1 3 5'],['Minor','m','1 b3 5'],['7','7','1 3 5 b7'],['Major 7','maj7','1 3 5 7'],['Minor 7','m7','1 b3 5 b7'],['Sus 2','sus2','1 2 5'],['Sus 4','sus4','1 4 5'],['Power','5','1 5'],['Dim','dim','1 b3 b5'],['Aug','aug','1 3 #5'],['6','6','1 3 5 6'],['Minor 6','m6','1 b3 5 6'],['Add 9','add9','1 3 5 9'],['Minor add 9','m(add9)','1 b3 5 9'],['9','9','1 3 5 b7 9'],['Major 9','maj9','1 3 5 7 9'],['Minor 9','m9','1 b3 5 b7 9'],['7 sus 4','7sus4','1 4 5 b7'],['Half-dim 7','m7b5','1 b3 b5 b7'],['Dim 7','dim7','1 b3 b5 bb7'],['Minor major 7','m(maj7)','1 b3 5 7'],['7 flat 9','7b9','1 3 5 b7 b9'],['7 sharp 9','7#9','1 3 5 b7 #9'],['11','11','1 3 5 b7 9 11'],['13','13','1 3 5 b7 9 13']];
const SCALES=[['Major','1 2 3 4 5 6 7'],['Minor','1 2 b3 4 5 b6 b7'],['Harmonic minor','1 2 b3 4 5 b6 7'],['Major pentatonic','1 2 3 5 6'],['Minor pentatonic','1 b3 4 5 b7'],['Blues','1 b3 4 b5 5 b7'],['Dorian','1 2 b3 4 5 6 b7'],['Mixolydian','1 2 3 4 5 6 b7']];
const ROOTS=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'], LET='CDEFGAB', LV=[0,2,4,5,7,9,11];
const acc=s=>[...s].reduce((a,c)=>a+(c=='#'?1:c=='b'?-1:0),0), pretty=s=>s.replace(/#/g,'♯').replace(/b/g,'♭');
const deg=d=>{ const m=d.match(/^([b#]*)(\d+)$/), i=+m[2]-1; return {i,s:LV[i%7]+12*Math.floor(i/7)+acc(m[1])}; };
const semis=f=>f.split(' ').map(d=>deg(d).s);
function spell(root,d){ const {i,s}=deg(d), rl=LET.indexOf(root[0]), rp=LV[rl]+acc(root.slice(1)), l=(rl+i)%7; let a=((rp+s-LV[l])%12+18)%12-6; return LET[l]+(a>0?'#'.repeat(a):'b'.repeat(-a)); }
const SETS=TYPES.map(t=>[t[1],[...new Set(semis(t[2]).map(s=>s%12))].sort((a,b)=>a-b).join()]);
let named={}; // pitch class -> spelling in the last chord found
function detect(ns){ named={}; const pcs=[...new Set(ns.map(n=>n%12))]; if(pcs.length<2) return ''; const bass=Math.min(...ns)%12; let best=null;
  for(const r of pcs){ const rel=pcs.map(p=>(p-r+12)%12).sort((a,b)=>a-b).join(); let i=SETS.findIndex(s=>s[1]==rel), pen=0;
    if(i<0&&pcs.length>2){ const full=pcs.map(p=>(p-r+12)%12).concat(7).sort((a,b)=>a-b).join(); i=SETS.findIndex(s=>s[1]==full); pen=20; }
    if(i<0) continue; const sc=i+pen+(r==bass?0:15); if(!best||sc<best[0]) best=[sc,r,SETS[i][0]]; }
  if(!best) return ''; const [,r,q]=best; named={}; TYPES.find(t=>t[1]==q)[2].split(' ').forEach(d=>named[(deg(d).s+r)%12]=spell(ROOTS[r],d)); return pretty(ROOTS[r])+q.replace(/b(?=\d)/g,'♭').replace('#','♯')+(r!=bass?'/'+pretty(ROOTS[bass]):''); }
const IV=['','Semitone','Whole tone','Minor 3rd','Major 3rd','Perfect 4th','Tritone','Perfect 5th','Minor 6th','Major 6th','Minor 7th','Major 7th','Octave'];
let idleT; function readout(){ const ns=[...down.keys()].sort((a,b)=>a-b); clearTimeout(idleT); if(!ns.length) return;
  const iv=ns.length==2?ns[1]-ns[0]:0; $('#chord').textContent=detect(ns)||(ns.length==1?pretty(name(ns[0])):iv?IV[iv>12?iv%12||12:iv]:'·'); $('#notes').textContent=ns.map(n=>pretty(named[n%12]||SHARP[n%12])).join('  '); }

// Suggested fingering for one hand, lowest note first. Chosen from the gaps between the keys.
function fingers(ns,hand){ const l=hand=='l', g=ns.slice(1).map((n,i)=>n-ns[i]), k=ns.length;
  if(k==1) return l?[5]:[1]; if(k==2) return l?[5,1]:[1,5];
  if(k==3) return l?[5,g[0]<=2?4:g[1]<=2||g[0]>=5?2:3,1]:[1,g[0]<=2||g[1]>=5?2:g[1]<=2?4:3,5];
  return l?[5,g[0]<=2?4:3,2,1]:[1,2,g[2]<=2?4:3,5]; }
// One hand if it fits in an octave with four notes or fewer; otherwise split between both.
function handed(ns,hand){ const fit=a=>a.length<5&&a.at(-1)-a[0]<=12, put=(a,h)=>{ const f=fingers(a,h); return a.map((n,i)=>({n,hand:h,finger:f[i]})); };
  if(fit(ns)) return put(ns,hand); const c=fit(ns.slice(1))?1:ns.length>>1; return [...put(ns.slice(0,c),'l'),...put(ns.slice(c),'r')]; }
let side='r';
let cr=0, ct=0, cs=-1, ci=0, quiz=false;
function chordNotes(){ let a=semis(cs>=0?SCALES[cs][1]:TYPES[ct][2]).map(s=>(cr>7?48:60)+cr+s); if(cs>=0) return [...a,a[0]+12]; for(let i=0;i<ci;i++){ a.push(a.shift()+12); a.sort((x,y)=>x-y); } if(a.at(-1)>hi&&a[0]-12>=lo) a=a.map(n=>n-12); return side=='l'&&a.length<5&&a.at(-1)-a[0]<=12&&a[0]-12>=lo?a.map(n=>n-12):a; }
function showChord(){ $$('#roots button').forEach((b,i)=>b.classList.toggle('on',i==cr)); $$('#types button').forEach((b,i)=>b.classList.toggle('on',cs<0&&i==ct)); $$('#scales button').forEach((b,i)=>b.classList.toggle('on',i==cs));
  const R=ROOTS[cr], f=(cs>=0?SCALES[cs][1]:TYPES[ct][2]).split(' '), ns=chordNotes(), by={}; f.forEach(d=>by[(deg(d).s+cr)%12]=spell(R,d));
  $('#cname').textContent=pretty(R)+(cs>=0?' '+SCALES[cs][0].toLowerCase():TYPES[ct][1].replace(/b(?=\d)/g,'♭').replace('#','♯'));
  $('#cnotes').textContent=quiz?'Find it on your keyboard':ns.map(n=>pretty(by[n%12])).join('   ');
  $('#ctip').textContent=quiz?'Any octave, any order':'Formula '+pretty(f.join(' '))+(cs<0&&ci?' · '+['','1st','2nd','3rd','4th','5th'][ci]+' inversion':'')+(cs<0?' · play it and I’ll check':'');
  const H=cs<0?handed(ns,side):null, two=H&&new Set(H.map(h=>h.hand)).size>1, fl=h=>H.filter(x=>x.hand==h).map(x=>x.finger).join(' ');
  $('#cfing').textContent=quiz||!H?'':two?'Too wide for one hand. Left: '+fl('l')+'   Right: '+fl('r'):(side=='l'?'Left':'Right')+' hand fingers: '+fl(side); $('#side').style.display=quiz||!H||two?'none':''; $$('#side button').forEach(b=>b.classList.toggle('on',b.dataset.s==side));
  $('#inv').style.display=cs>=0||quiz?'none':''; $('#quiz').textContent=quiz?'Stop quiz':'Quiz me'; $('#quiz').classList.toggle('on',quiz);
  setHints(quiz||tab!='chords'?[]:(H||ns.map(n=>({n,hand:'r'}))).map(h=>({...h,label:pretty(by[h.n%12])})));
  const minor=cs>=0?[1,2,4,5].includes(cs):/^m(?!aj)/.test(TYPES[ct][1]), sc=SCALES[minor?1:0][1].split(' '), q=minor?[1,8,0,1,1,0,0]:[0,1,1,0,0,1,8], rn=minor?['i','ii°','III','iv','v','VI','VII']:['I','ii','iii','IV','V','vi','vii°'];
  $('#dhead').textContent='Chords in '+pretty(R)+(minor?' minor':' major'); const D=$('#diatonic'); D.textContent='';
  sc.forEach((d,i)=>{ const pc=(cr+deg(d).s)%12, b=el('button','',rn[i]+'  '+pretty(spell(R,d))+TYPES[q[i]][1]); b.onclick=()=>{ const s=semis(TYPES[q[i]][2]).map(x=>(pc>7?48:60)-(side=='l'&&(pc>7?48:60)-12>=lo?12:0)+pc+x); strum(s); setHints(handed(s,side)); }; D.append(b); }); }
let strumT=[]; function strum(ns,step=0){ strumT.forEach(clearTimeout); strumT=[]; panicKeys(); ns.forEach((n,i)=>{ strumT.push(setTimeout(()=>{soundOn(n,.65);down.set(n,'down');paint();},i*step), setTimeout(()=>{soundOff(n);down.delete(n);paint();},i*step+(step?step*1.1:1300))); }); }
let matched=false;
function matchChord(){ if(tab!='chords'||cs>=0||matched) return; const want=new Set(chordNotes().map(n=>n%12)), got=new Set([...down.keys()].map(n=>n%12));
  if(want.size==got.size&&[...want].every(p=>got.has(p))){ down.forEach((v,k)=>down.set(k,'good')); paint(); toast($('#cname').textContent+'. That’s it!'); if(quiz){ matched=true; setTimeout(()=>{ matched=false; if(quiz) nextQuiz(); },1100); } } }
function nextQuiz(){ const o=cr; while(cr==o) cr=Math.random()*12|0; ct=Math.random()*5|0; cs=-1; ci=0; showChord(); }
ROOTS.forEach((r,i)=>{ const b=el('button','',r=='F#'?'F♯':pretty(r)); b.onclick=()=>{ cr=i; quiz=false; showChord(); }; $('#roots').append(b); });
TYPES.forEach((t,i)=>{ const b=el('button','',t[0]); b.onclick=()=>{ ct=i; cs=-1; ci=0; quiz=false; showChord(); }; $('#types').append(b); });
SCALES.forEach((t,i)=>{ const b=el('button','',t[0]); b.onclick=()=>{ cs=i; quiz=false; showChord(); }; $('#scales').append(b); });
$('#hear').onclick=()=>strum(chordNotes(),cs>=0?260:0); $('#inv').onclick=()=>{ ci=(ci+1)%TYPES[ct][2].split(' ').length; showChord(); strum(chordNotes()); };
$('#side').onclick=e=>{ if(e.target.dataset.s){ side=e.target.dataset.s; showChord(); } };
$('#quiz').onclick=()=>{ quiz=!quiz; quiz?nextQuiz():showChord(); };

/* ---------- presets ---------- */
const mk=(n,src,o)=>({name:n,src,bright:.7,atk:0,rel:.35,rev:.2,cho:0,trans:0,vel:.75,...o});
const FACTORY=[mk('Grand Piano','piano',{bright:.78}),mk('Felt Piano','piano',{bright:.3,rel:.6,rev:.32,atk:.006}),mk('Pop Piano','piano',{bright:1,rel:.25,rev:.12,vel:.5}),mk('Electric Piano','epiano',{bright:.75,cho:.4}),mk('Organ','organ',{bright:.85,rel:.1,rev:.3,cho:.3,vel:.1}),mk('Strings','strings',{bright:.5,atk:.22,rel:.8,rev:.45,cho:.4}),mk('Warm Pad','pad',{bright:.32,atk:.5,rel:1.6,rev:.6,cho:.6}),mk('Piano + Strings','piano',{src2:'strings',bright:.6,rel:.7,rev:.4}),mk('Nylon Guitar','guitar',{bright:.6,rel:.5}),mk('Vibraphone','vibes',{bright:.8,rel:1.2,rev:.35}),mk('Music Box','musicbox',{bright:1,rel:1.5,rev:.5,trans:12}),mk('Synth Lead','lead',{bright:.6,rel:.15,cho:.3,vel:.3}),mk('Synth Bass','bass',{bright:.35,rel:.12,rev:0,trans:-12,vel:.4})];
const KN=[['Brightness','bright',0,1,.01],['Attack','atk',0,1.5,.01],['Release','rel',.05,3,.05],['Reverb','rev',0,1,.01],['Chorus','cho',0,1,.01],['Touch','vel',0,1,.01],['Transpose','trans',-24,24,1]];
let cur={...FACTORY[0]};
KN.forEach(([l,k,a,b,s])=>{ const w=el('label','knob'), i=el('input'), o=el('output'); i.type='range'; i.min=a;i.max=b;i.step=s; w.append(el('span','',l),i,o); w.k=k; w.i=i; w.o=o; i.oninput=()=>{ cur[k]=+i.value; panicKeys(); setSound(cur); knobs(); }; $('#knobs').append(w); });
function knobs(){ $$('.knob').forEach(w=>{ const v=cur[w.k]; w.i.value=v; w.o.textContent=w.k=='trans'?(v>0?'+':'')+v:w.k=='atk'||w.k=='rel'?v.toFixed(2)+'s':Math.round(v*100); }); }
function load(p){ cur={...p}; panicKeys(); setSound(cur); knobs(); data.sound=p.name; save(); presets(); }
function presets(){ const B=$('#presets'); B.textContent=''; FACTORY.forEach(p=>add(p)); data.presets.forEach(p=>add(p,true));
  function add(p,mine){ const b=el('button',(p.name==data.sound?'on ':'')+(mine?'mine':''),p.name); b.onclick=()=>load(p); if(mine){ const x=el('span','x','×'); x.title='Delete '+p.name; x.onclick=e=>{ e.stopPropagation(); data.presets=data.presets.filter(q=>q!==p); save(); presets(); toast('Deleted '+p.name); }; b.append(x); } B.append(b); } }
$('#save').onsubmit=e=>{ e.preventDefault(); const n=$('#pname').value.trim(); if(!n) return $('#pname').focus(); if(FACTORY.some(p=>p.name==n)) return toast('That name is taken'); data.presets=data.presets.filter(p=>p.name!=n).concat({...cur,name:n}); $('#pname').value=''; $('#pname').blur(); load(data.presets.at(-1)); toast('Saved '+n); };

/* ---------- lessons ---------- */
function parse(s,hand){ const out=[]; let t=0; for(const m of (s||'').matchAll(/(\[[^\]]+\]|[^\s:|]+)(?::([\d.]+))?/g)){ const d=Math.max(.05,+m[2]||1);
    for(const x of m[1].replace(/[\[\]]/g,'').split(/\s+/)){ const k=x.match(/^([A-G])([#b]?)(-?\d)(?:\/([1-5]))?$/i); if(k) out.push({t,d,hand,f:k[4],n:12*(+k[3]+1)+LV[LET.indexOf(k[1].toUpperCase())]+acc(k[2])}); } t+=d; } return out; }
let L=null, notes=[], steps=[], pos=-2, idx=0, mode='idle', hands='b', good=0, bad=0, got=new Set(), last=0, sounding=new Set(), extra=null, endT=0;
function pick(l){ extra=COURSE.includes(l)?null:l; L=l; $('#ltitle').textContent=l.t||l.title||'Lesson'; $('#ltext').textContent=l.text||''; const h=l.rh&&l.lh; $('#hands').style.display=h?'':'none'; hands='b'; $('#speed').value=1; build(); list(); }
function build(){ notes=[...(hands!='l'||!L.lh?parse(L.rh,'r'):[]),...(hands!='r'||!L.rh?parse(L.lh,'l'):[])].sort((a,b)=>a.t-b.t); $$('#hands button').forEach(b=>b.classList.toggle('on',b.dataset.h==hands));
  steps=[]; for(const n of notes){ const s=steps.at(-1); s&&Math.abs(s.t-n.t)<.01?s.ns.push(n):steps.push({t:n.t,ns:[n]}); } endT=Math.max(0,...notes.map(n=>n.t+n.d)); reset();
  if(notes.length){ const a=Math.min(...notes.map(n=>n.n)), b=Math.max(...notes.map(n=>n.n)); if(a<lo||b>hi){ const o=[...$('#range').options].find(o=>{const [x,y]=o.value.split('-').map(Number);return x<=a&&y>=b;}); if(o&&!$('#anyoct').checked) setRange(o.value); } } }
function quiet(){ sounding.forEach(n=>{ soundOff(n.n); down.delete(n.n); }); sounding.clear(); }
function reset(){ mode='idle'; quiet(); pos=-1.5; idx=0; good=bad=0; got.clear(); $('#go').textContent='Start'; $('#watch').textContent='Watch first'; $('#score').textContent=''; bpm(); stepHints(); draw(); }
function bpm(){ $('#bpm').textContent=Math.round((L?.bpm||80)*$('#speed').value)+' bpm'; }
function stepHints(){ if(tab!='learn') return; const s=steps[idx]; setHints(s&&mode!='watch'?s.ns.filter(n=>!got.has(n)).map(n=>({n:n.n,hand:n.hand,finger:n.f})):[]); }
function judge(n){ if(tab!='learn'||mode!='wait') return 'down'; const s=steps[idx]; if(!s) return 'down';
  const m=s.ns.find(x=>!got.has(x)&&(x.n==n||$('#anyoct').checked&&x.n%12==n%12)); if(!m){ bad++; score(); return 'bad'; }
  got.add(m); good++; if(s.ns.every(x=>got.has(x))){ pos=Math.max(pos,s.t); idx++; got.clear(); if(idx>=steps.length) finish_(); } score(); queueMicrotask(stepHints); return 'good'; }
function score(){ $('#score').textContent=good+bad?Math.round(100*good/(good+bad))+'% accurate':''; }
function finish_(){ mode='end'; const a=Math.round(100*good/(good+bad)); toast(a>=90?'Lovely. '+a+'% accurate':'Finished, '+a+'% accurate. Try it slower?'); if(!extra&&!data.done.includes(L.t)){ data.done.push(L.t); save(); list(); } $('#go').textContent='Play again'; }
$('#go').onclick=()=>{ if(mode=='wait'){ mode='idle'; $('#go').textContent='Resume'; return; } if(mode=='watch'||mode=='end'||idx>=steps.length) reset(); mode='wait'; $('#go').textContent='Pause'; stepHints(); start(); };
$('#watch').onclick=()=>{ const w=mode=='watch'; reset(); if(w) return; mode='watch'; $('#watch').textContent='Stop'; stepHints(); start(); };
$('#stop').onclick=reset; $('#speed').oninput=bpm; $('#hands').onclick=e=>{ if(e.target.dataset.h){ hands=e.target.dataset.h; build(); } };
function start(){ last=performance.now(); requestAnimationFrame(tick); }
function tick(now){ if(tab!='learn'||mode=='idle'){ return; } const dt=Math.min(.1,(now-last)/1000); last=now; pos+=dt*(L.bpm||80)*$('#speed').value/60;
  if(mode=='wait') pos=Math.min(pos,steps[idx].t);
  if(mode=='watch'){ let ch=false; for(const n of notes){ const on=pos>=n.t&&pos<n.t+n.d*.94; if(on&&!sounding.has(n)){ sounding.add(n); soundOn(n.n,.62); down.set(n.n,'down'); ch=true; } else if(!on&&sounding.has(n)){ sounding.delete(n); soundOff(n.n); down.delete(n.n); ch=true; } } if(ch) paint(); }
  if(pos>=endT+.5&&mode!='wait'){ if(mode=='watch') reset(); return; } draw(); requestAnimationFrame(tick); }
const cv=$('#roll'), cx=cv.getContext('2d');
function draw(){ if(tab!='learn') return; const r=devicePixelRatio, W=cv.clientWidth, H=cv.clientHeight; if(cv.width!=W*r|0||cv.height!=H*r|0){ cv.width=W*r|0; cv.height=H*r|0; } cx.setTransform(r,0,0,r,0,0); cx.clearRect(0,0,W,H); const pb=Math.max(34,H/5.5);
  cx.fillStyle='rgba(243,233,215,.07)'; for(const n in keys) if(n%12==0) cx.fillRect(keys[n].x*W,0,1,H); for(let b=Math.ceil(pos);b<pos+H/pb;b++){ cx.fillStyle=`rgba(243,233,215,${b%4?.05:.16})`; cx.fillRect(0,H-(b-pos)*pb,W,1); }
  cx.textAlign='center'; cx.font='600 12px Instrument'; const cur=mode!='watch'&&steps[idx];
  for(const n of notes){ const k=keys[n.n]; if(!k) continue; const y=H-(n.t-pos)*pb, h=n.d*pb-3; if(y<0||y-h>H) continue; const x=k.x*W+1.5, w=k.w*W-3, past=n.t<pos-.001&&mode!='watch'; cx.globalAlpha=past?.3:1; cx.fillStyle=n.hand=='l'?(k.b?'#5f6ea3':'#8494c4'):(k.b?'#b94d26':'#e8693a'); cx.beginPath(); cx.roundRect(x,y-h,w,h,5); cx.fill(); if(cur&&cur.ns.includes(n)&&!got.has(n)){ cx.strokeStyle='#f3e9d7'; cx.lineWidth=2; cx.stroke(); } if(h>15&&w>13){ cx.fillStyle='#15110e'; cx.fillText(SHARP[n.n%12],x+w/2,Math.min(H,y)-6); } } cx.globalAlpha=1; }
function list(){ const B=$('#lessons'); B.textContent=''; [...(extra?[extra]:[]),...COURSE].forEach(l=>{ const d=data.done.includes(l.t)&&l!==extra, b=el('button',(l===L?'on ':'')+(d?'done':'')); b.append(el('b','',l===extra?'★':d?'✓':COURSE.indexOf(l)+1),el('span','',l.t||l.title)); b.onclick=()=>pick(l); B.append(b); }); $('#prog').textContent=COURSE.filter(l=>data.done.includes(l.t)).length+' of '+COURSE.length+' done'; }

/* ---------- website lessons ---------- */
let siteReady=false, siteT;
function openSite(){ if(siteReady) return; $('#offline').classList.remove('on'); $('#frame').src=SITE+'/piano/lessons.html?app=1'; clearTimeout(siteT); siteT=setTimeout(()=>{ if(!siteReady) $('#offline').classList.add('on'); },8000); }
$('#retry').onclick=openSite;
addEventListener('message',e=>{ if(e.origin!==SITE||e.source!==$('#frame').contentWindow||!e.data) return; if(e.data.type=='gw-piano-ready'){ siteReady=true; $('#offline').classList.remove('on'); }
  if(e.data.type=='gw-piano-lesson'){ const l=e.data.lesson||{}, s=(v,n)=>typeof v=='string'?v.slice(0,n):''; const c={t:s(l.title,80),text:s(l.text,600),rh:s(l.rh,9000),lh:s(l.lh,9000),bpm:Math.min(240,Math.max(30,+l.bpm||80))}; if(!parse(c.rh).length&&!parse(c.lh).length) return toast('That lesson has no notes to play'); go('learn'); pick(c); } });

/* ---------- shell ---------- */
let tab='play';
function go(t){ if(mode!='idle'&&t!='learn') reset(); if(t!='songs') Songs.stop(); tab=t; quiz=false; document.body.className=t; $$('section').forEach(s=>s.classList.toggle('on',s.id==t)); $$('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab==t)); setHints([]); if(t=='chords') showChord(); if(t=='learn'){ if(!L) pick(COURSE.find(l=>!data.done.includes(l.t))||COURSE[0]); stepHints(); draw(); } if(t=='songs') Songs.open(); if(t=='site') openSite(); paint(); }
$('#tabs').onclick=e=>e.target.dataset.tab&&go(e.target.dataset.tab);
function setRange(v){ if(![...$('#range').options].some(o=>o.value==v)) return; [lo,hi]=v.split('-').map(Number); $('#range').value=v; buildKeys(); draw(); }
$('#range').onchange=e=>{ setRange(e.target.value); data.range=e.target.value; save(); e.target.blur(); }; $('#names').onchange=paint;
$('#vol').oninput=e=>{ data.vol=+e.target.value; setVol(data.vol); save(); };
addEventListener('resize',()=>{ paint(); draw(); });
addEventListener('DOMContentLoaded',async()=>{ try{ if(innerWidth<760) data.range='48-72'; const d=WEB?JSON.parse(localStorage.getItem('gw-piano')||'{}'):await (await fetch('/data')).json(); for(const k in data) if(d[k]!=null&&typeof d[k]==typeof data[k]) data[k]=d[k]; }catch{} 
  data.presets=(Array.isArray(data.presets)?data.presets:[]).filter(p=>p&&p.name&&(STRUCK[p.src]||OSC[p.src])).map(p=>mk(p.name,p.src,p)); if(!Array.isArray(data.done)) data.done=[];
  $('#vol').value=data.vol; setVol(data.vol); setRange(data.range); if(!Object.keys(keys).length) setRange('36-96');
  cur={...([...FACTORY,...data.presets].find(p=>p.name==data.sound)||FACTORY[0])}; setSound(cur); knobs(); presets(); list(); Songs.init(); midi(true); });
