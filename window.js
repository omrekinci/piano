// window.js
const statusEl = document.getElementById("status");
const buttons = document.querySelectorAll("button[data-note]");

buttons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const note = btn.dataset.note;
    statusEl.textContent = `Pressed ${note}`;
  });
});