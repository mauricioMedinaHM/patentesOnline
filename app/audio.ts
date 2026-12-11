let context: AudioContext | undefined;
let sound = true;
let musicLoop: ReturnType<typeof setInterval> | undefined;

export function unlockAudio() {
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
}

function note(hz: number, delay: number, duration: number, volume: number, wave: OscillatorType) {
  if (!context || context.state !== "running") return;
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = hz;
  oscillator.type = wave;
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

export function setSound(enabled: boolean) {
  sound = enabled;
}

const tones = {
  tap: [440, 587], word: [659, 880], round: [392, 523, 659, 784],
  end: [659, 523, 392], victory: [523, 659, 784, 1047, 784, 1047], tick: [784],
};

export function play(cue: keyof typeof tones) {
  if (!sound) return;
  tones[cue].forEach((hz, i) => note(hz, i * 0.095, cue === "tick" ? 0.1 : 0.25, 0.09, "triangle"));
}

export function setMusic(enabled: boolean) {
  clearInterval(musicLoop);
  if (!enabled) return;
  const chords = [[131, 330, 392, 523], [110, 262, 330, 440], [87, 262, 349, 440], [98, 294, 392, 494]];
  const pattern = [1, 2, 3, 2, 1, 0, 2, 0, 3, 0, 1, 2, 3, 2, 1, 0];
  let beat = 0;
  function strum() {
    const chord = chords[Math.floor(beat / 8) % chords.length];
    if (beat % 4 === 0) note(chord[0], 0, 0.65, 0.065, "sine");
    if (beat % 4 === 2) chord.slice(1).forEach((hz, i) => note(hz, i * 0.018, 0.22, 0.017, "triangle"));
    const melody = pattern[beat % pattern.length];
    if (melody) note(chord[melody] * (beat % 32 < 16 ? 1 : 2), 0, 0.4, 0.025, "sine");
    beat++;
  }
  strum();
  musicLoop = setInterval(strum, 275);
}
