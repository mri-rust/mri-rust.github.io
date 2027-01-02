<script lang="ts">
  import { onDestroy } from 'svelte';
  import Decoder from '../lib/local.worker.ts?worker&inline';

  let { decoder, bytes, range, mask, contrast = $bindable() }: {
    decoder: WebAssembly.Module;
    bytes: Uint8Array;
    range: [number, number];
    mask: boolean;
    contrast?: Uint8Array;
  } = $props();

  let low = $derived<number | undefined>(range[0]);
  let high = $derived<number | undefined>(range[1]);
  let worker = $state.raw<Worker>();
  let error = $state('');
  const black = $derived(Math.fround(low ?? NaN));
  const white = $derived(Math.fround(high ?? NaN));
  const valid = $derived(Number.isFinite(black) && Number.isFinite(white) && black < white);

  function stop() {
    worker?.terminate();
    worker = undefined;
  }
  onDestroy(stop);

  export function reset() {
    stop();
    error = '';
    low = range[0];
    high = range[1];
    contrast = undefined;
  }

  function failed() {
    stop();
    error = 'Could not adjust contrast. Try Auto or a different window.';
  }

  function apply() {
    if (!valid || worker || mask) return;
    error = '';
    try {
      const prefix = new Uint8Array(13);
      prefix[0] = 2;
      const header = new DataView(prefix.buffer);
      header.setFloat32(1, black, true);
      header.setFloat32(5, white, true);
      header.setUint32(9, bytes.length / 6, true);
      const active = new Decoder();
      worker = active;
      active.onerror = event => {
        event.preventDefault();
        if (worker === active) failed();
      };
      active.onmessage = ({data}: MessageEvent<Uint8Array>) => {
        if (worker !== active) return;
        if (data.length !== bytes.length / 6) return failed();
        contrast = data;
        stop();
      };
      // Keep the original preview available for navigation and immediate reset.
      active.postMessage({module: decoder, prefix, bytes});
    } catch { failed(); }
  }
</script>

<div class="contrast">
  <div class="row" role="group" aria-label="Grayscale window">
    <label>Black <input type="number" step="any" autocomplete="off" bind:value={low} disabled={mask || !!worker} /></label>
    <label>White <input type="number" step="any" autocomplete="off" bind:value={high} disabled={mask || !!worker} /></label>
    <button type="button" disabled={!valid || mask || !!worker} onclick={apply}>{worker ? 'Applying…' : 'Apply'}</button>
    <button type="button" onclick={reset}>Auto</button>
  </div>
  {#if error}
    <span role="alert">{error}</span>
  {:else if mask}
    <span role="status">Turn off Mask to adjust grayscale.</span>
  {:else if !valid}
    <span role="status">{range[0] === range[1] && low === high ? 'Constant image. Choose two different levels.' : 'Enter finite levels with Black below White.'}</span>
  {/if}
</div>

<style>
  .contrast { padding:12px 16px; border-bottom:1px solid #364750; color:#c1d2db; font:13px system-ui,sans-serif }
  .row, label { display:flex; gap:8px; align-items:center }
  .row { flex-wrap:wrap }
  label { flex:1 1 115px; min-width:0 }
  input,button { box-sizing:border-box; font:inherit; height:32px; border-radius:6px; padding:0 8px; color:#fff; border:1px solid #586d78; background:transparent }
  input { background:#080e12; min-width:0; width:100%; font-family:ui-monospace,monospace; color-scheme:dark }
  input:focus-visible { outline:2px solid #ffab88; outline-offset:2px }
  button { cursor:pointer }
  button:hover:enabled { background:#384c57 }
  :disabled { opacity:.6; cursor:default }
  span { display:block; margin-top:8px; color:#ffbc9d }
  @container (max-width:450px) {
    .row { display:grid; grid-template-columns:1fr auto }
    label { display:grid; grid-template-columns:40px minmax(0,1fr) }
    button { grid-column:2 }
    button:first-of-type { grid-row:1 }
  }
</style>
