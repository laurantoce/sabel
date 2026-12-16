import { describe, expect, it } from 'vitest';
import { LABELS, modeClasses } from './labels.ts';
import {
  alphaCoverage,
  argmaxLabels,
  boundingBox,
  coverage,
  cropWithAlpha,
  keepMainRegions,
  maskFromLabels,
  placeMask,
  saliencyMask,
  softenMask,
  toTensorData,
  upsampleAlpha,
  upsampleMask,
  zoomBox
} from './mask.ts';

describe('toTensorData', () => {
  it('normalizes with the ImageNet mean and std, channels first', () => {
    // 2x2: a white pixel, then three pixels of about the mean color.
    const mean = [124, 116, 104, 255];
    const rgba = new Uint8Array([255, 255, 255, 255, ...mean, ...mean, ...mean]);
    const out = toTensorData(rgba, 2);
    expect(out).toHaveLength(12);
    expect(out[0]).toBeCloseTo((1 - 0.485) / 0.229, 4); // R plane, pixel 0
    expect(out[4]).toBeCloseTo((1 - 0.456) / 0.224, 4); // G plane, pixel 0
    expect(out[8]).toBeCloseTo((1 - 0.406) / 0.225, 4); // B plane, pixel 0
    expect(out[1]).toBeCloseTo(0, 1); // R plane, pixel 1
  });
});

describe('labels', () => {
  it('has the 6 classes of sabel-cutout', () => {
    expect(LABELS).toHaveLength(6);
    expect(LABELS[0]).toBe('rest');
  });

  it('picks classes per mode', () => {
    const id = (l: (typeof LABELS)[number]) => LABELS.indexOf(l);
    expect(modeClasses('subject').has(0)).toBe(false);
    expect(modeClasses('upper')).toEqual(new Set([id('top'), id('outer')]));
    expect(modeClasses('lower')).toEqual(new Set([id('bottom')]));
    const full = modeClasses('full');
    for (const l of ['top', 'outer', 'bottom', 'dress', 'shoes'] as const)
      expect(full.has(id(l))).toBe(true);
    expect(full.has(id('rest'))).toBe(false);
  });
});

describe('saliencyMask and alphaCoverage', () => {
  it('min-max normalizes floats to 0..255 and returns zeros for a flat map', () => {
    expect([...saliencyMask(new Float32Array([-1, 0, 1, 3]), 2, 2)]).toEqual([0, 64, 128, 255]);
    expect([...saliencyMask(new Float32Array([2, 2, 2, 2]), 2, 2)]).toEqual([0, 0, 0, 0]);
    expect(alphaCoverage(Uint8Array.from([0, 64, 128, 255]))).toBe(0.5);
  });
});

describe('upsampleAlpha', () => {
  it('bilinearly upsamples a 0..255 alpha map', () => {
    const up = upsampleAlpha(Uint8Array.from([0, 200]), 2, 1, 4, 1);
    expect(up[0]).toBe(0);
    expect(up[3]).toBe(200);
    expect(up[1]).toBeGreaterThan(0);
    expect(up[2]).toBeLessThan(200);
  });
});

describe('zoomBox and placeMask', () => {
  it('returns null when too few garment pixels are present or they already fill the frame', () => {
    expect(zoomBox(new Uint8Array(100), 10, 10, 200, 300)).toBeNull();
    expect(zoomBox(new Uint8Array(100).fill(1), 10, 10, 200, 300)).toBeNull();
  });

  it('crops around garments in photo proportions and ignores isolated specks', () => {
    const labels = new Uint8Array(40 * 40);
    // 10×10 garment block in the center (15..24, 15..24) + one corner speck.
    for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) labels[y * 40 + x] = 1;
    labels[0] = 1;
    const box = zoomBox(labels, 40, 40, 200, 400);
    expect(box).not.toBeNull();
    // Preserves the 1:2 photo aspect ratio (same normalized side on both axes).
    expect(box!.height / box!.width).toBeCloseTo(2, 1);
    expect(box!.x).toBeGreaterThan(30);
    expect(box!.x + box!.width).toBeLessThan(170);

    const placed = placeMask(
      new Uint8Array(2 * 2).fill(255),
      { x: 1, y: 2, width: 2, height: 2 },
      4,
      5
    );
    expect(placed[2 * 4 + 1]).toBe(255);
    expect(placed[3 * 4 + 2]).toBe(255);
    expect(placed[0]).toBe(0);
  });
});

