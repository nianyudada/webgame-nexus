// 古风宫廷拟声 Web Audio 引擎（宣纸翻页 / 玉玺落印 / 堂鼓双击 / 玉磬泛音 / 惊堂警锣）
// 采用物理噪声建模 + 多阶谐波/非谐波泛音 + 木构殿堂微回响，摒弃单一电子波形感

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let masterInput: GainNode | null = null;

function ensureAudioGraph(): { ctx: AudioContext; bus: GainNode; noise: AudioBuffer } | null {
  if (typeof window === 'undefined') return null;

  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }

  if (!noiseBuffer) {
    const sampleRate = audioCtx.sampleRate;
    const length = Math.floor(sampleRate * 1.0);
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // 略带暖色调的粉红倾向噪声，更贴近纸张/木案/鼓皮质感
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.55) * 0.65));
    }
    noiseBuffer = buffer;
  }

  if (!masterInput) {
    const input = audioCtx.createGain();
    input.gain.value = 0.95;

    // 柔和低通滤除刺耳高频毛刺，模拟木构宫殿温润声场
    const toneFilter = audioCtx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 6400;
    toneFilter.Q.value = 0.6;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    // 殿堂早期微反射（双抽头短延迟 + 暖滤波），赋予自然空间感
    const dryGain = audioCtx.createGain();
    dryGain.gain.value = 0.88;

    const tap1 = audioCtx.createDelay(0.2);
    tap1.delayTime.value = 0.036;
    const tap1Gain = audioCtx.createGain();
    tap1Gain.gain.value = 0.16;

    const tap2 = audioCtx.createDelay(0.2);
    tap2.delayTime.value = 0.074;
    const tap2Gain = audioCtx.createGain();
    tap2Gain.gain.value = 0.09;

    const hallLP = audioCtx.createBiquadFilter();
    hallLP.type = 'lowpass';
    hallLP.frequency.value = 2100;

    input.connect(toneFilter);
    toneFilter.connect(dryGain);
    dryGain.connect(compressor);

    toneFilter.connect(tap1);
    tap1.connect(hallLP);
    tap1.connect(tap2);
    tap2.connect(tap2Gain);
    tap2Gain.connect(hallLP);
    hallLP.connect(tap1Gain);
    tap1Gain.connect(compressor);

    compressor.connect(audioCtx.destination);
    masterInput = input;
  }

  return { ctx: audioCtx, bus: masterInput, noise: noiseBuffer };
}

function playFilteredNoise(
  ctx: AudioContext,
  bus: GainNode,
  noise: AudioBuffer,
  start: number,
  duration: number,
  opts: {
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    peakGain: number;
    attack?: number;
    offset?: number;
  }
) {
  const src = ctx.createBufferSource();
  src.buffer = noise;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(opts.freqStart, start);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), start + duration);
  }
  filter.Q.value = opts.q ?? 1.2;

  const env = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.008, duration * 0.45);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(opts.peakGain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(bus);

  const randomOffset = opts.offset ?? Math.random() * 0.4;
  src.start(start, randomOffset, duration + 0.02);
  src.stop(start + duration + 0.03);
}

function playPartial(
  ctx: AudioContext,
  bus: GainNode,
  start: number,
  duration: number,
  opts: {
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    pitchTime?: number;
    peakGain: number;
    attack?: number;
  }
) {
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, start);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(28, opts.freqEnd),
      start + (opts.pitchTime ?? duration)
    );
  }

  const env = ctx.createGain();
  const attack = opts.attack ?? 0.004;
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(opts.peakGain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(env);
  env.connect(bus);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * 1. 宣纸翻页 / 展折声（纯纸张摩擦与轻折声，无任何电子音高）
 */
function triggerPageSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 主纸面拂过声（带通扫频模拟宣纸摩擦纤维感）
  playFilteredNoise(ctx, bus, noise, now, 0.13, {
    filterType: 'bandpass',
    freqStart: 1550,
    freqEnd: 3100,
    q: 1.35,
    peakGain: 0.44,
    attack: 0.018,
  });
  // 纸角轻翻脆响
  playFilteredNoise(ctx, bus, noise, now + 0.032, 0.055, {
    filterType: 'highpass',
    freqStart: 2700,
    freqEnd: 2100,
    q: 0.8,
    peakGain: 0.2,
    attack: 0.006,
  });
  // 折页轻落木案微响
  playFilteredNoise(ctx, bus, noise, now + 0.068, 0.042, {
    filterType: 'bandpass',
    freqStart: 560,
    freqEnd: 320,
    q: 1.8,
    peakGain: 0.14,
    attack: 0.004,
  });
}

