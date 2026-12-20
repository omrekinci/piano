/* statuse mesaj gönderme */
const statusEl = document.getElementById("status");
const buttonsContainer = document.querySelector(".buttons");
const expandBox = document.getElementById("expand-box");

/*volume ve base freq*/
const volumeSlider = document.getElementById("volume-slider");
const volumeValueEl = document.getElementById("volume-value");
const freqSlider = document.getElementById("freq-slider");
const freqValueEl = document.getElementById("freq-value");

let currentVolume = Number(volumeSlider.value);
let baseFreq = Number(freqSlider.value);

/* beyaz ve siyah tuşların isimleri ve notaları */
const whiteKeys = [
  { name: "C", semitone: 0, blackAfter: { name: "C#", semitone: 1 } },
  { name: "D", semitone: 2, blackAfter: { name: "D#", semitone: 3 } },
  { name: "E", semitone: 4, blackAfter: null },
  { name: "F", semitone: 5, blackAfter: { name: "F#", semitone: 6 } },
  { name: "G", semitone: 7, blackAfter: { name: "G#", semitone: 8 } },
  { name: "A", semitone: 9, blackAfter: { name: "A#", semitone: 10 } },
  { name: "B", semitone: 11, blackAfter: null },
];

/* layout */
const WHITE_WIDTH = 48;
const BLACK_WIDTH = 30;
const MIN_KEYS = 7;
const MIN_CONTAINER_WIDTH = MIN_KEYS * WHITE_WIDTH;
const MIN_BODY_WIDTH = MIN_CONTAINER_WIDTH + 32;
const BASE_FREQ = 261.63;
const EXPAND_HEIGHT_THRESHOLD = 320;
const GRID_CELL_SIZE = 45;

const NUMBER_KEY_TO_INDEX = {
  "1": 0,
  "2": 1,
  "3": 2,
  "4": 3,
  "5": 4,
  "6": 5,
  "7": 6,
  "8": 7,
  "9": 8,
  "0": 9,
};

let audioCtx;
let currentWhiteCount = 0;
let lastWidth = window.innerWidth;
let lastHeight = window.innerHeight;
let orderedKeyButtons = [];
const activeNotes = new Map();
const keyboardKeyToId = new Map();

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function startNote(id, label, freq, btn) {
  if (activeNotes.has(id)) return;
  ensureAudio();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(currentVolume, audioCtx.currentTime);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();

  btn.classList.add("active");
  activeNotes.set(id, { osc, gain, btn });
  statusEl.textContent = `Pressed ${label}`;
}

/* notayı durdurma */
function stopNote(id) {
  const active = activeNotes.get(id);
  if (!active) return;
  activeNotes.delete(id);
  active.btn.classList.remove("active");
  active.osc.stop();
  active.osc.disconnect();
  active.gain.disconnect();
}

function attachKeyEvents(btn, id, label, freq) {
  btn.dataset.noteId = id;
  btn.dataset.label = label;
  btn.dataset.freq = String(freq);

  btn.addEventListener("pointerdown", () => startNote(id, label, freq, btn));
  btn.addEventListener("pointerup", () => stopNote(id));
  btn.addEventListener("pointerleave", () => stopNote(id));
  btn.addEventListener("pointercancel", () => stopNote(id));
}

