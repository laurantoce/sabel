import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';

// The cut-out downloads a model and the ONNX Runtime WASM on first use. The tests never reach
// the network: those two URLs are answered here. The runtime is the real one from node_modules
// (so the worker, ONNX Runtime and the pixel pipeline all run for real); the model is a tiny
// network built by hand that "segments" by color: green-ish pixels are Background (class 0),
// the rest is Upper-clothes (class 4), whatever the photo.

const require = createRequire(import.meta.url);
const mjs = readFileSync(require.resolve('onnxruntime-web/ort-wasm-simd-threaded.mjs'));
const wasm = readFileSync(require.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'));

const varint = (n: number) => {
  const out: number[] = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  out.push(n);
  return out;
};
const field = (no: number, wire: number) => varint(no * 8 + wire);
const num = (no: number, n: number) => [...field(no, 0), ...varint(n)];
const bytes = (no: number, b: ArrayLike<number>) => [
  ...field(no, 2),
  ...varint(b.length),
  ...Array.from(b)
];
const text = (no: number, s: string) => bytes(no, Buffer.from(s));

const tensor = (name: string, dims: number[], values: number[]) =>
  bytes(
    5, // GraphProto.initializer
    [
      ...dims.flatMap((d) => num(1, d)),
      ...num(2, 1), // FLOAT
      ...text(8, name),
      ...bytes(9, Buffer.from(new Float32Array(values).buffer))
    ]
  );

const info = (no: number, name: string, dims: number[]) =>
  bytes(no, [
    ...text(1, name),
    ...bytes(
      2,
      bytes(1, [
        ...num(1, 1),
        ...bytes(
          2,
          dims.flatMap((d) => bytes(1, num(1, d)))
        )
      ])
    )
  ]);

function stubModel(): Buffer {
  const classes = 18;
  const weights = new Array(classes * 3).fill(0);
  weights[0 * 3 + 1] = 1; // Background follows the green channel
  weights[4 * 3 + 1] = -1; // Upper-clothes is the opposite
  const bias = new Array(classes).fill(-10);
  bias[0] = 0;
  bias[4] = 0;
  const pool = [
    ...text(1, 'pixel_values'),
    ...text(2, 'pooled'),
    ...text(4, 'AveragePool'),
    ...bytes(5, [...text(1, 'kernel_shape'), ...num(20, 7), ...num(8, 4), ...num(8, 4)]),
    ...bytes(5, [...text(1, 'strides'), ...num(20, 7), ...num(8, 4), ...num(8, 4)])
  ];
  const conv = [
    ...text(1, 'pooled'),
    ...text(1, 'w'),
    ...text(1, 'b'),
    ...text(2, 'logits'),
    ...text(4, 'Conv')
  ];
  const graph = [
    ...bytes(1, pool),
    ...bytes(1, conv),
    ...text(2, 'stub'),
    ...tensor('w', [classes, 3, 1, 1], weights),
    ...tensor('b', [classes], bias),
    ...info(11, 'pixel_values', [1, 3, 512, 512]),
    ...info(12, 'logits', [1, classes, 128, 128])
  ];
  return Buffer.from([...num(1, 8), ...bytes(8, num(2, 13)), ...bytes(7, graph)]);
}

/** A PNG with a red rectangle on white. */
export function rectPng(width: number, height: number, rect: [number, number, number, number]) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // RGB
  const [x0, y0, x1, y1] = rect;
  const raw = Buffer.alloc((width * 3 + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = x0; x < x1 && y >= y0 && y < y1; x++) {
      const at = y * (width * 3 + 1) + 1 + x * 3;
      raw[at + 1] = 0;
      raw[at + 2] = 0;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/** Serves the model and the runtime; `fail` makes both downloads fail (offline). */
export async function stubCutoutAssets(page: Page, options: { fail?: boolean } = {}) {
  const model = stubModel();
  const hits = { model: 0, wasm: 0 };
  await page.route('https://huggingface.co/**', (route) => {
    hits.model++;
    return options.fail
      ? route.abort('internetdisconnected')
      : route.fulfill({ body: model, contentType: 'application/octet-stream' });
  });
  await page.route('https://cdn.jsdelivr.net/**', (route) => {
    const isWasm = route.request().url().endsWith('.wasm');
    if (isWasm) hits.wasm++;
    return options.fail
      ? route.abort('internetdisconnected')
      : route.fulfill(
          isWasm
            ? { body: wasm, contentType: 'application/wasm' }
            : { body: mjs, contentType: 'text/javascript' }
        );
  });
  return hits;
}
