// Backing tracks: loads a song's recording and plays it on the same clock as the chords, at any speed without changing pitch.
const Track=(()=>{
let name='', buf=null, slow={}, src=null, gain=null;
const url=f=>(WEB?'../audio/':'/audio/')+encodeURIComponent(f);
async function load(f){ if(name==f&&buf) return; name=''; buf=null; slow={}; const r=await fetch(url(f)); if(!r.ok) throw r.status; const a=await r.arrayBuffer(); buf=await new Promise((ok,no)=>AC.decodeAudioData(a,ok,no)); name=f; }
// WSOLA time-stretch: overlaps short slices, each nudged to line up with the one before.
function stretch(b,rate){ const N=4096,H=N/2,S=512,L=b.length,x=new Float32Array(L); for(let c=0;c<b.numberOfChannels;c++){ const d=b.getChannelData(c); for(let i=0;i<L;i++) x[i]+=d[i]/b.numberOfChannels; }
  const n=Math.floor(L/rate), o=AC.createBuffer(1,n,b.sampleRate), y=o.getChannelData(0), w=new Float32Array(N); for(let i=0;i<N;i++) w[i]=.5-.5*Math.cos(2*Math.PI*i/N);
  let prev=0; for(let k=0;k*H<n;k++){ const want=Math.round(k*H*rate); let p=want; if(k){ const t=prev+H; let best=-1e9; for(let d=-S;d<=S;d+=8){ const q=want+d; if(q<0||q+H>=L||t+H>=L) continue; let s=0,e=1e-6; for(let i=0;i<H;i+=8){ s+=x[t+i]*x[q+i]; e+=x[q+i]*x[q+i]; } s/=Math.sqrt(e); if(s>best){best=s;p=q;} } }
    for(let i=0;i<N&&k*H+i<n&&p+i<L;i++) y[k*H+i]+=x[p+i]*(k||i>H?w[i]:1); prev=p; }
  return o; }
// Starts at "from" seconds into the recording, at audio-clock time "at".
function play(at,from,rate){ stop(); const key=rate.toFixed(2), b=rate==1?buf:slow[key]||(slow={[key]:stretch(buf,rate)})[key]; gain=AC.createGain(); vol(); gain.connect(AC.destination); src=AC.createBufferSource(); src.buffer=b; src.connect(gain); const t=Math.max(at,AC.currentTime+.03); src.start(t,(from+(t-at)*rate)/rate); }
function prepare(rate){ if(rate!=1&&!slow[rate.toFixed(2)]) slow={[rate.toFixed(2)]:stretch(buf,rate)}; }
function vol(){ if(gain) gain.gain.value=VOL*VOL*.9; }
function stop(){ if(src){ try{ src.stop(); }catch{} src.disconnect(); src=null; } }
return {load,play,prepare,stop,vol,stretch,get buf(){return buf}};
})();
