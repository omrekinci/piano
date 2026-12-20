/* statuse mesaj gönderme */
const statusEl = document.getElementById("status");
const buttonsContainer = document.querySelector(".buttons");
const expandBox = document.getElementById("expand-box");
const playGridBtn = document.getElementById("play-grid-btn");
const stopGridBtn = document.getElementById("stop-grid-btn");
const clearGridBtn = document.getElementById("clear-grid-btn");

const saveGridBtn = document.getElementById("save-grid-btn");
const loadGridBtn = document.getElementById("load-grid-btn");

const gridBpmSlider = document.getElementById("grid-bpm-slider");
const gridBpmValueEl = document.getElementById("grid-bpm-value");
const gridSpeedSlider = document.getElementById("grid-speed-slider");
const gridSpeedValueEl = document.getElementById("grid-speed-value");
const gridVolumeSlider = document.getElementById("grid-volume-slider");
const gridVolumeValueEl = document.getElementById("grid-volume-value");

/* volume ve base freq */
const volumeSlider = document.getElementById("volume-slider");
const volumeValueEl = document.getElementById("volume-value");
const freqSlider = document.getElementById("freq-slider");
const freqValueEl = document.getElementById("freq-value");

let currentVolume = Number(volumeSlider.value);
let baseFreq = Number(freqSlider.value);

let currentBpm = Number(gridBpmSlider.value);
let currentSpeed = Number(gridSpeedSlider.value);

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
const COL_STEP = 44;
const EXTRA_COLS_BUFFER = 20;
const STEP_DURATION_MS = 260;
const GRID_STORAGE_KEY = "pianoGridSaveV1";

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
let renderedCols = 0;
let renderedRows = 0;
let orderedKeyButtons = [];
let seqTimerId = null;
let seqCurrentCol = 0;
let seqPlayingVoices = [];
const activeNotes = new Map();
const keyboardKeyToId = new Map();
const selectedCols = new Set();
const colCellNotes = new Map();
const noteLabelToFreq = new Map();

function getStepDurationMs() {
  const msPerBeat = 60000 / Math.max(1, currentBpm);
  return Math.max(20, msPerBeat / Math.max(0.1, currentSpeed));
}

