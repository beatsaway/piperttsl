# Alba — multithreaded build

Same page as `../piperalbaweb-main`, but the WASM backend runs on as many
threads as the CPU will take. It needs a host that sends two headers; that is
the only difference, and it is why this is a separate folder.

```
index.html   the whole UI (one textarea, Enter speaks)
vendor/      onnxruntime 1.18.0, SIMD and SIMD+threaded wasm
phonemize/   Piper's espeak-ng phonemizer (wasm + 18 MB data)
voice/       en_GB-alba-medium.onnx (60 MB)
_headers     COOP + COEP, read by Cloudflare Pages and Netlify
server.mjs   local server that sends the same headers
run.bat      double-click to run locally
```

## Run locally

Double-click `run.bat`, or `node server.mjs`. Opens on http://localhost:8788.

`python -m http.server` will **not** work for the threaded path: it cannot send
headers, so the page falls back to one thread (still fine, ~3x slower).

## Deploy

1. Push this folder to a repo.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Framework preset **None**, build command **empty**, output directory **/**.
4. Deploy. `_headers` is applied automatically.

Open the site and check `crossOriginIsolated` is `true` in the console. If it is
`false`, `_headers` did not arrive — confirm it sits at the deploy root, is
spelled exactly that, and has no `.txt` extension.

## The 60 MB model does not fit on Pages

Cloudflare Pages caps a single asset at **25 MiB**. `voice/en_GB-alba-medium.onnx`
is 60 MB, so the deploy is rejected until that file is dealt with. Two options:

- **R2** — put the model in a public bucket (with CORS), fetch it from there.
  `piperalbaweb` already lives on GitHub, so the repo is a fine host for
  everything except this file.
- **Quantize** — int8 takes the model to roughly 16–20 MB, which fits. Voice
  gets slightly rougher; it is the only way to keep the site self-contained.

## Threads

`ort.env.wasm.numThreads` defaults to `min(4, ceil(cores / 2))` (onnxruntime's
own default). Measured here on 16 cores, same sentence, median of three:

| threads | synthesis |
| ------- | --------- |
| 1       | 2238 ms   |
| 2       | 1413 ms   |
| 4       | 886 ms    |
| 8       | 622 ms    |

Override for testing: `index.html?threads=8`. The value is clamped to 1 when
`crossOriginIsolated` is false.

## Browsers

Short version: modern phones are fine, and nothing here fails because a CPU is
slow. Verified in Chrome by turning features off:

| situation | result |
| --------- | ------ |
| headers present, 16 cores | 4 threads, threaded wasm, speaks |
| headers missing (python, file://) | `SharedArrayBuffer` undefined → 1 thread, speaks |
| 2-core device (emulated) | `min(4, ceil(2/2))` = 1 thread, speaks |
| no WebAssembly SIMD (Safari/iOS < 16.4) | plain message, no wasm or model downloaded |

The one hard floor is SIMD, not threads: Safari and iOS only got it in 16.4
(March 2023), Chrome in 91. Older Safari used to die inside the loader with
`Aborted(both async and sync fetching of the wasm failed)`; the page now checks
first and says so instead. Making those browsers work would mean shipping the
non-SIMD wasm as well (9.3 MB, plus 9.4 MB threaded) — not worth it for iOS 16.3
and older.

Weak CPUs just lower the thread count; the 4-thread cap protects small devices.
The memory risk is the model, not the threads: a 60 MB fp32 voice plus the
runtime can get a low-RAM phone's tab killed, which is another argument for the
quantized model.

