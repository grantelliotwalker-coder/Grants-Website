// Small synth: struck sounds are rendered once into buffers; sustained sounds use live oscillators.
let AC, SR, master, comp, bus, revG, choG, IR, VOL=.8;
// Builds the whole sound path. iPhone needs this done again inside the first tap (see unlock).
function setup(){
  try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch{} // iPhone: play even with the silent switch on
  AC=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'}); SR=AC.sampleRate;
  master=AC.createGain(); comp=AC.createDynamicsCompressor(); bus=AC.createGain();
  comp.threshold.value=-14; comp.ratio.value=5; comp.attack.value=.004; comp.release.value=.2;
  bus.connect(master); master.connect(comp); comp.connect(AC.destination);
  const rev=AC.createConvolver(); revG=AC.createGain(); choG=AC.createGain();
  if(!IR||IR.sampleRate!=SR){ const n=SR*2.4|0; IR=AC.createBuffer(2,n,SR);
    for(let c=0;c<2;c++){const d=IR.getChannelData(c);let lp=0;for(let i=0;i<n;i++){const t=i/n;lp+=(Math.random()*2-1-lp)*(.65-.5*t);d[i]=lp*Math.pow(1-t,3.2);}} }
  rev.buffer=IR; bus.connect(revG); revG.connect(rev); rev.connect(master);
  for(const [t,r,p] of [[.013,.6,-.7],[.019,.83,.7]]){const d=AC.createDelay(.1),l=AC.createOscillator(),g=AC.createGain(),pan=AC.createStereoPanner();
    d.delayTime.value=t;l.frequency.value=r;g.gain.value=.0035;l.connect(g);g.connect(d.delayTime);l.start();choG.connect(d);d.connect(pan);pan.pan.value=p;pan.connect(master);}
  bus.connect(choG); setVol(VOL);
}
function setVol(v){ VOL=v; master.gain.value=v*v*1.6; if(typeof Metro!=='undefined') Metro.attach(); if(typeof Track!=='undefined') Track.vol(); }


/* iPhone and iPad: a sound path made before the first tap can stay silent while claiming to run, and so can one
   left in the background. So build a fresh one inside the tap (touchend), and replay the note that was just tapped. */
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1); let stale=IOS, silent=null, recent=[];
document.addEventListener('visibilitychange',()=>{ if(!IOS) return; if(document.hidden){ stale=true; Songs.stop(); if(silent) silent.pause(); } });
function rebuild(){ const old=AC, again=recent.filter(r=>performance.now()-r.at<600); stale=false; voices.clear(); held.clear(); setup(); setSound(P); try{ old.close(); }catch{}
  AC.resume().catch(()=>{}); again.forEach(r=>{ soundOn(r.n,r.vel); setTimeout(()=>{ if(!down.has(r.n)) soundOff(r.n); },300); });
  const c=AC; setTimeout(()=>{ if(c===AC&&(AC.state!=='running'||AC.currentTime===0)) stale=true; },700); } // that touch didn't count (a swipe): try on the next
