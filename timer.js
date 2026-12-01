(() => {
  'use strict';
  let focusMin = 25, breakMin = 5, phase = 'focus', total = 25 * 60, left = total;
  let running = false, endAt = 0, tick = null, done = 0, ctx = null;
  const clock = document.getElementById('clock');
  const mode = document.getElementById('mode');
  const bar = document.getElementById('bar');
  const startBtn = document.getElementById('startBtn');
  const count = document.getElementById('count');
  const presets = document.querySelectorAll('[data-focus]');

  function format(seconds) {
    const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
    const rest = String(seconds % 60).padStart(2, '0');
    return `${minutes}:${rest}`;
  }
  function render() {
    clock.textContent = format(left);
    const label = phase === 'focus' ? 'Focus' : 'Break';
    if (mode.textContent !== label) mode.textContent = label;
    bar.style.width = `${((total - left) / total) * 100}%`;
    document.title = running ? `${format(left)} · ${label} · Study` : 'Study';
  }
  function getAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    ctx = ctx || new Audio();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function chime() {
    try {
      const audio = getAudio();
      if (!audio) return;
      [660, 880, 990].forEach((frequency, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const t = audio.currentTime + index * .35;
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, t);
        gain.gain.exponentialRampToValueAtTime(.25, t + .03);
        gain.gain.exponentialRampToValueAtTime(.0001, t + 1.2);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(t);
        oscillator.stop(t + 1.25);
      });
    } catch { /* The timer still works if the browser cannot play a chime. */ }
  }
  function setPhase(next) {
    phase = next;
    total = (phase === 'focus' ? focusMin : breakMin) * 60;
    left = total;
  }
  function step() {
    left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    if (left === 0) {
      chime();
      if (phase === 'focus') {
        done++;
        count.textContent = `${done} focus session${done === 1 ? '' : 's'} done`;
      }
      setPhase(phase === 'focus' ? 'break' : 'focus');
      endAt = Date.now() + left * 1000;
    }
    render();
  }
  function start() {
    try { getAudio(); } catch { /* Sound is optional. */ }
    running = true;
    endAt = Date.now() + left * 1000;
    tick = setInterval(step, 250);
    startBtn.textContent = 'Pause';
    render();
  }
  function pause() {
    running = false;
    clearInterval(tick);
    startBtn.textContent = 'Start';
    render();
  }
  startBtn.addEventListener('click', () => running ? pause() : start());
  document.getElementById('resetBtn').addEventListener('click', () => {
    pause();
    setPhase('focus');
    render();
  });
  presets.forEach(button => button.addEventListener('click', () => {
    presets.forEach(preset => preset.setAttribute('aria-pressed', String(preset === button)));
    focusMin = Number(button.dataset.focus);
    breakMin = Number(button.dataset.break);
    pause();
    setPhase('focus');
    render();
  }));
  render();
})();