function buildKeys(whiteCount) {
  for (const id of [...activeNotes.keys()]) {
    stopNote(id);
  }
  keyboardKeyToId.clear();
  orderedKeyButtons = [];

  buttonsContainer.innerHTML = "";
  buttonsContainer.style.minWidth = `${MIN_CONTAINER_WIDTH}px`;
  buttonsContainer.style.width = `${whiteCount * WHITE_WIDTH}px`;

  for (let i = 0; i < whiteCount; i++) {
    const key = whiteKeys[i % whiteKeys.length];
    const octave = Math.floor(i / whiteKeys.length);
    const freq = baseFreq * Math.pow(2, octave + key.semitone / 12);
    const label = `${key.name}${4 + octave}`;
    const id = `${label}-${i}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.className = "white-key";
    btn.style.width = `${WHITE_WIDTH}px`;
    attachKeyEvents(btn, id, label, freq);
    buttonsContainer.appendChild(btn);
    orderedKeyButtons.push(btn);

    if (key.blackAfter && i < whiteCount - 1) {
      const blackFreq = baseFreq * Math.pow(2, octave + key.blackAfter.semitone / 12);
      const blackLabel = `${key.blackAfter.name}${4 + octave}`;
      const blackId = `${blackLabel}-${i}`;

      const blackBtn = document.createElement("button");
      blackBtn.type = "button";
      blackBtn.textContent = blackLabel;
      blackBtn.className = "black-key";
      blackBtn.style.width = `${BLACK_WIDTH}px`;
      blackBtn.style.left = `${(i + 1) * WHITE_WIDTH - BLACK_WIDTH / 2}px`;
      attachKeyEvents(blackBtn, blackId, blackLabel, blackFreq);
      buttonsContainer.appendChild(blackBtn);
      orderedKeyButtons.push(blackBtn);
    }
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

function updateExpandBox() {
  const shouldOpen = window.innerHeight > EXPAND_HEIGHT_THRESHOLD;
  if (!shouldOpen) {
    expandBox.style.display = "none";
    expandBox.innerHTML = "";
    return;
  }
  const boxWidth = Math.max(MIN_CONTAINER_WIDTH, window.innerWidth - 32);
  const boxHeight = Math.max(40, window.innerHeight - EXPAND_HEIGHT_THRESHOLD);
  expandBox.style.display = "grid";
  expandBox.style.width = `${boxWidth}px`;
  expandBox.style.height = `${boxHeight}px`;

  const cols = Math.max(1, Math.floor((boxWidth - 16) / GRID_CELL_SIZE));
  const rows = Math.max(1, Math.floor((boxHeight - 16) / GRID_CELL_SIZE));
  const totalCells = cols * rows;

  if (expandBox.childElementCount !== totalCells) {
    expandBox.innerHTML = "";
    for (let i = 0; i < totalCells; i++) {
      const cell = document.createElement("div");
      cell.className = "expand-grid-cell";
      expandBox.appendChild(cell);
    }
  }
}

volumeSlider.addEventListener("input", () => {
  currentVolume = Number(volumeSlider.value);
  volumeValueEl.textContent = currentVolume.toFixed(2);

  if (!audioCtx) return;
  for (const { gain } of activeNotes.values()) {
    gain.gain.setValueAtTime(currentVolume, audioCtx.currentTime);
  }
});

freqSlider.addEventListener("input", () => {
  baseFreq = Number(freqSlider.value);
  freqValueEl.textContent = baseFreq.toFixed(2);
  buildKeys(currentWhiteCount);
});

window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  const targetIndex = NUMBER_KEY_TO_INDEX[e.key];
  if (targetIndex === undefined) return;

  const btn = orderedKeyButtons[targetIndex];
  if (!btn) return;

  const id = btn.dataset.noteId;
  const label = btn.dataset.label;
  const freq = Number(btn.dataset.freq);
  keyboardKeyToId.set(e.key, id);
  startNote(id, label, freq, btn);
});

window.addEventListener("keyup", (e) => {
  const id = keyboardKeyToId.get(e.key);
  if (!id) return;
  keyboardKeyToId.delete(e.key);
  stopNote(id);
});

window.addEventListener("resize", () => {
  if (window.innerWidth !== lastWidth) {
    lastWidth = window.innerWidth;
    updateByWidth();
  }
  if (window.innerHeight !== lastHeight) {
    lastHeight = window.innerHeight;
  }
  updateExpandBox();
});

window.addEventListener("blur", () => {
  keyboardKeyToId.clear();
  for (const id of [...activeNotes.keys()]) {
    stopNote(id);
  }
});

updateByWidth();
updateExpandBox();