function unlock(e){
  if(IOS){ if(!silent){ // a looping silent clip gets past the silent switch on every iOS version
      const n=800, b=new ArrayBuffer(44+n), v=new DataView(b), w=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
      w(0,'RIFF');v.setUint32(4,36+n,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,'data');v.setUint32(40,n,true);
      for(let i=0;i<n;i++) v.setUint8(44+i,128); silent=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'}))); silent.loop=true; }
    if(silent.paused&&e.type!='pointerup') silent.play().catch(()=>{}); }
  if(stale&&e.type!='pointerup') rebuild(); else if(AC.state!=='running') AC.resume().catch(()=>{});
  const s=AC.createBufferSource(); s.buffer=AC.createBuffer(1,1,SR); s.connect(AC.destination); s.start(0); }
['touchend','pointerup','click','keydown'].forEach(t=>document.addEventListener(t,unlock,{capture:true,passive:true}));
setup();
const hz = m => 440*2**((m-69)/12);

// Sum of decaying partials: [frequency, level, seconds to fade by 60 dB].
function partials(list, secs){
  const n=SR*secs|0, buf=AC.createBuffer(1,n,SR), d=buf.getChannelData(0);
  for(const [f,a,t] of list){ if(f>SR*.45) continue;
    const w=2*Math.PI*f/SR, r=Math.exp(-6.9/(t*SR)), c=2*r*Math.cos(w), r2=r*r, ph=f*1.7%6.28;
    let y1=a*Math.sin(ph-w)/r, y2=a*Math.sin(ph-2*w)/r2; const m=Math.min(n,t*SR*1.2|0);
    for(let i=0;i<m;i++){const y=c*y1-r2*y2; y2=y1; y1=y; d[i]+=y;} }
  return buf;
}
function finish(buf, peak=.9){ const d=buf.getChannelData(0), n=d.length; let m=0;
  for(let i=0;i<n;i++) m=Math.max(m,Math.abs(d[i]));
  const a=SR*.0015|0, z=SR*.05|0; for(let i=0;i<n;i++) d[i]*=peak/m*Math.min(1,i/a,(n-i)/z); return buf; }
const STRUCK = {
  piano(m){ const f=hz(m), B=7.5e-5*2**((m-40)/13), L=[], N=m<45?30:m<70?20:10, T=Math.min(16,14*2**(-(m-36)/20)), bright=m<50?.82:1.05;
    for(let k=1;k<=N;k++){ const fk=f*k*Math.sqrt(1+B*k*k), a=Math.abs(Math.sin(Math.PI*k*.125)+.04)/k**bright*(m<40&&k==1?.5:1), t=T/(1+.22*k);
      L.push([fk*.99985,a*.62,t*.42],[fk*1.00018,a*.38,t]); }
    const b=partials(L,Math.min(7,Math.max(1.5,T*.6))), d=b.getChannelData(0); let lp=0;
    for(let i=0,n=SR*.03|0;i<n;i++){ lp+=(Math.random()*2-1-lp)*.12; d[i]+=lp*.5*(1-i/n)**2; }
    return finish(b); },
  epiano(m){ const f=hz(m), T=Math.min(6,6*2**(-(m-48)/24)), n=SR*Math.max(1.5,T)|0, b=AC.createBuffer(1,n,SR), d=b.getChannelData(0), w=2*Math.PI*f/SR, ti=m<84?14:7;
    for(let i=0;i<n;i++){ const t=i/SR; d[i]=Math.exp(-4.5*t/T)*(Math.sin(w*i+1.3*Math.exp(-5*t/T)*Math.sin(w*i))+.22*Math.exp(-9*t)*Math.sin(w*i+.6*Math.sin(w*ti*i))); }
    return finish(b,.8); },
  musicbox(m){ const f=hz(m); return finish(partials([[f,1,2.6],[f*2.76,.35,1.1],[f*5.4,.18,.45],[f*8.93,.08,.2]],2.8),.7); },
  vibes(m){ const f=hz(m); return finish(partials([[f,1,4.5],[f*3.98,.22,1],[f*10.1,.06,.25]],4),.75); },
  guitar(m){ const f=hz(m), L=[]; for(let k=1;k<=16;k++) L.push([f*k*(1+4e-5*k*k),Math.abs(Math.sin(k*.62))/k**1.15,(m<60?4.5:3)/(1+.28*k)]); return finish(partials(L,3.5),.8); }
};
const OSC = { // wave, detune (cents), level, pitch ratio
  organ:[['sine',0,.5,1],['sine',0,.35,2],['sine',0,.22,3],['sine',0,.16,4],['sine',0,.12,.5]],
  strings:[['sawtooth',-9,.17,1],['sawtooth',8,.17,1],['sawtooth',2,.09,2]],
  pad:[['sawtooth',-7,.14,1],['triangle',6,.3,1],['sine',0,.25,.5]],
  lead:[['sawtooth',-5,.2,1],['square',5,.14,1]],
  bass:[['sawtooth',0,.28,1],['sine',0,.5,1]]
};
const LEVEL={organ:.5,strings:1.7,pad:1.35,bass:.75,lead:1.2}, cache={};
function sample(src,m){ const root=Math.round(m/3)*3, k=src+root; return [cache[k]||(cache[k]=STRUCK[src](root)),root]; }
function warm(src){ if(!STRUCK[src]) return; const q=[]; for(let m=21;m<=108;m+=3) q.push(m); q.sort((a,b)=>Math.abs(a-60)-Math.abs(b-60));
  (function next(){ if(!q.length) return; sample(src,q.shift()); setTimeout(next,12); })(); }

let P={}; const voices=new Map(), held=new Set(); let pedal=false, bend=0;
function setSound(p){ P={...p}; warm(p.src); if(p.src2) warm(p.src2);
  const t=AC.currentTime; revG.gain.setTargetAtTime(P.rev*.9,t,.03); choG.gain.setTargetAtTime(P.cho*.7,t,.03); }
function voice(src,m,vel,gain){
  const t=AC.currentTime, f=AC.createBiquadFilter(), g=AC.createGain(), pan=AC.createStereoPanner(), v=1-P.vel+P.vel*vel, nodes=[];
  const open=P.bright*(.45+.55*v); f.type='lowpass'; f.Q.value=.4; f.frequency.value=Math.min(SR*.45, 250*2**(open*6.4)+hz(m)*(.6+open*2));
  pan.pan.value=Math.max(-.45,Math.min(.45,(m-62)/75)); f.connect(g); g.connect(pan); pan.connect(bus);
  const level=gain*(LEVEL[src]||1)*(.12+.88*v*v); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(level,t+Math.max(.002,P.atk));
  if(STRUCK[src]){ const [b,root]=sample(src,m), s=AC.createBufferSource(); s.buffer=b; s.detune.value=(m-root)*100+bend; s.connect(f); s.start(); nodes.push(s); }
  else for(const [w,c,l,r] of OSC[src]){ const o=AC.createOscillator(), a=AC.createGain(); o.type=w; o.frequency.value=hz(m)*r; o.detune.value=c+bend; a.gain.value=l; o.connect(a); a.connect(f); o.start(); nodes.push(o); o.base=c; }
  nodes[0].onended=()=>pan.disconnect();
  return {g,nodes,t0:t,base:m, root:STRUCK[src]?sample(src,m)[1]:null};
}
function endVoice(v,rel,now){ const t=now?AC.currentTime:Math.max(AC.currentTime,v.t0+.09); // a quick tap still sounds
  const p=v.g.gain; if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const x=p.value; p.cancelScheduledValues(t); p.setValueAtTime(x,t); } v.g.gain.setTargetAtTime(0,t,rel/4); v.nodes.forEach(n=>n.stop(t+rel*1.8+.05)); }
