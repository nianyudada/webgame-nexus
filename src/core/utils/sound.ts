// 古风宫廷拟声 Web Audio 引擎
// 7 类声源：檀木轻叩 / 宣纸翻页 / 朱笔落墨 / 玉玺落印 / 宫廷堂鼓 / 玉磬和鸣 / 惊堂警锣
// 采用物理噪声建模 + 多阶谐波/非谐波泛音 + 微幅自然音色扰动 + 木构殿堂早反射 + 防叠音冷却调度

export type SoundKind = 'wood' | 'page' | 'brush' | 'seal' | 'drum' | 'chime' | 'alert';

const VOLUME_PREF_KEY = 'yuheng_volume_pref';
const DEFAULT_VOLUME = 0.85;

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let masterInput: GainNode | null = null;
let masterVolumeGain: GainNode | null = null;

/** 模块级同步静音与音量，方便任意子组件直调 playSound(kind) 而无需层层透传 muted */
let globalSoundMuted = false;
let globalSoundVolume = readStoredVolume();

/** 各音效冷却时间（ms）与声学优先级（避免同一次点击触发重音叠加或失真） */
const SOUND_COOLDOWN_MS: Record<SoundKind, number> = {
  wood: 45,
  page: 65,
  brush: 75,
  seal: 90,
  drum: 110,
  chime: 110,
  alert: 120,
};

const SOUND_TIER: Record<SoundKind, 1 | 2 | 3> = {
  wood: 1,
  page: 2,
  brush: 2,
  seal: 3,
  drum: 3,
  chime: 3,
  alert: 3,
};

const lastPlayedByKind: Partial<Record<SoundKind, number>> = {};
let lastHighTierAt = 0;

function readStoredVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_VOLUME;
  try {
    const raw = window.localStorage.getItem(VOLUME_PREF_KEY);
    if (!raw) return DEFAULT_VOLUME;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_VOLUME;
    return Math.max(0.05, Math.min(1, parsed));
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function setSoundMuted(muted: boolean): void {
  globalSoundMuted = Boolean(muted);
}

export function isSoundMuted(): boolean {
  return globalSoundMuted;
}

export function getSoundVolume(): number {
  return globalSoundVolume;
}

export function setSoundVolume(volume: number): void {
  const clamped = Math.max(0.05, Math.min(1, Number.isFinite(volume) ? volume : DEFAULT_VOLUME));
  globalSoundVolume = clamped;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VOLUME_PREF_KEY, clamped.toFixed(2));
    }
  } catch {
    /* 隐私模式忽略 */
  }
  if (audioCtx && masterVolumeGain) {
    masterVolumeGain.gain.setTargetAtTime(clamped, audioCtx.currentTime, 0.015);
  }
}

/** 轻微物理扰动，避免连续点击听感机械 */
function jitter(base: number, ratio = 0.03): number {
  return base * (1 + (Math.random() * 2 - 1) * ratio);
}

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
    const length = Math.floor(sampleRate * 1.2);
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // 略带暖色调的粉红倾向噪声，贴近宣纸纤维、狼毫、木案与鼓皮质感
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
    input.gain.value = 0.94;

    // 柔和低通滤除刺耳高频毛刺，模拟木构宫殿温润声场
    const toneFilter = audioCtx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 6200;
    toneFilter.Q.value = 0.58;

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
    tap1Gain.gain.value = 0.15;

    const tap2 = audioCtx.createDelay(0.2);
    tap2.delayTime.value = 0.074;
    const tap2Gain = audioCtx.createGain();
    tap2Gain.gain.value = 0.085;

    const hallLP = audioCtx.createBiquadFilter();
    hallLP.type = 'lowpass';
    hallLP.frequency.value = 2050;

    const volGain = audioCtx.createGain();
    volGain.gain.value = globalSoundVolume;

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

    compressor.connect(volGain);
    volGain.connect(audioCtx.destination);

    masterInput = input;
    masterVolumeGain = volGain;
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
  filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), start);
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

  src.onended = () => {
    try {
      src.disconnect();
      filter.disconnect();
      env.disconnect();
    } catch {
      /* ignore */
    }
  };

  const maxOffset = Math.max(0, noise.duration - duration - 0.04);
  const randomOffset = opts.offset ?? Math.random() * Math.min(0.55, maxOffset);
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
  osc.frequency.setValueAtTime(Math.max(28, opts.freqStart), start);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(28, opts.freqEnd),
      start + (opts.pitchTime ?? duration)
    );
  }

  const env = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.004, duration * 0.45);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(opts.peakGain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(env);
  env.connect(bus);

  osc.onended = () => {
    try {
      osc.disconnect();
      env.disconnect();
    } catch {
      /* ignore */
    }
  };

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * 1. 檀木轻叩 / 象牙筹轻响（短促温润的木质触感，用于页签、面板切换、问对与轻量交互）
 */
function triggerWoodSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 极短促的触木瞬态
  playFilteredNoise(ctx, bus, noise, now, 0.024, {
    filterType: 'bandpass',
    freqStart: jitter(1680, 0.06),
    freqEnd: jitter(980, 0.06),
    q: 2.4,
    peakGain: 0.24,
    attack: 0.0015,
  });
  // 檀木主腔共振（温润短衰减）
  playPartial(ctx, bus, now, 0.052, {
    type: 'triangle',
    freqStart: jitter(610, 0.035),
    freqEnd: jitter(520, 0.035),
    pitchTime: 0.024,
    peakGain: 0.17,
    attack: 0.0015,
  });
  // 二阶清脆木韵泛音
  playPartial(ctx, bus, now, 0.032, {
    type: 'sine',
    freqStart: jitter(1320, 0.04),
    freqEnd: jitter(1140, 0.04),
    pitchTime: 0.018,
    peakGain: 0.075,
    attack: 0.001,
  });
}

