use std::cell::RefCell;

use serde::Serialize;
use vector_core::config::VectorizeConfig;
use vector_core::{vectorize_bytes, PipelineTimings};

thread_local! {
    static RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[derive(Serialize)]
struct Output {
    svg: String,
    width: u32,
    height: u32,
    colors: usize,
    timings: PipelineTimings,
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// `ptr` and `len` must come from a matching `alloc` call.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len));
}

fn run(image: &[u8], config: &[u8]) -> Result<Output, String> {
    let cfg: VectorizeConfig = if config.is_empty() {
        VectorizeConfig::default()
    } else {
        serde_json::from_slice(config).map_err(|e| format!("bad config: {e}"))?
    };
    let result = vectorize_bytes(image, &cfg).map_err(|e| e.to_string())?;
    Ok(Output {
        width: result.document.width,
        height: result.document.height,
        colors: result.colors.len(),
        svg: result.document.svg,
        timings: result.timings,
    })
}

/// Returns 0 on success (result holds JSON) or 1 on failure (result holds the error text).
///
/// # Safety
/// Both pointer/length pairs must describe readable memory.
#[no_mangle]
pub unsafe extern "C" fn vectorize(img: *const u8, img_len: usize, cfg: *const u8, cfg_len: usize) -> i32 {
    let image = std::slice::from_raw_parts(img, img_len);
    let config = if cfg_len == 0 { &[][..] } else { std::slice::from_raw_parts(cfg, cfg_len) };
    let (code, bytes) = match run(image, config) {
        Ok(out) => (0, serde_json::to_vec(&out).unwrap_or_default()),
        Err(msg) => (1, msg.into_bytes()),
    };
    RESULT.with(|r| *r.borrow_mut() = bytes);
    code
}

#[no_mangle]
pub extern "C" fn result_ptr() -> *const u8 {
    RESULT.with(|r| r.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn result_len() -> usize {
    RESULT.with(|r| r.borrow().len())
}