/**
 * 2. 玉玺朱批落印声（温润玉石触纸 + 楠木案几沉稳木腔共振 + 轻揭印泥）
 */
function triggerSealSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 印底压案的瞬间顿挫噪音
  playFilteredNoise(ctx, bus, noise, now, 0.045, {
    filterType: 'bandpass',
    freqStart: 920,
    freqEnd: 460,
    q: 1.2,
    peakGain: 0.48,
    attack: 0.002,
  });
  // 玉石清脆微叩（极短高频质感）
  playFilteredNoise(ctx, bus, noise, now, 0.024, {
    filterType: 'bandpass',
    freqStart: 2550,
    freqEnd: 1900,
    q: 3.4,
    peakGain: 0.18,
    attack: 0.001,
  });
  // 实木案几双模态低中频共振（笔记本扬声器清晰可闻）
  playPartial(ctx, bus, now, 0.135, {
    type: 'triangle',
    freqStart: 215,
    freqEnd: 128,
    pitchTime: 0.032,
    peakGain: 0.36,
    attack: 0.002,
  });
  playPartial(ctx, bus, now, 0.085, {
    type: 'sine',
    freqStart: 355,
    freqEnd: 235,
    pitchTime: 0.025,
    peakGain: 0.2,
    attack: 0.002,
  });
  // 抬印离纸时的极轻微印泥粘纸声
  playFilteredNoise(ctx, bus, noise, now + 0.095, 0.048, {
    filterType: 'bandpass',
    freqStart: 1350,
    freqEnd: 2100,
    q: 1.8,
    peakGain: 0.12,
    attack: 0.012,
  });
}

/**
 * 3. 宫廷堂鼓 / 军令战鼓（前轻后重双槌鼓点：“咚—冬！”，鼓皮张力下坠 + 木腔回荡）
 */
function strikeSingleDrum(
  ctx: AudioContext,
  bus: GainNode,
  noise: AudioBuffer,
  t: number,
  strength: number
) {
  // 鼓槌击皮瞬态
  playFilteredNoise(ctx, bus, noise, t, 0.055, {
    filterType: 'bandpass',
    freqStart: 760,
    freqEnd: 380,
    q: 1.1,
    peakGain: 0.52 * strength,
    attack: 0.002,
  });
  playFilteredNoise(ctx, bus, noise, t, 0.022, {
    filterType: 'highpass',
    freqStart: 1850,
    q: 0.9,
    peakGain: 0.2 * strength,
    attack: 0.001,
  });
  // 鼓皮主震动（由绷紧迅速回落至沉稳鼓腹基频）
  playPartial(ctx, bus, t, 0.42 * (0.7 + 0.3 * strength), {
    type: 'sine',
    freqStart: 188,
    freqEnd: 92,
    pitchTime: 0.095,
    peakGain: 0.48 * strength,
    attack: 0.003,
  });
  // 鼓面二阶泛音（保证普通外放饱满有力）
  playPartial(ctx, bus, t, 0.24, {
    type: 'triangle',
    freqStart: 308,
    freqEnd: 182,
    pitchTime: 0.068,
    peakGain: 0.24 * strength,
    attack: 0.003,
  });
  // 木质鼓腔暖共振
  playPartial(ctx, bus, t, 0.32, {
    type: 'sine',
    freqStart: 136,
    freqEnd: 112,
    pitchTime: 0.26,
    peakGain: 0.22 * strength,
    attack: 0.008,
  });
}

function triggerDrumSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 轻起引槌 + 沉稳主击
  strikeSingleDrum(ctx, bus, noise, now, 0.42);
  strikeSingleDrum(ctx, bus, noise, now + 0.092, 1.0);
}

/**
 * 4. 宫廷玉磬 / 古琴五声泛音（宫-徵五度 D5 -> A5，木槌轻叩 + 玉石清越泛音列）
 */