/**
 * 2. 宣纸翻页 / 展折声（纯纸张摩擦与轻折声，无任何电子音高）
 */
function triggerPageSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 主纸面拂过声（带通扫频模拟宣纸纤维摩擦）
  playFilteredNoise(ctx, bus, noise, now, 0.12, {
    filterType: 'bandpass',
    freqStart: jitter(1580, 0.06),
    freqEnd: jitter(3050, 0.06),
    q: 1.35,
    peakGain: 0.4,
    attack: 0.016,
  });
  // 纸角轻翻脆响
  playFilteredNoise(ctx, bus, noise, now + 0.028, 0.05, {
    filterType: 'highpass',
    freqStart: jitter(2680, 0.05),
    freqEnd: jitter(2080, 0.05),
    q: 0.85,
    peakGain: 0.17,
    attack: 0.005,
  });
  // 折页轻落木案微响
  playFilteredNoise(ctx, bus, noise, now + 0.064, 0.04, {
    filterType: 'bandpass',
    freqStart: jitter(540, 0.06),
    freqEnd: jitter(310, 0.06),
    q: 1.8,
    peakGain: 0.13,
    attack: 0.004,
  });
}

/**
 * 3. 朱笔落墨 / 提笔勾阅（狼毫扫过熟宣的绵密沙沙声 + 笔尖微点，用于备忘、勾阅条陈与写档）
 */
function triggerBrushSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 笔锋初落轻点
  playFilteredNoise(ctx, bus, noise, now, 0.022, {
    filterType: 'bandpass',
    freqStart: jitter(1380, 0.05),
    freqEnd: jitter(960, 0.05),
    q: 2.2,
    peakGain: 0.16,
    attack: 0.003,
  });
  // 狼毫行笔拂纸（柔和下行扫频，温润绵长）
  playFilteredNoise(ctx, bus, noise, now + 0.012, 0.105, {
    filterType: 'bandpass',
    freqStart: jitter(2250, 0.06),
    freqEnd: jitter(920, 0.06),
    q: 1.15,
    peakGain: 0.34,
    attack: 0.018,
  });
  // 收锋轻提纸纹微响
  playFilteredNoise(ctx, bus, noise, now + 0.088, 0.036, {
    filterType: 'bandpass',
    freqStart: jitter(1850, 0.05),
    freqEnd: jitter(2450, 0.05),
    q: 1.6,
    peakGain: 0.12,
    attack: 0.006,
  });
}

/**
 * 4. 玉玺朱批落印声（温润玉石触纸 + 楠木案几沉稳木腔共振 + 轻揭印泥）
 */
function triggerSealSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 印底压案的瞬间顿挫噪音
  playFilteredNoise(ctx, bus, noise, now, 0.044, {
    filterType: 'bandpass',
    freqStart: jitter(900, 0.05),
    freqEnd: jitter(450, 0.05),
    q: 1.25,
    peakGain: 0.46,
    attack: 0.002,
  });
  // 玉石清脆微叩（极短高频质感）
  playFilteredNoise(ctx, bus, noise, now, 0.022, {
    filterType: 'bandpass',
    freqStart: jitter(2520, 0.05),
    freqEnd: jitter(1880, 0.05),
    q: 3.4,
    peakGain: 0.17,
    attack: 0.001,
  });
  // 实木案几双模态低中频共振（普通外放清晰饱满）
  playPartial(ctx, bus, now, 0.14, {
    type: 'triangle',
    freqStart: jitter(208, 0.03),
    freqEnd: jitter(122, 0.03),
    pitchTime: 0.034,
    peakGain: 0.36,
    attack: 0.002,
  });
  playPartial(ctx, bus, now, 0.085, {
    type: 'sine',
    freqStart: jitter(348, 0.03),
    freqEnd: jitter(228, 0.03),
    pitchTime: 0.025,
    peakGain: 0.19,
    attack: 0.002,
  });
  // 抬印离纸时的极轻微印泥粘纸声
  playFilteredNoise(ctx, bus, noise, now + 0.094, 0.046, {
    filterType: 'bandpass',
    freqStart: jitter(1360, 0.05),
    freqEnd: jitter(2080, 0.05),
    q: 1.8,
    peakGain: 0.11,
    attack: 0.012,
  });
}

/**
 * 5. 宫廷堂鼓 / 军令战鼓（前轻后重双槌鼓点：“咚—冬！”，鼓皮张力下坠 + 木腔回荡）
 */
function strikeSingleDrum(
  ctx: AudioContext,
  bus: GainNode,
  noise: AudioBuffer,
  t: number,
  strength: number
) {
  // 鼓槌击皮瞬态
  playFilteredNoise(ctx, bus, noise, t, 0.054, {
    filterType: 'bandpass',
    freqStart: jitter(750, 0.04),
    freqEnd: jitter(370, 0.04),
    q: 1.1,
    peakGain: 0.5 * strength,
    attack: 0.002,
  });
  playFilteredNoise(ctx, bus, noise, t, 0.02, {
    filterType: 'highpass',
    freqStart: 1850,
    q: 0.9,
    peakGain: 0.18 * strength,
    attack: 0.001,
  });
  // 鼓皮主震动（由绷紧迅速回落至沉稳鼓腹基频）
  playPartial(ctx, bus, t, 0.42 * (0.7 + 0.3 * strength), {
    type: 'sine',
    freqStart: jitter(186, 0.02),
    freqEnd: jitter(90, 0.02),
    pitchTime: 0.095,
    peakGain: 0.47 * strength,
    attack: 0.003,
  });
  // 鼓面二阶泛音（保证笔记本与手机外放饱满有力）
  playPartial(ctx, bus, t, 0.24, {
    type: 'triangle',
    freqStart: jitter(304, 0.02),
    freqEnd: jitter(178, 0.02),
    pitchTime: 0.068,
    peakGain: 0.23 * strength,
    attack: 0.003,
  });
  // 木质鼓腔暖共振
  playPartial(ctx, bus, t, 0.33, {
    type: 'sine',
    freqStart: 134,
    freqEnd: 110,
    pitchTime: 0.26,
    peakGain: 0.21 * strength,
    attack: 0.008,
  });
}

function triggerDrumSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 轻起引槌 + 沉稳主击
  strikeSingleDrum(ctx, bus, noise, now, 0.42);
  strikeSingleDrum(ctx, bus, noise, now + 0.092, 1.0);
}

