// Runs the Rustorizer engine off the main thread. Each job gets a fresh instance, so the memory of
// a large image is returned when the job ends.

/** The presets of the Rustorizer CLI (`--preset`), as engine config. */
const PRESETS = {
  clipart: { model: "clipart", overlap_px: 2, tolerance: 18, min_area: 5, deantialiasing: "smart", fit_gradients: false },
  gradient: { model: "photo", overlap_px: 2, tolerance: 22, min_area: 4, deantialiasing: "off", fit_gradients: true },
  photo: { model: "photo", overlap_px: 2, tolerance: 8, min_area: 4, deantialiasing: "off", fit_gradients: false },
  line: { model: "drawing", overlap_px: 3, tolerance: 20, min_area: 5, deantialiasing: "smart", fit_gradients: false },
};

const compiled = WebAssembly.compileStreaming(fetch("rustorizer.wasm"));
const decoder = new TextDecoder();

/**
 * The seven WASI calls the build imports. The engine reads the clock for its timings; the rest
 * come from Rust's standard library.
 * @param {WebAssembly.Module} module
 */
function instantiate(module) {
  /** @type {WebAssembly.Memory} */
  let memory;
  let stderr = "";
  const view = () => new DataView(memory.buffer);
  const instance = new WebAssembly.Instance(module, {
    wasi_snapshot_preview1: {
      clock_time_get: (_clock, _precision, out) => {
        view().setBigUint64(out, BigInt(Math.round(performance.now() * 1e6)), true);
        return 0;
      },
      random_get: (pointer, length) => {
        crypto.getRandomValues(new Uint8Array(memory.buffer, pointer, length));
        return 0;
      },
      environ_sizes_get: (count, size) => {
        view().setUint32(count, 0, true);
        view().setUint32(size, 0, true);
        return 0;
      },
      environ_get: () => 0,
      // A panic message arrives here before the trap.
      fd_write: (_fd, iovs, iovsLength, written) => {
        let total = 0;
        for (let i = 0; i < iovsLength; i++) {
          const pointer = view().getUint32(iovs + i * 8, true);
          const length = view().getUint32(iovs + i * 8 + 4, true);
          stderr += decoder.decode(new Uint8Array(memory.buffer, pointer, length));
          total += length;
        }
        view().setUint32(written, total, true);
        return 0;
      },
      sched_yield: () => 0,
      proc_exit: (code) => {
        throw new Error(`exit ${code}`);
      },
    },
  });
  memory = /** @type {WebAssembly.Memory} */ (instance.exports.memory);
  return { exports: /** @type {any} */ (instance.exports), memory, stderr: () => stderr.trim() };
}

/**
 * @param {Uint8Array} image
 * @param {keyof typeof PRESETS} preset
 */
async function vectorize(image, preset) {
  const { exports, memory, stderr } = instantiate(await compiled);
  /** @param {Uint8Array} bytes */
  const put = (bytes) => {
    const pointer = exports.alloc(bytes.length);
    new Uint8Array(memory.buffer, pointer, bytes.length).set(bytes);
    return pointer;
  };
  const config = new TextEncoder().encode(JSON.stringify(PRESETS[preset]));
  let code;
  try {
    code = exports.vectorize(put(image), image.length, put(config), config.length);
  } catch (error) {
    throw new Error(stderr() || (error instanceof Error ? error.message : String(error)));
  }
  const text = decoder.decode(new Uint8Array(memory.buffer, exports.result_ptr(), exports.result_len()));
  if (code !== 0) throw new Error(text);
  return JSON.parse(text);
}

onmessage = async ({ data }) => {
  try {
    postMessage({ id: data.id, result: await vectorize(new Uint8Array(data.image), data.preset) });
  } catch (error) {
    postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  }
};