function soundOn(n,vel){ recent=recent.filter(r=>r.n!=n).slice(-9); recent.push({n,vel,at:performance.now()}); if(AC.state!=='running') AC.resume(); soundOff(n,true); held.add(n);
  const m=Math.max(12,Math.min(120,n+P.trans)), vs=[voice(P.src,m,vel,.42)]; if(P.src2) vs.push(voice(P.src2,m,vel,.22));
  voices.delete(n); voices.set(n,vs);
  if(voices.size>40){ const k=voices.keys().next().value; held.delete(k); soundOff(k,true); } }
function soundOff(n,now){ held.delete(n); const vs=voices.get(n); if(!vs||(pedal&&!now)) return; voices.delete(n); vs.forEach(v=>endVoice(v,now?.04:Math.max(.05,P.rel),now)); }
function setPedal(d){ pedal=d; if(!d) for(const n of [...voices.keys()]) if(!held.has(n)) soundOff(n); }
function setBend(c){ bend=c; for(const vs of voices.values()) for(const v of vs) v.nodes.forEach(n=>n.detune.setTargetAtTime((n.base??(v.base-v.root)*100)+c,AC.currentTime,.01)); }
function panic(){ pedal=false; for(const n of [...voices.keys()]) soundOff(n,true); }

// Add ?debug to the address to see what the sound is doing on a device.
if(location.search.includes('debug')) addEventListener('load',()=>{ const d=document.createElement('pre'); d.style.cssText='position:fixed;left:6px;top:6px;z-index:99;background:#000;color:#7f7;font:12px monospace;padding:8px;margin:0;pointer-events:none;white-space:pre-wrap;max-width:80vw'; document.body.append(d); let an, on, peak=0, errs=''; addEventListener('error',e=>errs+=e.message+'\n');
  setInterval(()=>{ if(on!==AC){ on=AC; an=AC.createAnalyser(); comp.connect(an); } const f=new Float32Array(an.fftSize); an.getFloatTimeDomainData(f); let p=0; for(const x of f) p=x!==x?NaN:Math.max(p,Math.abs(x)); peak=Math.max(p,peak*.97)||p; d.id='dbg';
    d.textContent=`build 5\nstate ${AC.state}  time ${AC.currentTime.toFixed(1)}\nlevel ${peak.toFixed(3)}  volume ${VOL}\nrate ${SR}  session ${navigator.audioSession?navigator.audioSession.type+' '+navigator.audioSession.state:'none'}\nsilent clip ${silent?(silent.paused?'paused':'playing'):'none'}  ios ${IOS}\n${errs}`; },80); });
