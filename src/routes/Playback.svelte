<script lang="ts">
  import { RangeInput } from '@lilydesignsystem/svelte-headless';
  import type { Point, Preview } from '../lib/phantom';
  import SignalPlot from './SignalPlot.svelte';

  let {volume, point, decoder, frame = $bindable(), playing = $bindable(), means}: {
    volume: Preview; point: Point; decoder: WebAssembly.Module; frame: number; playing: boolean;
    means?: Uint8Array;
  } = $props();
  const {frames, interval, offset} = $derived(volume);
  const recorded = $derived(interval != null && interval >= 1 / 30 && interval <= 60);
  const period = $derived(recorded && interval ? Math.round(interval * 1000) : 500);
  const seconds = (s: number) => Number(s.toPrecision(7)) + ' s';

  function seek(next: number) {
    playing = false;
    frame = next;
  }

  $effect(() => {
    if (!playing || frames <= 1) return;
    const timer = setInterval(() => frame = (frame + 1) % frames, period);
    return () => clearInterval(timer);
  });
</script>

<svelte:document onvisibilitychange={() => { if (document.hidden) playing = false; }} />

<div class="timeline" role="group" aria-label="Series playback">
  <div class="readout">
    <span>Frame <b>{frame}</b> / {frames - 1}</span>
    {#if interval != null}
      {#if offset != null}<span>Time <b>{seconds(offset + frame * interval)}</b></span>{/if}
      <span>{seconds(interval)} per frame</span>
    {:else}
      <span>Timing unavailable</span>
    {/if}
    {#if !recorded && frames > 1}<span>Preview · 2 fps</span>{/if}
  </div>
  {#if frames > 1}
    <div class="scrub">
      <button type="button" class="play" onclick={() => playing = !playing}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" aria-label="Previous frame" disabled={frame === 0} onclick={() => seek(frame - 1)}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M2 2h2v12H2zM14 2v12L5 8z"/></svg>
      </button>
      <RangeInput label="Frame" min={0} max={frames-1} bind:value={() => frame, seek} />
      <button type="button" aria-label="Next frame" disabled={frame === frames-1} onclick={() => seek(frame + 1)}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2h2v12h-2zM2 2v12l9-6z"/></svg>
      </button>
    </div>
    <SignalPlot {volume} {point} {decoder} {frame} {seek} {means} />
  {/if}
</div>

<style>
  .timeline { padding:12px 16px; background:#23353f; color:#c6d5dc; font-size:12px }
  .readout,.scrub { display:flex; align-items:center; gap:8px }
  .readout { flex-wrap:wrap; justify-content:space-between }
  b { color:white; font-weight:500 }
  .scrub { margin-top:9px }
  button { background:transparent; color:#fff; border:1px solid #617781; border-radius:6px; min-width:32px; height:32px; cursor:pointer; display:grid; place-items:center }
  .play { color:#19252d; background:#ffae8d; border-color:transparent; min-width:60px; font:600 13px system-ui,sans-serif }
  button:hover:enabled { background:#384c57 }
  .play:hover { color:#fff }
  button:disabled { opacity:.45; cursor:default }
  .scrub :global(input) { flex:1; width:100%; min-width:0; height:28px; margin:0 2px; accent-color:#ff8154; cursor:pointer }
</style>
