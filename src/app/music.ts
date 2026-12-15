/**
 * A small ProTracker (M.K.) player for the issues' modules (SPEC 10, R13, R23).
 * Paula-style: 4 channels panned L R R L, no interpolation, PAL clock.
 * Music starts only after a user gesture (browser autoplay rules).
 */
import type { Issue } from '../core/index.js';

const PAULA = 3546895;
const PERIODS = [
  856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453,
  428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226,
  214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120, 113,
];
const SINE = Array.from({ length: 32 }, (_, i) => Math.round(255 * Math.sin((i * Math.PI) / 32)));

interface Sample { data: Int8Array; length: number; finetune: number; volume: number; loopStart: number; loopLength: number }
interface Channel {
  sample: Sample | null; pos: number; period: number; volume: number;
  note: number; effect: number; param: number; target: number; portaSpeed: number;
  vibPos: number; vibSpeed: number; vibDepth: number; tremPos: number; tremSpeed: number; tremDepth: number;
  loopRow: number; loopCount: number; offsetMem: number; outPeriod: number; outVolume: number;
}

/** Replayer variants (SPEC 19.5): issue 1's NoiseTracker-style player treats every Exx as the filter; 1–4 have no BPM tempo. */
export interface PlayerOptions { noiseTracker?: boolean; speedOnly?: boolean; onFilter?: (on: boolean) => void }

class ModPlayer {
  opts: PlayerOptions = {};
  private samples: Sample[] = [];
  private order: number[] = [];
  private songLength = 0;
  private patterns: Uint8Array;
  private ch: Channel[] = [];
  private speed = 6; private tempo = 125; private tick = 0; private row = 0; private pos = 0;
  private breakRow = -1; private jumpPos = -1; private patternDelay = 0;
  private samplesPerTick = 0; private tickLeft = 0;

  constructor(private mod: Uint8Array, private rate: number) {
    const dv = new DataView(mod.buffer, mod.byteOffset, mod.byteLength);
    let off = 20;
    const heads: Omit<Sample, 'data'>[] = [];
    for (let i = 0; i < 31; i++, off += 30) {
      const ft = mod[off + 24]! & 15;
      heads.push({
        length: dv.getUint16(off + 22) * 2,
        finetune: ft > 7 ? ft - 16 : ft,
        volume: Math.min(64, mod[off + 25]!),
        loopStart: dv.getUint16(off + 26) * 2,
        loopLength: dv.getUint16(off + 28) * 2,
      });
    }
    this.songLength = mod[950]!;
    this.order = [...mod.subarray(952, 1080)];
    const npat = Math.max(...this.order) + 1;
    this.patterns = mod.subarray(1084, 1084 + npat * 1024);
    let sp = 1084 + npat * 1024;
    for (const h of heads) {
      const data = new Int8Array(mod.buffer, mod.byteOffset + Math.min(sp, mod.length), Math.max(0, Math.min(h.length, mod.length - sp)));
      this.samples.push({ ...h, data });
      sp += h.length;
    }
    for (let i = 0; i < 4; i++) this.ch.push({ sample: null, pos: 0, period: 0, volume: 0, note: 0, effect: 0, param: 0, target: 0, portaSpeed: 0, vibPos: 0, vibSpeed: 0, vibDepth: 0, tremPos: 0, tremSpeed: 0, tremDepth: 0, loopRow: 0, loopCount: 0, offsetMem: 0, outPeriod: 0, outVolume: 0 });
    this.setTempo(125);
  }

  private setTempo(t: number) { this.tempo = t; this.samplesPerTick = (this.rate * 2.5) / t; }

  private finetuned(period: number, ft: number): number {
    if (!ft) return period;
    const i = PERIODS.indexOf(period);
    return i < 0 ? period : Math.round(period * Math.pow(2, -ft / 96));
  }

  /** Note starts (with an instrument number) in the last fill, by channel and sample index (issues 3–4's colour flashes). */
  notes: { ch: number; at: number }[] = [];
  private fillAt = 0;

  private processRow(): void {
    const pat = this.order[this.pos] ?? 0;
    for (let c = 0; c < 4; c++) {
      const o = pat * 1024 + this.row * 16 + c * 4;
      const b = this.patterns.subarray(o, o + 4);
      const ch = this.ch[c]!;
      const sampleNo = (b[0]! & 0xf0) | (b[2]! >> 4);
      const period = ((b[0]! & 0x0f) << 8) | b[1]!;
      ch.effect = b[2]! & 0x0f;
      ch.param = b[3]!;
      if (sampleNo > 0 && this.samples[sampleNo - 1]) { ch.sample = this.samples[sampleNo - 1]!; ch.volume = ch.sample.volume; }
      if (sampleNo > 0 && this.notes.length < 256) this.notes.push({ ch: c, at: this.fillAt });
      const delayed = ch.effect === 0xe && ch.param >> 4 === 0xd;
      if (period && !delayed) {
        const p = ch.sample ? this.finetuned(period, ch.sample.finetune) : period;
        if (ch.effect === 3 || ch.effect === 5) ch.target = p;
        else { ch.period = p; ch.pos = 0; ch.vibPos = 0; if (ch.effect === 9) { if (ch.param) ch.offsetMem = ch.param * 256; ch.pos = ch.offsetMem; } }
        ch.note = p;
      }
      this.rowEffect(ch);
      ch.outPeriod = ch.period;
      ch.outVolume = ch.volume;
    }
  }

