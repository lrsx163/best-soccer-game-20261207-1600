// Golden Boot sound: every effect is synthesised with WebAudio, no audio files.
// A soft crowd bed runs under the match and swells when the ball crosses the
// line; the Cup Edition adds a goal horn, parry thumps and a shootout sting.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdLevel = 0.05;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    startCrowd();
    return true;
  }

  function noiseBuffer(seconds) {
    const rate = ctx.sampleRate;
    const buf = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startCrowd() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = crowdLevel;
    src.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    src.start();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 1600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  function swellCrowd(peak, seconds) {
    if (!ctx || muted || !crowdGain) return;
    const now = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setValueAtTime(crowdLevel, now);
    crowdGain.gain.linearRampToValueAtTime(peak, now + 0.25);
    crowdGain.gain.exponentialRampToValueAtTime(Math.max(0.04, crowdLevel), now + seconds);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.7;
    },
    isMuted() {
      return muted;
    },
    kick(power) {
      noiseBurst(0.09, 0.25 + power * 0.4, 900 + power * 900);
      tone(120 + power * 60, 0.1, 'sine', 0.3, 55);
    },
    pass() {
      noiseBurst(0.06, 0.18, 1200);
    },
    through() {
      noiseBurst(0.08, 0.22, 1500);
      tone(520, 0.09, 'triangle', 0.12, 760);
    },
    curl() {
      // A soft whoosh as the bent shot leaves the boot.
      noiseBurst(0.16, 0.12, 2400);
      tone(740, 0.16, 'sine', 0.07, 980);
    },
    parry() {
      noiseBurst(0.12, 0.34, 650);
      tone(150, 0.14, 'triangle', 0.28, 70);
      swellCrowd(0.32, 1.4);
    },
    tackle() {
      noiseBurst(0.14, 0.3, 700);
      tone(90, 0.12, 'triangle', 0.25, 50);
    },
    bounce() {
      tone(180, 0.05, 'sine', 0.12, 120);
    },
    post() {
      tone(1240, 0.35, 'triangle', 0.25, 1180);
      tone(1860, 0.2, 'sine', 0.12, 1700);
    },
    whistle(long) {
      if (!ctx || muted) return;
      const dur = long ? 0.7 : 0.22;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.frequency.value = 38;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.03);
      gain.gain.setValueAtTime(0.16, ctx.currentTime + dur - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      lfo.start();
      osc.stop(ctx.currentTime + dur + 0.02);
      lfo.stop(ctx.currentTime + dur + 0.02);
    },
    horn() {
      // The Portside goal horn: a brassy two-tone blast over the roar.
      tone(196, 0.85, 'sawtooth', 0.16, 185);
      tone(294, 0.85, 'sawtooth', 0.1, 277);
      setTimeout(() => tone(392, 0.5, 'triangle', 0.12), 120);
    },
    goalCheer() {
      if (!ctx || muted) return;
      swellCrowd(0.5, 3.2);
      this.horn();
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.4, 'triangle', 0.18), i * 90);
      });
    },
    groan() {
      if (!ctx || muted) return;
      swellCrowd(0.3, 1.6);
      tone(220, 0.5, 'sawtooth', 0.05, 150);
    },
    tension() {
      // Shootout sting: a low pulse that hangs before the kick.
      tone(110, 0.5, 'sine', 0.2, 98);
      setTimeout(() => tone(165, 0.4, 'sine', 0.14, 147), 160);
    },
    setCrowd(level) {
      crowdLevel = level;
      if (crowdGain && ctx) {
        crowdGain.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
      }
    },
    uiClick() {
      tone(660, 0.07, 'triangle', 0.15, 880);
    },
    star() {
      tone(880, 0.12, 'sine', 0.16);
      setTimeout(() => tone(1318, 0.2, 'sine', 0.16), 80);
    },
  };
}
