#!/usr/bin/env bash
# Builds dist/: the page from site/ and the engine as dist/rustorizer.wasm. Needs rustup.
set -euo pipefail
cd "$(dirname "$0")"

rustup target add wasm32-wasip1
cargo build --release --target wasm32-wasip1 --manifest-path wasm/Cargo.toml

rm -rf dist
mkdir dist
cp site/* dist/
cp "${CARGO_TARGET_DIR:-wasm/target}/wasm32-wasip1/release/rustorizer_wasm.wasm" dist/rustorizer.wasm
