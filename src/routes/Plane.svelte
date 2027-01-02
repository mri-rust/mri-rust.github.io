<script lang="ts">
  import { RangeInput } from '@lilydesignsystem/svelte-headless';
  import { clamp, crop, paint, regionRect, type Plane, type Point, type Preview, type Region } from '../lib/phantom';

  let { plane, volume, point = $bindable(), frame, mask, zoom, contrast, region, onerror }: {
    plane: Plane;
    volume: Preview;
    point: Point;
    frame: number;
    mask: boolean;
    zoom: number;
    contrast?: Uint8Array;
    region?: Region;
    onerror: () => void;
  } = $props();

  const { name, across, up, normal, labels, flipX, flipY } = $derived(plane);
  const { shape, spacing } = $derived(volume);
  const width = $derived(shape[across]);
  const height = $derived(shape[up]);
  const slice = $derived(point[normal]);
  const aspect = $derived(width * spacing[across] / (height * spacing[up]));
  const cx = $derived(((flipX ? width-1-point[across] : point[across]) + 0.5) / width);
  const cy = $derived(((flipY ? point[up] : height-1-point[up]) + 0.5) / height);
  // Freeze the zoomed viewport during a drag so the image doesn't chase the pointer.
  let drag = $state<{ id: number; x: number; y: number }>();
  const left = $derived(drag?.x ?? crop(cx, zoom));
  const top = $derived(drag?.y ?? crop(cy, zoom));
  const rect = $derived(region && regionRect(region, point, shape, plane));
  let canvas: HTMLCanvasElement;

  $effect(() => {
    try { paint(canvas, volume, plane, slice, frame, mask, contrast); }
    catch { onerror(); }
  });

  function pick(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    if (drag?.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = left + clamp((event.clientX - rect.left) / rect.width, 1) / zoom;
    const y = top + clamp((event.clientY - rect.top) / rect.height, 1) / zoom;
    const col = clamp(Math.floor(x * width), width - 1);
    const row = clamp(Math.floor(y * height), height - 1);
    point[across] = flipX ? width - 1 - col : col;
    point[up] = flipY ? row : height - 1 - row;
  }

  function keydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const move = (axis: number, delta: number) => {
      point[axis] = clamp(point[axis] + delta, shape[axis] - 1);
    };
    switch (event.key) {
      case 'ArrowLeft': move(across, flipX ? 1 : -1); break;
      case 'ArrowRight': move(across, flipX ? -1 : 1); break;
      case 'ArrowUp': move(up, flipY ? -1 : 1); break;
      case 'ArrowDown': move(up, flipY ? 1 : -1); break;
      case 'PageUp': move(normal, 1); break;
      case 'PageDown': move(normal, -1); break;
      default: return;
    }
    event.preventDefault();
  }
</script>

<div class={['plane', { axial: name === 'Axial' || name === 'Native K' }]}>
  <div class="heading">
    <strong>{name}</strong>
    <span>{(volume.native ? 'IJK' : 'XYZ')[normal]} <b>{slice}</b> / {shape[normal] - 1}</span>
  </div>
  <button type="button" aria-label={name + ' view'} aria-describedby="viewer-keys"
    style:aspect-ratio={aspect} style:max-width={aspect * 360 + 'px'}
    onpointerdown={(e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: left, y: top };
      pick(e);
    }}
    onpointermove={pick}
    onlostpointercapture={(e) => { if (drag?.id === e.pointerId) drag = undefined; }}
    onkeydown={keydown}
    onclick={(e) => {
      if (e.detail === 0) {
        point[across] = Math.floor(width / 2);
        point[up] = Math.floor(height / 2);
      }
    }}>
    <canvas bind:this={canvas} {width} {height} aria-hidden="true"
      style:width={zoom * 100 + '%'} style:height={zoom * 100 + '%'}
      style:left={-left * zoom * 100 + '%'} style:top={-top * zoom * 100 + '%'}></canvas>
    {#if rect}
      <span class={['region', {draft: !region?.end}]} aria-hidden="true"
        style:left={(rect.left-left)*zoom*100+'%'} style:top={(rect.top-top)*zoom*100+'%'}
        style:width={rect.width*zoom*100+'%'} style:height={rect.height*zoom*100+'%'}></span>
    {/if}
    <span class="cross" aria-hidden="true" style:--x={(cx-left)*zoom*100+'%'} style:--y={(cy-top)*zoom*100+'%'}></span>
    <span class="labels" aria-hidden="true">
      <i>{labels[0]}</i><i>{labels[1]}</i><i>{labels[2]}</i><i>{labels[3]}</i>
    </span>
  </button>
  <RangeInput label={name + ' slice'} min={0} max={shape[normal]-1} disabled={shape[normal] === 1} bind:value={point[normal]} />
</div>

<style>
  .plane { display:flex; flex-direction:column; justify-content:center; min-width:0; gap:5px; padding:10px 12px 6px; background:#080e12 }
  .axial { grid-row:span 2 }
  .heading { display:flex; align-items:baseline; justify-content:space-between; gap:5px; font-size:11px; color:#9cadb5; white-space:nowrap }
  strong { font:600 14px system-ui,sans-serif; color:#f0f5f7 }
  b { color:#ff9974; font-weight:600 }
  button { position:relative; display:block; width:100%; padding:0; border:0; background:black; overflow:hidden; cursor:crosshair; touch-action:none; user-select:none; color:#e5edf0; font:inherit }
  button { align-self:center }
  button:focus-visible { outline:2px solid #ff936b; outline-offset:2px }
  canvas { position:absolute; display:block; image-rendering:pixelated }
  .region { position:absolute; pointer-events:none; outline:2px solid #68f4d4; outline-offset:-1px; background:#4beec225; box-shadow:0 0 0 2px #091e21a0 }
  .region.draft { outline-style:dashed }
  .cross,.labels { position:absolute; inset:0; pointer-events:none }
  .cross::before,.cross::after { content:""; position:absolute; display:block; --line:#ff875e; filter:drop-shadow(0 0 1px #32160e) }
  .cross::before { width:100%; height:1px; left:0; top:var(--y); background:linear-gradient(to right,var(--line) calc(var(--x) - 4px),transparent calc(var(--x) - 4px) calc(var(--x) + 4px),var(--line) calc(var(--x) + 4px)) }
  .cross::after { height:100%; width:1px; top:0; left:var(--x); background:linear-gradient(to bottom,var(--line) calc(var(--y) - 4px),transparent calc(var(--y) - 4px) calc(var(--y) + 4px),var(--line) calc(var(--y) + 4px)) }
  i { position:absolute; display:grid; place-items:center; width:15px; height:15px; background:#070d10cc; border-radius:2px; font:11px ui-monospace,monospace }
  i:nth-child(1),i:nth-child(2) { top:calc(50% - 7px) }
  i:nth-child(3),i:nth-child(4) { left:calc(50% - 7px) }
  i:nth-child(1) { left:2px } i:nth-child(2) { right:2px }
  i:nth-child(3) { top:2px } i:nth-child(4) { bottom:2px }
  .plane :global(input) { width:100%; height:24px; margin:0; accent-color:#ff8154; cursor:pointer }
  @container (max-width: 415px) {
    .axial { grid-column:span 2; grid-row:auto }
    .plane { padding-inline:9px }
    .heading { font-size:10px }
    strong { font-size:12px }
  }
  @container (max-width: 350px) { .axial { grid-column:auto } }
</style>
