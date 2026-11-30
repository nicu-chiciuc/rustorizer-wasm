# Rustorizer in the browser

https://rustorizer.tsx.md

Drop a PNG, get an SVG. The page runs [Rustorizer](https://github.com/dqev/rustorizer), Dev
Chauhan's raster to SVG engine, as WebAssembly in the visitor's browser. No server converts
anything and no image is uploaded, so hosting it is a few static files.

This is an unofficial build. The engine is used unchanged, pinned to one commit in
`wasm/Cargo.toml`.

## How it works

- `wasm/` is a small Rust crate that wraps the engine's `vectorize_bytes` in five C functions and
  compiles to `wasm32-wasip1`. That target gives the engine the clock it reads for its timings.
- `site/worker.js` supplies the seven WASI calls the build imports and runs each conversion in a
  Web Worker, with a fresh instance each time.
- `site/index.html` and `site/app.js` are the page.

The engine runs on one thread in the browser, so it is a few times slower than the native CLI. An
800×800 logo takes about 0.3 s.

## Build

Needs [rustup](https://rustup.rs) and pnpm.

```sh
pnpm install
pnpm run build   # writes dist/
```

Serve `dist/` with any static file server.

## Deploy

`alchemy.run.ts` is an [Alchemy](https://alchemy.run) stack with one Cloudflare Worker that
serves `dist/` as static assets. `.github/workflows/alchemy.yml` deploys `main` to production and
each pull request to its own preview.

## License

MIT, as is the engine. See [LICENSE](LICENSE).
