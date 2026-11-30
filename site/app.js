/** @template {HTMLElement} T @param {string} id @returns {T} */
const element = (id) => /** @type {T} */ (document.getElementById(id));

const status = element("status");
const original = /** @type {HTMLImageElement} */ (element("original"));
const result = /** @type {HTMLImageElement} */ (element("result"));
const download = /** @type {HTMLButtonElement} */ (element("download"));
const copy = /** @type {HTMLButtonElement} */ (element("copy"));
const presets = /** @type {HTMLFieldSetElement} */ (element("presets"));

/** @type {Worker} */
let worker;
/** @type {File | undefined} */
let file;
let job = 0;
let busy = false;
let svg = "";
let originalUrl = "";
let resultUrl = "";

/** @param {string} text */
function say(text, error = false) {
  status.textContent = text;
  status.classList.toggle("error", error);
}

/** @param {boolean} value */
function setBusy(value) {
  busy = value;
  document.body.classList.toggle("busy", value);
}

/** @param {number} bytes */
const size = (bytes) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** @param {number} ms */
const duration = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

function startWorker() {
  worker = new Worker("worker.js");
  worker.onmessage = ({ data }) => {
    if (data.id !== job || file === undefined) return;
    setBusy(false);
    if (data.error !== undefined) {
      const memory = /memory allocation|out of memory/i.test(data.error);
      return say(memory ? "This image needs more memory than the browser allows." : data.error, true);
    }
    const { width, height, colors, timings } = data.result;
    svg = data.result.svg;
    URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    result.src = resultUrl;
    download.disabled = copy.disabled = false;
    say(`${width}×${height}, ${colors} colors, ${size(file.size)} to ${size(svg.length)}, ${duration(timings.total_ms)}`);
  };
  worker.onerror = () => {
    setBusy(false);
    say("The converter stopped. Try a smaller image.", true);
    startWorker();
  };
}

async function convert() {
  if (file === undefined) return;
  // A job that is still running cannot be stopped, so its worker is replaced.
  if (busy) {
    worker.terminate();
    startWorker();
  }
  const id = ++job;
  setBusy(true);
  say("Converting");
  const preset = /** @type {HTMLInputElement} */ (presets.querySelector(":checked")).value;
  const image = await file.arrayBuffer();
  if (id === job) worker.postMessage({ id, image, preset }, [image]);
}

/** @param {File | null | undefined} next */
function load(next) {
  if (!next) return;
  if (!next.type.startsWith("image/")) return say("Not an image", true);
  file = next;
  svg = "";
  URL.revokeObjectURL(originalUrl);
  originalUrl = URL.createObjectURL(next);
  original.src = originalUrl;
  result.removeAttribute("src");
  download.disabled = copy.disabled = true;
  element("empty").hidden = true;
  for (const id of ["panes", "pick", "presets", "download", "copy"]) element(id).hidden = false;
  void convert();
}

addEventListener("dragover", (event) => {
  event.preventDefault();
  document.body.classList.add("over");
});
addEventListener("dragleave", (event) => {
  if (event.relatedTarget === null) document.body.classList.remove("over");
});
addEventListener("drop", (event) => {
  event.preventDefault();
  document.body.classList.remove("over");
  load(event.dataTransfer?.files[0]);
});
addEventListener("paste", (event) => load(event.clipboardData?.files[0]));
const input = /** @type {HTMLInputElement} */ (element("file"));
input.addEventListener("change", () => {
  load(input.files?.[0]);
  // So that choosing the same file again fires `change`.
  input.value = "";
});
for (const id of ["pick", "choose"]) element(id).addEventListener("click", () => input.click());
presets.addEventListener("change", () => void convert());

download.addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = resultUrl;
  link.download = `${file?.name.replace(/\.[^.]+$/, "") ?? "image"}.svg`;
  link.click();
});
copy.addEventListener("click", async () => {
  await navigator.clipboard.writeText(svg);
  copy.textContent = "Copied";
  setTimeout(() => (copy.textContent = "Copy SVG"), 1500);
});

startWorker();