/**
 * 6. 宫廷玉磬 / 古琴五声泛音（宫-徵五度 D5 -> A5 -> D6，木槌轻叩 + 玉石清越泛音与微拍频）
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
    peakGain: 0.13 * strength,
    attack: 0.001,
  });

  // 玉磬/编钟自然泛音列（含轻微双音拍频，令玉声清润悠远）
  const partials: Array<{ ratio: number; detuneHz?: number; gain: number; decay: number }> = [
    { ratio: 1.0, gain: 0.21, decay: 0.76 },
    { ratio: 1.0, detuneHz: 0.85, gain: 0.075, decay: 0.68 },
    { ratio: 2.0, gain: 0.085, decay: 0.35 },
    { ratio: 2.756, gain: 0.052, decay: 0.2 }, // 玉石/编钟特征非整数泛音
    { ratio: 3.98, gain: 0.022, decay: 0.11 },
  ];

  partials.forEach((p) => {
    playPartial(ctx, bus, t, p.decay, {
      type: 'sine',
      freqStart: fundamental * p.ratio + (p.detuneHz ?? 0),
      peakGain: p.gain * strength,
      attack: 0.004,
    });
  });
}

function triggerChimeSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 传统五声宫徵和鸣：D5 (587.33Hz) -> A5 (880Hz) -> 远泛音 D6 (1174.66Hz)
  strikeJadeChime(ctx, bus, noise, now, 587.33, 0.9);
  strikeJadeChime(ctx, bus, noise, now + 0.115, 880.0, 0.84);
  strikeJadeChime(ctx, bus, noise, now + 0.23, 1174.66, 0.36);
}

/**
 * 7. 惊堂木急拍 + 铜钲警锣（肃穆朝堂警示音，用于弹劾重刑、处分官员或危急朝报）
 */
function triggerAlertSound(ctx: AudioContext, bus: GainNode, noise: AudioBuffer, now: number) {
  // 惊堂木脆响拍案
  playFilteredNoise(ctx, bus, noise, now, 0.036, {
    filterType: 'bandpass',
    freqStart: jitter(1540, 0.04),
    freqEnd: jitter(900, 0.04),
    q: 1.45,
    peakGain: 0.48,
    attack: 0.001,
  });
  playFilteredNoise(ctx, bus, noise, now, 0.022, {
    filterType: 'bandpass',
    freqStart: jitter(3050, 0.04),
    freqEnd: jitter(2050, 0.04),
    q: 2.2,
    peakGain: 0.22,
    attack: 0.001,
  });
  playPartial(ctx, bus, now, 0.088, {
    type: 'triangle',
    freqStart: jitter(475, 0.03),
    freqEnd: jitter(335, 0.03),
    pitchTime: 0.04,
    peakGain: 0.25,
    attack: 0.001,
  });

  // 沉肃青铜警锣泛音群（含沉厚铜腹底音与 2.7Hz 铜鸣拍频）
  const gongStart = now + 0.025;
  const gongPartials: Array<{ freq: number; gain: number; decay: number }> = [
    { freq: 185.0, gain: 0.16, decay: 0.68 },
    { freq: 246.9, gain: 0.21, decay: 0.62 },
    { freq: 249.6, gain: 0.15, decay: 0.56 }, // 2.7Hz 自然铜鸣拍频
    { freq: 369.0, gain: 0.12, decay: 0.42 },
    { freq: 528.0, gain: 0.08, decay: 0.28 },
    { freq: 716.0, gain: 0.042, decay: 0.16 },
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

function dispatchSound(kind: SoundKind, ctx: AudioContext, bus: GainNode, noise: AudioBuffer) {
  const now = ctx.currentTime + 0.005;
  switch (kind) {
    case 'wood':
      triggerWoodSound(ctx, bus, noise, now);
      break;
    case 'page':
      triggerPageSound(ctx, bus, noise, now);
      break;
    case 'brush':
      triggerBrushSound(ctx, bus, noise, now);
      break;
    case 'seal':
      triggerSealSound(ctx, bus, noise, now);
      break;
    case 'drum':
      triggerDrumSound(ctx, bus, noise, now);
      break;
    case 'chime':
      triggerChimeSound(ctx, bus, noise, now);
      break;
    case 'alert':
    default:
      triggerAlertSound(ctx, bus, noise, now);
      break;
  }
}

/**
 * 播放古风拟声音效。
 * - 省略 `muted` 时自动读取全局同步的静音状态；显式传入 `false` 可强制试听。
 * - 内置同类冷却与高优先级压制，防止连续触发或复合操作叠加刺耳叠音。
 */
export function playSound(kind: SoundKind, muted?: boolean): void {
  const effectiveMuted = muted ?? globalSoundMuted;
  if (effectiveMuted) return;

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const tier = SOUND_TIER[kind];
  const lastSame = lastPlayedByKind[kind] ?? -Infinity;
  if (nowMs - lastSame < SOUND_COOLDOWN_MS[kind]) return;
  if (tier === 1 && nowMs - lastHighTierAt < 100) return;

  lastPlayedByKind[kind] = nowMs;
  if (tier === 3) {
    lastHighTierAt = nowMs;
  }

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