function applyVolume(newVolume) {
  currentVolume = Math.min(1, Math.max(0, Number(newVolume)));
  const formatted = currentVolume.toFixed(2);
  volumeSlider.value = formatted;
  volumeValueEl.textContent = formatted;
  gridVolumeSlider.value = formatted;
  gridVolumeValueEl.textContent = formatted;

  if (!audioCtx) return;
  for (const { gain } of activeNotes.values()) {
    gain.gain.setValueAtTime(currentVolume, audioCtx.currentTime);
  }
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function getColumnNoteMap(colIndex) {
  if (!colCellNotes.has(colIndex)) {
    colCellNotes.set(colIndex, new Map());
  }
  return colCellNotes.get(colIndex);
}

function syncColumnNotesToDom(colIndex) {
  const noteMap = getColumnNoteMap(colIndex);
  const cells = expandBox.querySelectorAll(`.expand-grid-cell[data-col="${colIndex}"]`);
  for (const cell of cells) {
    const cellIdx = Number(cell.dataset.cellIndex);
    cell.textContent = noteMap.get(cellIdx) || "";
  }
}

function syncAllColumnsToDom() {
  const cols = new Set([...colCellNotes.keys(), ...Array.from({ length: renderedCols }, (_, i) => i)]);
  for (const colIndex of cols) {
    syncColumnNotesToDom(colIndex);
  }
}

function clearGrid() {
  stopSequence();
  colCellNotes.clear(); 
  selectedCols.clear(); 
  seqCurrentCol = 0; 
  syncAllColumnsToDom(); 
  syncSelectedColumns(); 
  statusEl.textContent = "Cleared Grid";
} 

function saveGrid() {
  const serializedCols = [];
  let maxRowIndex = -1;

  for (const [colIdx, noteMap] of colCellNotes.entries()) {
    if (noteMap.size === 0) continue;
    const entries = [];
    for (const [cellIdx, label] of noteMap.entries()) {
      if (typeof label === "string" && label.length > 0) {
        entries.push([Number(cellIdx), label]);
        if (Number(cellIdx) > maxRowIndex) {
          maxRowIndex = Number(cellIdx);
        }
      }
    }
    if (entries.length > 0) {
      serializedCols.push([Number(colIdx), entries]); 
    }
  }

  const payload = {
    version: 1,
    bpm: currentBpm,
    speed: currentSpeed,
    volume: currentVolume,
    maxRowIndex,
    cols: serializedCols,
  };

  try {
    localStorage.setItem(GRID_STORAGE_KEY, JSON.stringify(payload));
    statusEl.textContent = `Saved ${serializedCols.length} Column to Storage`;
  } catch (err) { 
    statusEl.textContent = "Failed to Save Grid"; 
  } 
}

function loadGrid() { 
  let raw = null; 
  try { 
    raw = localStorage.getItem(GRID_STORAGE_KEY); 
  } catch (err) { 
    statusEl.textContent = "Failed to access Storage"; 
    return; 
  } 

  if (!raw) { 
    statusEl.textContent = "No Saved grid Found."; 
    return; 
  } 

  let parsed = null; 
  try { 
    parsed = JSON.parse(raw); 
  } catch (err) { 
    statusEl.textContent = "Saved Grid Data is Corrupted."; 
    return; 
  } 

  stopSequence(); 
  colCellNotes.clear(); 
  selectedCols.clear(); 

  let maxColIndex = -1; 
  let maxRowIndex = typeof parsed.maxRowIndex === "number" ? parsed.maxRowIndex : -1; 

  if (Array.isArray(parsed.cols)) { 
    for (const item of parsed.cols) { 
      if (!Array.isArray(item) || item.length < 2) continue; 
      const colIdx = Number(item[0]); 
      const entries = item[1]; 
      if (!Number.isInteger(colIdx) || colIdx < 0 || !Array.isArray(entries)) continue; 

      const noteMap = new Map(); 
      for (const entry of entries) { 
        if (!Array.isArray(entry) || entry.length < 2) continue; 
        const cellIdx = Number(entry[0]); 
        const label = entry[1]; 
        if (Number.isInteger(cellIdx) && cellIdx >= 0 && typeof label === "string" && label.length > 0) { 
          noteMap.set(cellIdx, label); 
          if (cellIdx > maxRowIndex) { 
            maxRowIndex = cellIdx; 
          } 
        } 
      } 

      if (noteMap.size > 0) { 
        colCellNotes.set(colIdx, noteMap); 
        if (colIdx > maxColIndex) { 
          maxColIndex = colIdx; 
        } 
      } 
    }
  } 

  if (typeof parsed.bpm === "number" && !Number.isNaN(parsed.bpm)) { 
    currentBpm = Math.min(240, Math.max(60, parsed.bpm)); 
    gridBpmSlider.value = String(currentBpm); 
    gridBpmValueEl.textContent = String(currentBpm); 
  } 

  if (typeof parsed.speed === "number" && !Number.isNaN(parsed.speed)) { 
    currentSpeed = Math.min(2, Math.max(0.5, parsed.speed)); 
    gridSpeedSlider.value = String(currentSpeed); 
    gridSpeedValueEl.textContent = `${currentSpeed.toFixed(2)}x`; 
  } 

  if (typeof parsed.volume === "number" && !Number.isNaN(parsed.volume)) { 
    applyVolume(parsed.volume); 
  } 

  if (expandBox.style.display !== "none" && (maxColIndex >= 0 || maxRowIndex >= 0)) { 
    const neededCols = Math.max(renderedCols, maxColIndex + 1 + EXTRA_COLS_BUFFER); 
    const neededRows = Math.max(renderedRows, maxRowIndex + 1); 
    ensureGridCells(neededCols, neededRows); 
  } 

  syncAllColumnsToDom(); 
  syncSelectedColumns(); 
  statusEl.textContent = `Loaded ${colCellNotes.size} column(s) from storage.`; 
} 

function toggleNoteInSelectedColumns(label) {
  if (selectedCols.size === 0) return;

  for (const colIndex of selectedCols) {
    const noteMap = getColumnNoteMap(colIndex);
    let existingCellIdx = null;

    for (const [cellIdx, cellNote] of noteMap.entries()) {
      if (cellNote === label) {
        existingCellIdx = cellIdx;
        break;
      }
    }

    if (existingCellIdx !== null) {
      noteMap.delete(existingCellIdx);
    } else {
      const cells = expandBox.querySelectorAll(`.expand-grid-cell[data-col="${colIndex}"]`);
      let placed = false;
      for (const cell of cells) {
        const cellIdx = Number(cell.dataset.cellIndex);
        if (!noteMap.has(cellIdx)) {
          noteMap.set(cellIdx, label);
          placed = true;
          break;
        }
      }
      if (!placed && cells.length > 0) {
        const firstIdx = Number(cells[0].dataset.cellIndex);
        noteMap.set(firstIdx, label);
      }
    }

    syncColumnNotesToDom(colIndex);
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

  if (btn) {
    btn.classList.add("active");
  }
  activeNotes.set(id, { osc, gain, btn });
  statusEl.textContent = `Pressed ${label}`;
  toggleNoteInSelectedColumns(label);
}

/* notayı durdurma */
function stopNote(id) {
  const active = activeNotes.get(id);
  if (!active) return;
  activeNotes.delete(id);
  if (active.btn) {
    active.btn.classList.remove("active");
  }
  active.osc.stop();
  active.osc.disconnect();
  active.gain.disconnect();
}

function getLastNoteColumnIndex() {
  let maxCol = -1;
  for (const [colIdx, noteMap] of colCellNotes.entries()) {
    if (noteMap.size > 0 && colIdx > maxCol) {
      maxCol = colIdx;
    }
  }
  return maxCol;
}

function clearPlayingColumnHighlight() {
  const cells = expandBox.querySelectorAll(".expand-grid-cell.playing-col");
  for (const cell of cells) {
    cell.classList.remove("playing-col");
  }
}

function highlightPlayingColumn(colIndex) {
  clearPlayingColumnHighlight();
  const cells = expandBox.querySelectorAll(`.expand-grid-cell[data-col="${colIndex}"]`);
  for (const cell of cells) {
    cell.classList.add("playing-col");
  }
}

function stopSequenceVoices() {
  for (const voiceId of seqPlayingVoices) {
    stopNote(voiceId);
  }
  seqPlayingVoices = [];
}

function playSequenceStep() {
  stopSequenceVoices();
  const lastCol = getLastNoteColumnIndex();
  if (lastCol < 0) {
    stopSequence();
    return;
  }

  if (seqCurrentCol > lastCol) {
    seqCurrentCol = 0;
  }

  if (seqCurrentCol >= renderedCols) {
    ensureGridCells(seqCurrentCol + EXTRA_COLS_BUFFER, renderedRows || 1);
  }

  highlightPlayingColumn(seqCurrentCol);

  const noteMap = colCellNotes.get(seqCurrentCol);
  if (noteMap && noteMap.size > 0) {
    ensureAudio();
    let idx = 0;
    for (const label of noteMap.values()) {
      const freq = noteLabelToFreq.get(label) || baseFreq;
      const voiceId = `seq-${seqCurrentCol}-${idx++}-${Date.now()}`;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(currentVolume, audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      activeNotes.set(voiceId, { osc, gain, btn: null });
      seqPlayingVoices.push(voiceId);
    }
  }

  seqCurrentCol += 1;
}

function rescheduleSequenceTimer() {
  if (seqTimerId === null) return;
  window.clearInterval(seqTimerId); 
  seqTimerId = window.setInterval(playSequenceStep, getStepDurationMs()); 
}

function startSequence() {
  if (seqTimerId !== null) return;
  const lastCol = getLastNoteColumnIndex();
  if (lastCol < 0) {
    statusEl.textContent = "Add Notes to Grid Column First";
    return;
  }

  seqCurrentCol = 0;
  playGridBtn.disabled = true;
  stopGridBtn.disabled = false;
  playSequenceStep();
  seqTimerId = window.setInterval(playSequenceStep, getStepDurationMs());
}

function stopSequence() {
  if (seqTimerId !== null) {
    window.clearInterval(seqTimerId);
    seqTimerId = null;
  }
  stopSequenceVoices();
  clearPlayingColumnHighlight();
  playGridBtn.disabled = false;
  stopGridBtn.disabled = true;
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
  noteLabelToFreq.clear();

  buttonsContainer.innerHTML = "";
  buttonsContainer.style.minWidth = `${MIN_CONTAINER_WIDTH}px`;
  buttonsContainer.style.width = `${whiteCount * WHITE_WIDTH}px`;

  for (let i = 0; i < whiteCount; i++) {
    const key = whiteKeys[i % whiteKeys.length];
    const octave = Math.floor(i / whiteKeys.length);
    const freq = baseFreq * Math.pow(2, octave + key.semitone / 12);
    const label = `${key.name}${4 + octave}`;
    const id = `${label}-${i}`;
    noteLabelToFreq.set(label, freq);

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
      noteLabelToFreq.set(blackLabel, blackFreq);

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

function syncSelectedColumns() {
  const cells = expandBox.querySelectorAll(".expand-grid-cell");
  for (const cell of cells) {
    const colIndex = Number(cell.dataset.col);
    cell.classList.toggle("selected-col", selectedCols.has(colIndex));
  }
}

function toggleColumnSelection(colIndex) {
  if (selectedCols.has(colIndex)) {
    selectedCols.delete(colIndex);
  } else {
    selectedCols.add(colIndex);
  }
  syncSelectedColumns();
}

function ensureGridCells(cols, rows) {
  if (cols <= renderedCols && rows === renderedRows && expandBox.childElementCount > 0) {
    return;
  }

  const targetCols = Math.max(cols, renderedCols);
  renderedCols = targetCols;
  renderedRows = rows;

  expandBox.style.gridTemplateRows = `repeat(${rows}, 40px)`;
  expandBox.innerHTML = "";

  for (let c = 0; c < targetCols; c++) {
    const noteMap = getColumnNoteMap(c);
    for (let r = 0; r < rows; r++) {
      const cell = document.createElement("div");
      cell.className = "expand-grid-cell";
      cell.dataset.col = String(c);
      cell.dataset.cellIndex = String(r);
      cell.textContent = noteMap.get(r) || "";
      cell.addEventListener("click", () => toggleColumnSelection(c));
      expandBox.appendChild(cell);
    }
  }
  syncSelectedColumns();
}

function updateExpandBox() {
  const shouldOpen = window.innerHeight > EXPAND_HEIGHT_THRESHOLD;
  if (!shouldOpen) {
    expandBox.style.display = "none";
    expandBox.innerHTML = "";
    renderedCols = 0;
    renderedRows = 0;
    return;
  }

  const boxWidth = Math.max(MIN_CONTAINER_WIDTH, window.innerWidth - 32);
  const boxHeight = Math.max(40, window.innerHeight - EXPAND_HEIGHT_THRESHOLD);
  expandBox.style.display = "grid";
  expandBox.style.width = `${boxWidth}px`;
  expandBox.style.height = `${boxHeight}px`;

  const rows = Math.max(1, Math.floor((boxHeight - 16) / COL_STEP));
  const visibleAndScrolledCols = Math.ceil((boxWidth + expandBox.scrollLeft) / COL_STEP);
  const colsNeeded = Math.max(1, visibleAndScrolledCols + EXTRA_COLS_BUFFER);

  ensureGridCells(colsNeeded, rows);
}

playGridBtn.addEventListener("click", () => {
  startSequence();
});

stopGridBtn.addEventListener("click", () => {
  stopSequence();
});

clearGridBtn.addEventListener("click", () => { 
  clearGrid(); 
}); 

saveGridBtn.addEventListener("click", () => { 
  saveGrid(); 
}); 

loadGridBtn.addEventListener("click", () => { 
  loadGrid(); 
}); 

gridBpmSlider.addEventListener("input", () => {
  currentBpm = Number(gridBpmSlider.value);
  gridBpmValueEl.textContent = String(currentBpm); 
  rescheduleSequenceTimer();
});

gridSpeedSlider.addEventListener("input", () => {
  currentSpeed = Number(gridSpeedSlider.value);
  gridSpeedValueEl.textContent = `${currentSpeed.toFixed(2)}x`;
  rescheduleSequenceTimer();
});

gridVolumeSlider.addEventListener("input", () => {
  applyVolume(gridVolumeSlider.value);
});

volumeSlider.addEventListener("input", () => {
  applyVolume(volumeSlider.value); 
});

freqSlider.addEventListener("input", () => {
  baseFreq = Number(freqSlider.value);
  freqValueEl.textContent = baseFreq.toFixed(2);
  buildKeys(currentWhiteCount);
});

expandBox.addEventListener("scroll", () => {
  updateExpandBox();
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