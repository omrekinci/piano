const statusEl = document.getElementById("status");
const buttonsContainer = document.querySelector(".buttons");

const whiteKeys = [
  { name: "C", semitone: 0 },
  { name: "D", semitone: 2 },
  { name: "E", semitone: 4 },
  { name: "F", semitone: 5 },
  { name: "G", semitone: 7 },
  { name: "A", semitone: 9 },
  { name: "B", semitone: 11 },
];

const WHITE_WIDTH = 48;
const MIN_KEYS = 7;
const MIN_CONTAINER_WIDTH = MIN_KEYS * WHITE_WIDTH;
const MIN_BODY_WIDTH = MIN_CONTAINER_WIDTH + 32;
const BASE_FREQ = 261.63; 

let audioCtx;
let currentWhiteCount = 0;
let lastWidth = window.innerWidth;
const activeNotes = new Map();

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function startNote(id, label, freq) {
  if (activeNotes.has(id)) return;
  ensureAudio();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();

  activeNotes.set(id, { osc, gain });
  statusEl.textContent = `Pressed ${label}`;
}

function stopNote(id) {
  const active = activeNotes.get(id);
  if (!active) return;
  activeNotes.delete(id);
  active.osc.stop();
  active.osc.disconnect();
  active.gain.disconnect();
}

function buildKeys(whiteCount) {
  for (const id of [...activeNotes.keys()]) {
    stopNote(id);
  }

  buttonsContainer.innerHTML = "";
  buttonsContainer.style.minWidth = `${MIN_CONTAINER_WIDTH}px`;
  buttonsContainer.style.width = `${whiteCount * WHITE_WIDTH}px`;

  for (let i = 0; i < whiteCount; i++) {
    const key = whiteKeys[i % whiteKeys.length];
    const octave = Math.floor(i / whiteKeys.length);
    const freq = BASE_FREQ * Math.pow(2, octave + key.semitone / 12);
    const label = `${key.name}${4 + octave}`;
    const id = `${label}-${i}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.className = "white-key";
    btn.style.width = `${WHITE_WIDTH}px`;

    btn.addEventListener("pointerdown", () => startNote(id, label, freq));
    btn.addEventListener("pointerup", () => stopNote(id));
    btn.addEventListener("pointerleave", () => stopNote(id));
    btn.addEventListener("pointercancel", () => stopNote(id));

    buttonsContainer.appendChild(btn);
  }
}

function updateByWidth() {
  const effectiveWidth = Math.max(window.innerWidth, MIN_BODY_WIDTH);
  const available = Math.max(MIN_CONTAINER_WIDTH, effectiveWidth - 32);
  const count = Math.max(MIN_KEYS, Math.floor(available / WHITE_WIDTH));
  if (count === currentWhiteCount) return;
  currentWhiteCount = count;
  buildKeys(count);
}

window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  updateByWidth();
});

window.addEventListener("blur", () => {
  for (const id of [...activeNotes.keys()]) {
    stopNote(id);
  }
});

updateByWidth();