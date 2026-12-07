#!/usr/bin/env node
/**
 * Cloudflare Pages rejects any single asset over 25 MiB and the voice is 60 MB,
 * so index.html fetches consecutive byte ranges and joins them before handing
 * the bytes to onnxruntime. Concatenated, the parts are the original file, so
 * the voice is unchanged.
 *
 *   node split-model.mjs [source] [parts]
 *
 * Defaults to voice/en_GB-alba-medium.onnx split into 3 parts (~20 MiB each).
 */
import { readFile, writeFile } from 'node:fs/promises';

const source = process.argv[2] ?? 'voice/en_GB-alba-medium.onnx';
const count = Number(process.argv[3] ?? 3);
const bytes = await readFile(source);
const per = Math.ceil(bytes.length / count);

console.log(`${source}: ${(bytes.length / 1048576).toFixed(2)} MiB -> ${count} parts`);
for (let i = 0; i < count; i++) {
  const from = i * per;
  const to = Math.min(bytes.length, from + per);
  const name = `${source}.part${i}`;
  await writeFile(name, bytes.subarray(from, to));
  console.log(`  ${name}  ${((to - from) / 1048576).toFixed(2)} MiB`);
}