describe('argmaxLabels and maskFromLabels', () => {
  it('takes the strongest class per pixel and turns labels into a mask', () => {
    // 3 classes, 2x1 pixels, laid out [class][pixel].
    const logits = new Float32Array([0.1, 2, /* class 1 */ 3, 0.5, /* class 2 */ 1, 1]);
    const labels = argmaxLabels(logits, 3, 2, 1);
    expect([...labels]).toEqual([1, 0]);
    expect([...maskFromLabels(labels, new Set([1]))]).toEqual([1, 0]);
    expect(coverage(maskFromLabels(labels, new Set([0, 1])))).toBe(1);
  });
});

describe('keepMainRegions', () => {
  // 6x3: a 3x3 block, a 1-pixel speck, a 2x1 pair.
  const mask = Uint8Array.from([
    1,
    1,
    1,
    0,
    0,
    1, //
    1,
    1,
    1,
    0,
    0,
    0, //
    1,
    1,
    1,
    0,
    1,
    1
  ]);

  it('keeps only the largest region at ratio 1', () => {
    const out = keepMainRegions(mask, 6, 3, 1);
    expect(out.reduce((a, b) => a + b, 0)).toBe(9);
    expect(out[5]).toBe(0);
    expect(out[16]).toBe(0);
  });

  it('keeps sizeable companions (a pair of shoes) but not specks', () => {
    const out = keepMainRegions(mask, 6, 3, 0.2);
    expect(out[5]).toBe(0); // the speck, 1/9
    expect(out[16]).toBe(1); // the pair, 2/9
  });

  it('joins diagonal neighbours', () => {
    const diag = Uint8Array.from([1, 0, 0, 1]);
    expect(keepMainRegions(diag, 2, 2, 1)).toEqual(diag);
  });
});

describe('upsampleMask and softenMask', () => {
  it('keeps size ratios and gives a graded edge', () => {
    const up = upsampleMask(Uint8Array.from([1, 0]), 2, 1, 8, 1);
    expect(up).toHaveLength(8);
    expect(up[0]).toBe(255);
    expect(up[7]).toBe(0);
    expect(up.some((v) => v > 0 && v < 255)).toBe(true);
    for (let i = 1; i < 8; i++) expect(up[i]).toBeLessThanOrEqual(up[i - 1]);
  });

  it('steepens the ramp without moving the middle and leaves flat areas alone', () => {
    const flat = new Uint8Array(25).fill(255);
    expect(softenMask(flat, 5, 5).every((v) => v === 255)).toBe(true);
    const ramp = Uint8Array.from([0, 64, 128, 192, 255]);
    const out = softenMask(ramp, 5, 1, 4, 0);
    expect([...out]).toEqual([0, 0, 128, 255, 255]);
  });

  it('blurs a hard edge by the radius', () => {
    const edge = Uint8Array.from([0, 0, 0, 255, 255, 255]);
    const out = softenMask(edge, 6, 1, 1, 1);
    expect(out[0]).toBe(0);
    expect(out[5]).toBe(255);
    expect(out[2]).toBeGreaterThan(0);
    expect(out[3]).toBeLessThan(255);
  });
});

describe('boundingBox and cropWithAlpha', () => {
  const alpha = new Uint8Array(10 * 10);
  for (let y = 4; y <= 5; y++) for (let x = 3; x <= 6; x++) alpha[y * 10 + x] = 255;

  it('wraps the visible pixels with a margin, inside the image', () => {
    expect(boundingBox(alpha, 10, 10, 0)).toEqual({ x: 3, y: 4, width: 4, height: 2 });
    expect(boundingBox(alpha, 10, 10, 0.1)).toEqual({ x: 2, y: 3, width: 6, height: 4 });
    expect(boundingBox(alpha, 10, 10, 1)).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it('is null for an empty mask', () => {
    expect(boundingBox(new Uint8Array(4), 2, 2)).toBeNull();
  });

  it('crops the pixels and writes the mask as alpha', () => {
    const rgba = new Uint8Array(10 * 10 * 4);
    for (let i = 0; i < 100; i++) rgba.set([i, 1, 2, 255], i * 4);
    const out = cropWithAlpha(rgba, alpha, 10, { x: 3, y: 4, width: 4, height: 2 });
    expect(out).toHaveLength(4 * 2 * 4);
    expect([...out.slice(0, 4)]).toEqual([43, 1, 2, 255]);
    expect([...out.slice(-4)]).toEqual([56, 1, 2, 255]);
  });
});
