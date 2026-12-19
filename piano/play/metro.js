// Metronome sounds and drum patterns, taken from metronome.gwstudio.com.au so both apps sound the same.
const Metro=(function(){
  var ctx, buffers=null, out;
  function attach(){ if(ctx!==AC){ ctx=AC; out=ctx.createGain(); out.connect(ctx.destination); } out.gain.value=VOL*VOL; }
  attach();
  function buildBuffers() {
    var sr = ctx.sampleRate, seed = 12345;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }
    function make(len, fn) {
      var n = Math.floor(sr * len), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), pk = 1e-6, i;
      for (i = 0; i < n; i++) d[i] = fn(i / sr);
      for (i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
      for (i = 0; i < n; i++) d[i] = d[i] / pk * 0.9;
      return buf;
    }
    var TAU = Math.PI * 2, prev = 0, y = 0;
    buffers = {};
    buffers.click = make(0.04, function (t) { return (Math.sin(TAU * 2400 * t) * 0.85 + rnd() * 0.15) * Math.exp(-t * 200); });
    buffers.wood = make(0.14, function (t) {
      return (Math.sin(TAU * 880 * t) + 0.5 * Math.sin(TAU * 2230 * t) * Math.exp(-t * 90)) * Math.exp(-t * 55);
    });
    buffers.rim = make(0.10, function (t) {
      var nz = rnd(), hp = nz - prev; prev = nz;
      return (hp * 0.8 * Math.exp(-t * 130)) + Math.sin(TAU * 1700 * t) * Math.exp(-t * 80);
    });
    buffers.cowbell = make(0.40, function (t) {
      var s = (Math.sin(TAU * 587 * t) >= 0 ? 1 : -1) + (Math.sin(TAU * 845 * t) >= 0 ? 1 : -1);
      y += (s - y) * 0.35;                          // one-pole low-pass softens the square waves
      return y * Math.exp(-t * 14);
    });
    prev = 0;
    buffers.hat = make(0.10, function (t) {
      var nz = rnd(), hp = nz - prev; prev = nz;
      return hp * Math.exp(-t * 60);
    });
    var ph = 0, sp = 0;
    buffers.kick = make(0.32, function (t) {
      ph += TAU * (45 + 110 * Math.exp(-t * 30)) / sr;           // pitch drops from about 155 Hz to 45 Hz
      return Math.sin(ph) * Math.exp(-t * 9) + rnd() * 0.25 * Math.exp(-t * 400);
    });
    buffers.snare = make(0.24, function (t) {
      var nz = rnd(), bright = nz - sp * 0.6; sp = nz;
      return Math.sin(TAU * 185 * t) * Math.exp(-t * 28) * 0.55 + bright * Math.exp(-t * 20);
    });
    // Jazz brush kit. Everything is filtered noise with soft attacks and no hard edges, so it sits back
    // and can play for a long time without tiring the ear.
    function svf() {                                              // state-variable filter, band-pass output
      var lo = 0, bp = 0;
      return function (x, fc, damp) {
        var f = 2 * Math.sin(Math.PI * Math.min(fc, sr / 6) / sr);
        lo += f * bp; var hi = x - lo - damp * bp; bp += f * hi;
        return bp;
      };
    }
    var ph2 = 0;
    buffers.bkick = make(0.45, function (t) {                    // feathered bass drum: felt, not heard
      ph2 += TAU * (50 + 18 * Math.exp(-t * 25)) / sr;
      return Math.sin(ph2) * (1 - Math.exp(-t * 110)) * Math.exp(-t * 7);
    });
    var tapF = svf(), tapL = 0;
    buffers.bsnare = make(0.5, function (t) {                    // brush tap on the snare: a soft "tsh" with a wire tail
      tapL += (rnd() - tapL) * 0.55;                              // take the fizz off the top
      var env = (1 - Math.exp(-t * 500)) * (Math.exp(-t * 32) + 0.22 * Math.exp(-t * 7));
      return tapF(tapL, 2300, 1.3) * env + Math.sin(TAU * 196 * t) * 0.06 * Math.exp(-t * 30);
    });
    var hatF = svf(), hatL = 0;
    buffers.bhat = make(0.22, function (t) {                     // the light in-between tap ("and" of the beat)
      hatL += (rnd() - hatL) * 0.6;
      return hatF(hatL, 2900, 1.4) * (1 - Math.exp(-t * 700)) * Math.exp(-t * 40);
    });
    var swF = svf(), swL = 0, grain = 0;
    buffers.bsweep = make(6, function (t) {                      // the left-hand sweep: a slow circle across the head
      swL += (rnd() - swL) * 0.5;
      grain += (rnd() - grain) * 0.004;                          // bristles catching the coating
      var fc = 1500 + 650 * Math.sin(TAU * 0.55 * t) + 250 * Math.sin(TAU * 1.7 * t);
      return swF(swL, fc, 1.6) * (1 + 3 * grain);
    });
    buffers.beep = make(0.14, function (t) {
      return Math.sin(TAU * 1000 * t) * Math.min(1, t / 0.004) * Math.exp(-t * 28);
    });
    for (var k in buffers) buffers[k].label = k;
  }
  function shot(name,time,gain,rate){ var s=ctx.createBufferSource(), g=ctx.createGain(); s.buffer=buffers[name]; s.playbackRate.value=rate||1; g.gain.value=gain; s.connect(g); g.connect(out); s.start(time); }
  function compound(num,den){ return den===8&&num%3===0&&num>=6; }
  function part(i,num,den){ if(compound(num,den)) return i%3!==0?'h':((i/3)%2===0?'k':'s'); if(num===3) return i===0?'k':'s'; return i%2===0?'k':'s'; }
  return { attach:attach,
    // One beat. "dur" is its length in seconds, used for the off-beat hi-hat.
    beat:function(time,i,num,den,sound,dur,countIn){ if(sound==='off'&&!countIn) return; if(!buffers) buildBuffers();
      if(countIn||(sound!=='drums'&&sound!=='brushes')) return shot(countIn&&!buffers[sound]?'click':sound,time,i===0?1:.8,i===0?1.3:1);
      var soft=sound==='brushes', p=soft?'b':'', G=soft?{k:.22,s:.7,h:.32}:{k:1,s:.9,h:.5}, N={k:'kick',s:'snare',h:'hat'}, q=part(i,num,den);
      shot(p+N[q],time,G[q]*(i===0?1:.8)); if(q!=='h'&&!soft) shot('hat',time,G.h*.8); if(!compound(num,den)) shot(p+'hat',time+dur/2,G.h*.8); } };
})();
