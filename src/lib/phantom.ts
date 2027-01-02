import { run } from './wasi';

export type Point = [number, number, number];
export type Region = {
  start: Point;
  end?: Point;
  result?: { count: number; volume: number; means: Uint8Array };
};
export type Preview = {
  shape: Point;
  frames: number;
  series: boolean;
  interval?: number | null;
  offset?: number | null;
  spacing: Point;
  // Source axes for right, anterior and superior, and their display signs.
  axes: Point;
  reverse: boolean[];
  native?: boolean;
  world?: number[];
  voxelMm3?: number;
  range?: [number, number];
  bytes: Uint8Array;
};

export const centre = (shape: Point = [128,128,41]): Point =>
  [Math.floor(shape[0]/2), Math.floor(shape[1]/2), Math.floor(shape[2]/2)];

export function phantom(bytes: Uint8Array): Preview {
  if (bytes.length !== 128 * 128 * 41 * 4) throw Error();
  return {shape: [128,128,41], frames: 1, series: false, spacing: [1,1,1], axes: [0,1,2], reverse: [false,false,false], bytes};
}

// Only the Rust decoder writes this display buffer. It contains no source text.
export function localPreview(data: Uint8Array): Preview {
  const length = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0,true);
  const info = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)));
  const bytes = data.subarray(4 + length);
  const [x,y,z] = info.shape;
  if (!Number.isInteger(info.frames) || info.frames < 1 || bytes.length !== x*y*z*info.frames*6 ||
      info.world.length !== 96 || info.range.length !== 2) throw Error();
  return {...info, bytes};
}

export function planes({axes,reverse,native}: Preview) {
  function plane(name: string, labels: string | string[], h: number, v: number, n: number) {
    return {name, labels, across: axes[h], up: axes[v], normal: axes[n], flipX: reverse[h], flipY: native || reverse[v]};
  }
  if (native) return [
    plane('Native K', ['−i','+i','−j','+j'], 0,1,2),
    plane('Native J', ['−i','+i','−k','+k'], 0,2,1),
    plane('Native I', ['−j','+j','−k','+k'], 1,2,0)
  ];
  return [
    plane('Axial', 'LRAP', 0,1,2),
    plane('Coronal', 'LRSI', 0,2,1),
    plane('Sagittal', 'PASI', 1,2,0)
  ];
}
export type Plane = ReturnType<typeof planes>[number];

export function coordinates({world}: Preview, point: Point, decoder?: WebAssembly.Module) {
  if (!world) return point.join(', ');
  if (!decoder) throw Error();
  const request = new Uint8Array(7);
  request[0] = 1;
  const indices = new DataView(request.buffer);
  point.forEach((index, i) => indices.setUint16(1 + 2*i, index, true));
  const bytes = run(decoder, request, new Uint8Array(world));
  const ras = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [0,8,16].map(offset => Number(ras.getFloat64(offset, true).toFixed(3))).join(', ');
}

function sampleIndex(shape: Point, [x,y,z]: Point, time: number) {
  return x + shape[0] * (y + shape[1] * (z + shape[2] * time));
}

export function intensity({bytes,shape,world}: Preview, point: Point, time: number) {
  const index = sampleIndex(shape, point, time);
  if (world) {
    const value = new DataView(bytes.buffer, bytes.byteOffset).getFloat32(6 * index + 2, true);
    return String(Number(value.toPrecision(7)));
  }
  const start = 4 * index;
  return ((bytes[start + 2] + 256 * bytes[start + 3]) / 100).toFixed(2);
}

type Trace = {
  minFrame: number; maxFrame: number;
  min: number; max: number; mean: number; stdDev: number; tsnr: number | null;
  indices: number[];
};

// Relay the selected voxel's original four-byte records to Rust. Never copy
// the full series or use the displayed gray and mask bytes for the signal.
export function signalTrace({bytes,shape,frames}: Preview, point: Point, decoder: WebAssembly.Module, width: number, means?: Uint8Array) {
  const prefix = new Uint8Array(5);
  prefix[0] = 4;
  const header = new DataView(prefix.buffer);
  header.setUint16(1, frames, true);
  header.setUint16(3, Math.min(1024, Math.max(1, width)), true);
  const packed = means ?? new Uint8Array(4 * frames);
  const samples = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  if (!means) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const stride = 6 * shape[0] * shape[1] * shape[2];
    const first = 6 * sampleIndex(shape, point, 0) + 2;
    for (let i = 0; i < frames; i++) {
      samples.setUint32(4*i, data.getUint32(first + i*stride, true), true);
    }
  }
  const response = run(decoder, prefix, packed);
  const trace: Trace = JSON.parse(new TextDecoder().decode(response));
  return {...trace, valueAt: (i: number) => samples.getFloat32(4*i, true)};
}

// Project inclusive voxel indices onto the displayed slice's pixel edges.
export function regionRect(region: Region, point: Point, shape: Point, plane: Plane) {
  const {across, up, normal, flipX, flipY} = plane;
  const end = region.end ?? point;
  const low = (i: number) => Math.min(region.start[i], end[i]);
  const high = (i: number) => Math.max(region.start[i], end[i]);
  if (point[normal] < low(normal) || point[normal] > high(normal)) return;
  const edge = (i: number, reverse: boolean) => (reverse ? shape[i] - 1 - high(i) : low(i)) / shape[i];
  const span = (i: number) => (high(i) - low(i) + 1) / shape[i];
  return {left:edge(across,flipX), top:edge(up,!flipY), width:span(across), height:span(up)};
}

export function paint(canvas: HTMLCanvasElement, volume: Preview, plane: Plane, slice: number, time: number, mask: boolean, contrast?: Uint8Array) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error();
  const { across, up, normal, flipX, flipY } = plane;
  const { width, height } = canvas;
  const frame = ctx.createImageData(width, height);
  const { shape, bytes } = volume;
  const stride = [1,shape[0],shape[0]*shape[1]];
  const step = volume.world ? 6 : 4;
  const first = time * stride[2] * shape[2] + slice * stride[normal] + (flipX ? (width-1)*stride[across] : 0);
  const dx = flipX ? -stride[across] : stride[across];
  let pixel = 0;
  for (let row = 0; row < height; ++row) {
    let voxel = first + (flipY ? row : height-1-row) * stride[up];
    for (let col = 0; col < width; ++col, voxel += dx) {
      const gray = contrast && !mask ? contrast[voxel] : bytes[step * voxel + Number(mask)];
      frame.data[pixel++] = gray;
      frame.data[pixel++] = gray;
      frame.data[pixel++] = gray;
      frame.data[pixel++] = 255;
    }
  }
  ctx.putImageData(frame, 0, 0);
}

export function clamp(n: number, max: number) {
  return Math.min(max, Math.max(0, n));
}

export function crop(position: number, zoom: number) {
  return clamp(position - 0.5 / zoom, 1 - 1 / zoom);
}