function strikeJadeChime(
  ctx: AudioContext,
  bus: GainNode,
  noise: AudioBuffer,
  t: number,
  fundamental: number,
  strength: number
) {
  // 包毡木槌轻触玉磬瞬态
  playFilteredNoise(ctx, bus, noise, t, 0.018, {
    filterType: 'bandpass',
    freqStart: fundamental * 3.8,
    freqEnd: fundamental * 2.2,
    q: 2.8,
    peakGain: 0.14 * strength,
    attack: 0.001,
  });

  // 玉磬/编钟自然泛音列（高频快衰、基音悠扬）
  const partials: Array<{ ratio: number; gain: number; decay: number }> = [
    { ratio: 1.0, gain: 0.24, decay: 0.72 },
    { ratio: 2.0, gain: 0.09, decay: 0.34 },
    { ratio: 2.756, gain: 0.055, decay: 0.19 }, // 玉石/编钟特征非整数泛音
    { ratio: 3.98, gain: 0.025, decay: 0.11 },
  ];

  partials.forEach((p) => {
    playPartial(ctx, bus, t, p.decay, {
      type: 'sine',
      freqStart: fundamental * p.ratio,
      peakGain: p.gain * strength,
      attack: 0.004,
    });
  });
}

function triggerChimeSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 传统五声宫徵和鸣：D5 (587.33Hz) -> A5 (880Hz) + 远泛音 D6
  strikeJadeChime(ctx, bus, noise, now, 587.33, 0.92);
  strikeJadeChime(ctx, bus, noise, now + 0.115, 880.0, 0.85);
  strikeJadeChime(ctx, bus, noise, now + 0.23, 1174.66, 0.38);
}

/**
 * 5. 惊堂木急拍 + 铜钲警锣（肃穆朝堂警示音，用于处分官员或重大危急朝报）
 */
function triggerAlertSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 惊堂木脆响拍案
  playFilteredNoise(ctx, bus, noise, now, 0.038, {
    filterType: 'bandpass',
    freqStart: 1550,
    freqEnd: 920,
    q: 1.4,
    peakGain: 0.5,
    attack: 0.001,
  });
  playFilteredNoise(ctx, bus, noise, now, 0.024, {
    filterType: 'bandpass',
    freqStart: 3100,
    freqEnd: 2100,
    q: 2.2,
    peakGain: 0.24,
    attack: 0.001,
  });
  playPartial(ctx, bus, now, 0.09, {
    type: 'triangle',
    freqStart: 480,
    freqEnd: 340,
    pitchTime: 0.04,
    peakGain: 0.26,
    attack: 0.001,
  });

  // 沉肃青铜警锣泛音群（微失谐金属震颤）
  const gongStart = now + 0.025;
  const gongPartials: Array<{ freq: number; gain: number; decay: number }> = [
    { freq: 246.9, gain: 0.22, decay: 0.62 },
    { freq: 249.6, gain: 0.16, decay: 0.56 }, // 2.7Hz 自然铜鸣拍频
    { freq: 369.0, gain: 0.13, decay: 0.42 },
    { freq: 528.0, gain: 0.09, decay: 0.28 },
    { freq: 716.0, gain: 0.05, decay: 0.16 },
  ];
  gongPartials.forEach((p) => {
    playPartial(ctx, bus, gongStart, p.decay, {
      type: 'sine',
      freqStart: p.freq,
      freqEnd: p.freq * 0.985,
      pitchTime: p.decay,
      peakGain: p.gain,
      attack: 0.012,
    });
  });
}

export type SoundKind = 'seal' | 'page' | 'drum' | 'chime' | 'alert';

function dispatchSound(kind: SoundKind, ctx: AudioContext, bus: GainNode, noise: AudioBuffer) {
  const now = ctx.currentTime + 0.005;
  if (kind === 'page') {
    triggerPageSound(ctx, bus, noise, now);
  } else if (kind === 'seal') {
    triggerSealSound(ctx, bus, noise, now);
  } else if (kind === 'drum') {
    triggerDrumSound(ctx, bus, noise, now);
  } else if (kind === 'chime') {
    triggerChimeSound(ctx, bus, noise, now);
  } else {
    triggerAlertSound(ctx, bus, noise, now);
  }
}

export function playSound(kind: SoundKind, muted: boolean): void {
  if (muted) return;
  const graph = ensureAudioGraph();
  if (!graph) return;

  const { ctx, bus, noise } = graph;
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        dispatchSound(kind, ctx, bus, noise);
      })
      .catch(() => {});
  } else {
    dispatchSound(kind, ctx, bus, noise);
  }
}
