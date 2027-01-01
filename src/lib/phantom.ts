export type Point = [number, number, number];
export type Preview = {
  shape: Point;
  spacing: Point;
  // Source axes for right, anterior and superior, and their display signs.
  axes: Point;
  reverse: boolean[];
  world?: number[][];
  bytes: Uint8Array;
};

export const centre = (shape: Point = [128,128,41]): Point =>
  [Math.floor(shape[0]/2), Math.floor(shape[1]/2), Math.floor(shape[2]/2)];

export function phantom(bytes: Uint8Array): Preview {
  if (bytes.length !== 128 * 128 * 41 * 4) throw Error();
  return {shape: [128,128,41], spacing: [1,1,1], axes: [0,1,2], reverse: [false,false,false], bytes};
}

// Only the Rust decoder writes this display buffer. It contains no source text.
export function localPreview(data: Uint8Array): Preview {
  const length = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0,true);
  const info = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)));
  const bytes = data.subarray(4 + length);
  const [x,y,z] = info.shape;
  if (bytes.length !== x*y*z*6) throw Error();
  return {...info, bytes};
}

export function planes({axes,reverse}: Preview) {
  function plane(name: string, labels: string, h: number, v: number, n: number) {
    return {name, labels, across: axes[h], up: axes[v], normal: axes[n], flipX: reverse[h], flipY: reverse[v]};
  }
  return [
    plane('Axial', 'LRAP', 0,1,2),
    plane('Coronal', 'LRSI', 0,2,1),
    plane('Sagittal', 'PASI', 1,2,0)
  ];
}
export type Plane = ReturnType<typeof planes>[number];

export function coordinates({ axes, world }: Preview, point: Point) {
  return world ? world.map((values,i) => Number(values[point[axes[i]]].toFixed(3))).join(', ') : point.join(', ');
}

export function intensity({bytes,shape,world}: Preview, [x, y, z]: Point) {
  const index = x + shape[0] * (y + shape[1] * z);
  if (world) {
    const value = new DataView(bytes.buffer, bytes.byteOffset).getFloat32(6 * index + 2, true);
    return String(Number(value.toPrecision(7)));
  }
  const start = 4 * index;
  return ((bytes[start + 2] + 256 * bytes[start + 3]) / 100).toFixed(2);
}

export function paint(canvas: HTMLCanvasElement, volume: Preview, plane: Plane, slice: number, mask: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error();
  const { across, up, normal, flipX, flipY } = plane;
  const { width, height } = canvas;
  const frame = ctx.createImageData(width, height);
  const { shape, bytes } = volume;
  const stride = [1,shape[0],shape[0]*shape[1]];
  const step = volume.world ? 6 : 4;
  const first = slice * stride[normal] + (flipX ? (width-1)*stride[across] : 0);
  const dx = flipX ? -stride[across] : stride[across];
  let pixel = 0;
  for (let row = 0; row < height; ++row) {
    let voxel = first + (flipY ? row : height-1-row) * stride[up];
    for (let col = 0; col < width; ++col, voxel += dx) {
      const gray = bytes[step * voxel + Number(mask)];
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
