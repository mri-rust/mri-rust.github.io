<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Point, Preview, Region } from '../lib/phantom';
  import Decoder from '../lib/local.worker.ts?worker&inline';

  let { volume, point, decoder, frame, region = $bindable(), pause }: {
    volume: Preview; point: Point; decoder: WebAssembly.Module;
    frame: number; region?: Region; pause: () => void;
  } = $props();
  let worker = $state.raw<Worker>();
  let failed = $state(false);
  const format = (value: number) => Number(value.toPrecision(7));
  const result = $derived(region?.result);
  const signal = $derived(result && new DataView(result.means.buffer, result.means.byteOffset, result.means.byteLength));

  function stop() {
    worker?.terminate();
    worker = undefined;
  }
  onDestroy(stop);

  export function clear() {
    stop();
    region = undefined;
    failed = false;
  }

  function start() {
    pause();
    region = {start: [...point]};
  }

  function measure() {
    if (!region || worker) return;
    pause();
    failed = false;
    const start = region.start;
    const end: Point = [...point];
    region = {start, end};
    function fail() {
      stop();
      region = {start};
      failed = true;
    }
    try {
      const prefix = new Uint8Array(volume.world ? 29 : 13);
      prefix[0] = volume.world ? 5 : 6;
      const header = new DataView(prefix.buffer);
      [...start, ...end].forEach((n,i) => header.setUint16(1 + 2*i,n,true));
      if (volume.world) {
        if (!volume.voxelMm3) throw Error();
        [...volume.shape,volume.frames].forEach((n,i) => header.setUint16(13 + 2*i,n,true));
        header.setFloat64(21,volume.voxelMm3,true);
      }
      const active = new Decoder();
      worker = active;
      active.onerror = event => {
        event.preventDefault();
        if (worker === active) fail();
      };
      active.onmessage = ({data}: MessageEvent<Uint8Array>) => {
        if (worker !== active) return;
        if (data.length !== 12 + 4 * volume.frames) return fail();
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        region = { start, end, result: {
          count: view.getUint32(0,true), volume: view.getFloat64(4,true), means: data.subarray(12)
        }};
        stop();
      };
      active.postMessage({module:decoder, prefix, bytes:volume.world ? volume.bytes : new Uint8Array()});
    } catch { fail(); }
  }
</script>

<div class="tool" role="group" aria-label="Region of interest">
  {#if region}
    <div class="row">
      <span class="corners">{region.start.join(', ')} → {(region.end ?? point).join(', ')}</span>
      {#if !region.end}<button class="measure" onclick={measure}>Measure</button>{/if}
      <button onclick={clear}>{result ? 'Clear region' : 'Cancel region'}</button>
    </div>
    {#if result && signal}
      <div class="values">
        <span><b>{result.count}</b> {result.count === 1 ? 'voxel' : 'voxels'}</span>
        <span><b>{format(result.volume)}</b> mm³</span>
        <span>Region mean <b>{format(signal.getFloat32(4 * frame,true))}</b></span>
      </div>
    {:else if worker}
      <span role="status">Measuring on this device…</span>
    {:else}
      <span>Move the crosshair to the opposite corner, then select Measure. Both corners are included.</span>
    {/if}
    {#if failed}<span role="alert">Could not measure the region. Try again or reload the viewer.</span>{/if}
  {:else}
    <div class="row">
      <button onclick={start}>Start region</button>
      <span>Use the crosshair as the first corner of a 3D box.</span>
    </div>
  {/if}
</div>

<style>
  .tool { display:grid; gap:9px; padding:11px 16px; border-bottom:1px solid #364750; font:13px/1.4 system-ui,sans-serif; color:#c1d2db }
  .row,.values { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
  .row span { flex:1 1 150px }
  .corners,.values { font:12px ui-monospace,monospace }
  .corners { color:#79e0ce }
  .values { justify-content:space-between }
  b { color:#fff; font-weight:500 }
  button { border-radius:6px; border:1px solid #617781; padding:6px 10px; background:transparent; color:#fff; font:inherit; cursor:pointer }
  .measure { color:#101e26; background:#79e0ce; border-color:transparent; font-weight:600 }
  button:hover { color:white; background:#384c57 }
  [role=alert] { color:#ffbc9d }
</style>
