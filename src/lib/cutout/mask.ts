// Pure pixel math for the cut-out, so it can be tested on tiny arrays. Masks are Uint8Array,
// row by row, 0 = out and 255 = in (binary masks use 0 and 1).

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** RGBA pixels (already resized to the model size) to a normalized NCHW float32 tensor. */
export function toTensorData(rgba: Uint8ClampedArray | Uint8Array, size: number): Float32Array {
  const plane = size * size;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) out[c * plane + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  }
  return out;
}

/** Winning class per pixel from logits laid out [classes][h][w]. */
export function argmaxLabels(
  logits: Float32Array,
  classes: number,
  width: number,
  height: number
): Uint8Array {
  const plane = width * height;
  const out = new Uint8Array(plane);
  for (let i = 0; i < plane; i++) {
    let best = 0;
    let bestValue = logits[i];
    for (let c = 1; c < classes; c++) {
      const v = logits[c * plane + i];
      if (v > bestValue) {
        bestValue = v;
        best = c;
      }
    }
    out[i] = best;
  }
  return out;
}

/** 1 where the label is one of `classes`. */
export function maskFromLabels(labels: Uint8Array, classes: Set<number>): Uint8Array {
  const out = new Uint8Array(labels.length);
  for (let i = 0; i < labels.length; i++) out[i] = classes.has(labels[i]) ? 1 : 0;
  return out;
}

/** Share of pixels that are set. */
export function coverage(mask: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) n++;
  return mask.length ? n / mask.length : 0;
}

/** Keeps the largest connected region (8-neighbours) and any other one at least `minRatio` of
 *  its size, so specks go but a pair of shoes or a hat stays. */
export function keepMainRegions(
  mask: Uint8Array,
  width: number,
  height: number,
  minRatio = 0.1
): Uint8Array {
  const region = new Int32Array(mask.length); // 0 = none, else region number
  const sizes: number[] = [0];
  const stack = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || region[start]) continue;
    const id = sizes.length;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    region[start] = id;
    while (top) {
      const p = stack[--top];
      size++;
      const x = p % width;
      const y = (p - x) / width;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const q = ny * width + nx;
          if (mask[q] && !region[q]) {
            region[q] = id;
            stack[top++] = q;
          }
        }
      }
    }
    sizes.push(size);
  }
  const limit = Math.max(...sizes) * minRatio;
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) if (region[i] && sizes[region[i]] >= limit) out[i] = 1;
  return out;
}

/** Bilinear upsample of a binary mask to 0..255, so the edge is smooth instead of blocky. */
export function upsampleMask(
  mask: Uint8Array,
  width: number,
  height: number,
  toWidth: number,
  toHeight: number
): Uint8Array {
  const out = new Uint8Array(toWidth * toHeight);
  const sx = width / toWidth;
  const sy = height / toHeight;
  for (let y = 0; y < toHeight; y++) {
    const fy = Math.min(Math.max((y + 0.5) * sy - 0.5, 0), height - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(y0 + 1, height - 1);
    const wy = fy - y0;
    for (let x = 0; x < toWidth; x++) {
      const fx = Math.min(Math.max((x + 0.5) * sx - 0.5, 0), width - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(x0 + 1, width - 1);
      const wx = fx - x0;
      const top = mask[y0 * width + x0] * (1 - wx) + mask[y0 * width + x1] * wx;
      const bottom = mask[y1 * width + x0] * (1 - wx) + mask[y1 * width + x1] * wx;
      out[y * toWidth + x] = Math.round((top * (1 - wy) + bottom * wy) * 255);
    }
  }
  return out;
}

/** Narrows the soft ramp of an upsampled mask around 128 (`gain` times steeper), then blurs it
 *  by `radius` pixels (separable box blur, two passes): a clean edge about 2*radius wide. */
export function softenMask(
  alpha: Uint8Array,
  width: number,
  height: number,
  gain = 4,
  radius = 1
): Uint8Array {
  const sharp = new Uint8Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    sharp[i] = Math.min(255, Math.max(0, Math.round((alpha[i] - 128) * gain + 128)));
  }
  if (radius < 1) return sharp;
  return boxBlur(boxBlur(sharp, width, height, radius, true), width, height, radius, false);
}

function boxBlur(
  src: Uint8Array,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean
): Uint8Array {
  const out = new Uint8Array(src.length);
  const length = horizontal ? width : height;
  const lines = horizontal ? height : width;
  const step = horizontal ? 1 : width;
  const lineStep = horizontal ? width : 1;
  for (let l = 0; l < lines; l++) {
    const base = l * lineStep;
    let sum = 0;
    for (let i = -radius; i <= radius; i++)
      sum += src[base + Math.min(Math.max(i, 0), length - 1) * step];
    for (let i = 0; i < length; i++) {
      out[base + i * step] = Math.round(sum / (2 * radius + 1));
      sum += src[base + Math.min(i + radius + 1, length - 1) * step];
      sum -= src[base + Math.max(i - radius, 0) * step];
    }
  }
  return out;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bounding box of the pixels above `threshold`, grown by `margin` (a share of the longer
 *  side) and kept inside the image. `null` when nothing is visible. */
export function boundingBox(
  alpha: Uint8Array,
  width: number,
  height: number,
  margin = 0.02,
  threshold = 8
): Box | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = Math.round(Math.max(width, height) * margin);
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  return {
    x,
    y,
    width: Math.min(width, maxX + pad + 1) - x,
    height: Math.min(height, maxY + pad + 1) - y
  };
}

/** The `box` part of an RGBA image with `alpha` as its alpha channel. */
export function cropWithAlpha(
  rgba: Uint8ClampedArray | Uint8Array,
  alpha: Uint8Array,
  width: number,
  box: Box
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const from = (box.y + y) * width + box.x + x;
      const to = (y * box.width + x) * 4;
      out[to] = rgba[from * 4];
      out[to + 1] = rgba[from * 4 + 1];
      out[to + 2] = rgba[from * 4 + 2];
      out[to + 3] = alpha[from];
    }
  }
  return out;
}