  private rowEffect(ch: Channel): void {
    const x = ch.param >> 4, y = ch.param & 15;
    switch (ch.effect) {
      case 3: if (ch.param) ch.portaSpeed = ch.param; break;
      case 4: if (x) ch.vibSpeed = x; if (y) ch.vibDepth = y; break;
      case 7: if (x) ch.tremSpeed = x; if (y) ch.tremDepth = y; break;
      case 0xb: this.jumpPos = ch.param; this.breakRow = Math.max(0, this.breakRow); break;
      case 0xc: ch.volume = Math.min(64, ch.param); break;
      case 0xd: this.breakRow = x * 10 + y; if (this.jumpPos < 0) this.jumpPos = this.pos + 1; break;
      case 0xf: if (ch.param === 0) break; if (ch.param < 32 || this.opts.speedOnly) this.speed = ch.param; else this.setTempo(ch.param); break;
      case 0xe:
        if (this.opts.noiseTracker) { this.opts.onFilter?.((ch.param & 1) === 0); break; }
        if (x === 0) { this.opts.onFilter?.(y === 0); break; }
        switch (x) {
          case 1: ch.period = Math.max(113, ch.period - y); break;
          case 2: ch.period = Math.min(856, ch.period + y); break;
          case 6: if (y === 0) ch.loopRow = this.row; else { if (ch.loopCount === 0) ch.loopCount = y; else ch.loopCount--; if (ch.loopCount) { this.breakRow = ch.loopRow; this.jumpPos = this.pos; } } break;
          case 0xa: ch.volume = Math.min(64, ch.volume + y); break;
          case 0xb: ch.volume = Math.max(0, ch.volume - y); break;
          case 0xe: this.patternDelay = y; break;
        }
        break;
    }
  }

  private tickEffects(): void {
    for (const ch of this.ch) {
      const x = ch.param >> 4, y = ch.param & 15;
      ch.outPeriod = ch.period;
      ch.outVolume = ch.volume;
      switch (ch.effect) {
        case 0: if (ch.param) { const n = [0, x, y][this.tick % 3]!; ch.outPeriod = ch.period * Math.pow(2, -n / 12); } break;
        case 1: ch.period = Math.max(113, ch.period - ch.param); ch.outPeriod = ch.period; break;
        case 2: ch.period = Math.min(856, ch.period + ch.param); ch.outPeriod = ch.period; break;
        case 3: case 5: this.porta(ch); if (ch.effect === 5) this.volSlide(ch, x, y); break;
        case 4: case 6: ch.outPeriod = ch.period + ((SINE[ch.vibPos & 31]! * ch.vibDepth) >> 7) * (ch.vibPos & 32 ? -1 : 1); ch.vibPos += ch.vibSpeed; if (ch.effect === 6) this.volSlide(ch, x, y); break;
        case 7: ch.outVolume = Math.max(0, Math.min(64, ch.volume + ((SINE[ch.tremPos & 31]! * ch.tremDepth) >> 6) * (ch.tremPos & 32 ? -1 : 1))); ch.tremPos += ch.tremSpeed; break;
        case 0xa: this.volSlide(ch, x, y); break;
        case 0xe:
          if (this.opts.noiseTracker) break;
          if (x === 9 && y && this.tick % y === 0) ch.pos = 0;
          if (x === 0xc && this.tick === y) ch.volume = 0;
          if (x === 0xd && this.tick === y && ch.note) { ch.period = ch.note; ch.pos = 0; }
          break;
      }
    }
  }

  private porta(ch: Channel) {
    if (!ch.target) return;
    if (ch.period < ch.target) ch.period = Math.min(ch.target, ch.period + ch.portaSpeed);
    else ch.period = Math.max(ch.target, ch.period - ch.portaSpeed);
    ch.outPeriod = ch.period;
  }
  private volSlide(ch: Channel, x: number, y: number) { ch.volume = Math.max(0, Math.min(64, ch.volume + (x ? x : -y))); ch.outVolume = ch.volume; }

  private nextTick(): void {
    if (this.tick === 0) this.processRow(); else this.tickEffects();
    if (++this.tick >= this.speed * (1 + this.patternDelay)) {
      this.tick = 0;
      this.patternDelay = 0;
      if (this.jumpPos >= 0) {
        this.pos = this.jumpPos;
        this.row = Math.max(0, this.breakRow);
        this.jumpPos = -1; this.breakRow = -1;
      } else if (++this.row >= 64) { this.row = 0; this.pos++; }
      if (this.pos >= this.songLength) this.pos = 0;
    }
  }

  fill(left: Float32Array, right: Float32Array): void {
    for (let i = 0; i < left.length; i++) {
      if (this.tickLeft <= 0) { this.fillAt = i; this.nextTick(); this.tickLeft += this.samplesPerTick; }
      this.tickLeft--;
      let l = 0, r = 0;
      for (let c = 0; c < 4; c++) {
        const ch = this.ch[c]!;
        const s = ch.sample;
        if (!s || !ch.outPeriod || s.length < 2) continue;
        let p = Math.floor(ch.pos);
        if (s.loopLength > 2 && p >= s.loopStart + s.loopLength) { ch.pos -= s.loopLength; p = Math.floor(ch.pos); }
        if (p >= s.length || p >= s.data.length) continue;
        const v = (s.data[p]! / 128) * (ch.outVolume / 64);
        if (c === 0 || c === 3) l += v; else r += v;
        ch.pos += PAULA / ch.outPeriod / this.rate;
      }
      left[i] = l * 0.4 + r * 0.15;
      right[i] = r * 0.4 + l * 0.15;
    }
  }
}

class Music {
  private ctx: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private player: ModPlayer | null = null;
  private started = false;

  /** Whether the user has interacted yet, so audio may start (browser autoplay rules). */
  get unlocked(): boolean { return this.started; }

  /** First user gesture: start tune 1, as the original plays music from the start. */
  unlock(issue: Issue): void {
    if (this.started) return;
    this.started = true;
    this.play(issue, 0);
  }

  /** A different issue was opened: its own first tune replaces the old one (SPEC R23). */
  switchIssue(issue: Issue): void {
    if (!this.started) return;
    this.play(issue, 0);
  }

  play(issue: Issue, n: number): void {
    const mod = issue.modules[n];
    if (!mod) return;
    this.ensure();
    const m = mod.load() as { bytes: Uint8Array; options?: PlayerOptions };
    this.player = new ModPlayer(m.bytes, this.ctx!.sampleRate);
    this.player.opts = { ...m.options, onFilter: (on) => this.setFilter(on) };
    this.playing = n;
    this.muted = false;
    void this.ctx!.resume();
  }

  /** Note starts, timed in AudioContext seconds, for listeners to drain (issues 3–4). */
  noteEvents: { ch: number; time: number }[] = [];
  /** Note starts that are now audible. */
  takeNotes(): number[] {
    const now = this.ctx?.currentTime ?? 0;
    const due: number[] = [];
    while (this.noteEvents.length && this.noteEvents[0]!.time <= now) due.push(this.noteEvents.shift()!.ch);
    return due;
  }

  /** Index of the module playing, or -1. */
  playing = -1;

  stop(): void { this.player = null; this.playing = -1; this.muted = false; }

  /** Sound on/off of issues 8–10 (gv8 0x2FE2): silences the channels; switching back on resumes the tune. */
  muted = false;
  toggleSound(): void { this.muted = !this.muted; }

  /** The site's mute button (independent of each issue's own sound controls). */
  private master: GainNode | null = null;
  masterMuted = false;
  setMasterMuted(m: boolean): void { this.masterMuted = m; if (this.master) this.master.gain.value = m ? 0 : 1; }

  /** The Amiga audio filter (issues 5–7, F): a ~3.3 kHz low-pass, off at start. */
  private lowpass: BiquadFilterNode | null = null;
  filterOn = false;
  toggleFilter(): void { this.setFilter(!this.filterOn); }
  setFilter(on: boolean): void {
    this.ensure();
    this.filterOn = on;
    this.lowpass!.frequency.value = on ? 3300 : 22000;
  }

  /** Plays a module given as bytes (issues 5–7, whose modules aren't GrapevineStuff blobs). */
  playBytes(mod: Uint8Array): void {
    this.ensure();
    this.player = new ModPlayer(mod, this.ctx!.sampleRate);
    this.playing = 0;
    this.muted = false;
    void this.ctx!.resume();
  }

  private ensure(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.node = this.ctx.createScriptProcessor(4096, 0, 2);
    this.node.onaudioprocess = (e) => {
      const l = e.outputBuffer.getChannelData(0);
      const r = e.outputBuffer.getChannelData(1);
      if (this.player && !this.muted) {
        this.player.fill(l, r);
        for (const n of this.player.notes) if (this.noteEvents.length < 1024) this.noteEvents.push({ ch: n.ch, time: e.playbackTime + n.at / this.ctx!.sampleRate });
        this.player.notes.length = 0;
      } else { l.fill(0); r.fill(0); }
    };
    this.lowpass = this.ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 22000;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.masterMuted ? 0 : 1;
    this.node.connect(this.lowpass);
    this.lowpass.connect(this.master);
    this.master.connect(this.ctx.destination);
  }
}

export const music = new Music();
