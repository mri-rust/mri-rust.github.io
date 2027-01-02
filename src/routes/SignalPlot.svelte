<script lang="ts">
  import { clamp, signalTrace, type Point, type Preview } from '../lib/phantom';

  let {volume, point, decoder, frame, seek, means}: {
    volume: Preview; point: Point; decoder: WebAssembly.Module;
    means?: Uint8Array;
    frame: number; seek: (index: number) => void;
  } = $props();

  let width = $state(512);
  const last = $derived(volume.frames - 1);
  const trace = $derived(signalTrace(volume, point, decoder, width, means));
  const label = $derived(means ? 'Region mean signal' : 'Voxel signal');
  const flat = $derived(trace.min === trace.max);
  const format = (value: number, digits = 7) => String(Number(value.toPrecision(digits)));
  const digits = $derived(format(trace.min) === format(trace.max) && !flat ? 9 : 7);
  const active = $derived(trace.valueAt(frame));
  const x = (index: number) => 100 * index / last;
  const y = (value: number) => flat ? 50 : 10 + 80 * (trace.max - value) / (trace.max - trace.min);
  // Only the marker moves during playback. Rebuild the path on voxel or viewport changes.
  const line = $derived(trace.indices.map(i => x(i)*10 + ',' + y(trace.valueAt(i))).join(' '));

  function pick(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    const plot = event.currentTarget;
    if (!plot.hasPointerCapture(event.pointerId)) return;
    const rect = plot.getBoundingClientRect();
    seek(Math.round(clamp((event.clientX - rect.left) / rect.width, 1) * last));
  }

  function keydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next = frame;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      case 'ArrowLeft': case 'ArrowDown': next--; break;
      case 'ArrowRight': case 'ArrowUp': next++; break;
      case 'PageDown': next -= 10; break;
      case 'PageUp': next += 10; break;
      default: return;
    }
    event.preventDefault();
    seek(clamp(next, last));
  }
</script>

<div class="signal" role="group" aria-label={label}>
  <div class="title">
    <strong>{label}</strong>
    <span>Intensity <b>{format(active, digits)}</b></span>
  </div>
  <div class="graph">
    <div class="levels">
      {#if flat}
        <span>Constant<br/>{format(trace.min)}</span>
      {:else}
        <button type="button" onclick={() => seek(trace.maxFrame)}
          title={'Jump to frame ' + trace.maxFrame} aria-label={'Max ' + format(trace.max, digits) + ', jump to frame ' + trace.maxFrame}>
          Max <b>{format(trace.max, digits)}</b>
        </button>
        <button type="button" onclick={() => seek(trace.minFrame)}
          title={'Jump to frame ' + trace.minFrame} aria-label={'Min ' + format(trace.min, digits) + ', jump to frame ' + trace.minFrame}>
          Min <b>{format(trace.min, digits)}</b>
        </button>
      {/if}
    </div>
    <div class="plot" bind:clientWidth={width} role="slider" tabindex="0"
      aria-label="Signal frame" aria-valuemin={0} aria-valuemax={last} aria-valuenow={frame}
      aria-valuetext={'Frame ' + frame + ', intensity ' + format(active, digits)}
      onkeydown={keydown}
      onpointerdown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event);
      }}
      onpointermove={pick}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 10H1000M0 90H1000M250 0V100M500 0V100M750 0V100" stroke="#2d444e" />
        {#if trace.min < 0 && trace.max > 0}
          <line x1="0" x2="1000" y1={y(0)} y2={y(0)} stroke="#8096a1" stroke-dasharray="4 4" />
        {/if}
        <polyline points={line} stroke="#79e0ce" stroke-width="2" stroke-linejoin="round" />
      </svg>
      <span class="cursor" aria-hidden="true" style:left={x(frame) + '%'}><i style:top={y(active) + '%'}></i></span>
    </div>
    <div class="axis" aria-hidden="true"><span>Frame 0</span><span>Frame {last}</span></div>
  </div>
  <div class="stats">
    <span>Mean <b>{format(trace.mean)}</b></span>
    <span><abbr title="Population standard deviation">SD</abbr> <b>{format(trace.stdDev)}</b></span>
    <span><abbr title="Temporal signal-to-noise ratio">tSNR</abbr> <b>{trace.tsnr == null ? 'undefined' : format(trace.tsnr)}</b></span>
  </div>
</div>

<style>
  .signal { margin-top:12px; padding:11px 12px; background:#101e26; border-radius:8px; color:#b7cbd4 }
  .title,.axis,.stats { display:flex; align-items:baseline; justify-content:space-between; gap:6px; flex-wrap:wrap }
  strong { color:#f3fafa; font:600 13px system-ui,sans-serif }
  b { color:white; font-weight:500 }
  .title b { color:#ffb598 }
  .graph { display:grid; grid-template-columns:auto minmax(0,1fr); gap:4px 10px; margin:10px 4px 9px 0; font-size:11px }
  .levels { display:flex; flex-direction:column; justify-content:space-between; text-align:right }
  .levels span:only-child { margin:auto }
  .levels button { display:grid; gap:2px; border:1px solid #3e5662; border-radius:5px; padding:3px 6px; background:#1b2e38; font:inherit; text-align:right; color:#b7cbd4; cursor:pointer }
  .levels button:hover { background:#324a56; border-color:#ffae8d }
  .axis { grid-column:2 }
  .plot { height:84px; position:relative; cursor:crosshair; touch-action:none; user-select:none }
  .plot:focus-visible { outline:2px solid #ffad8a; outline-offset:4px }
  svg { display:block; width:100%; height:100%; fill:none }
  svg * { vector-effect:non-scaling-stroke }
  .cursor { position:absolute; top:0; height:100%; width:1px; background:#ff926b; pointer-events:none }
  i { position:absolute; transform:translate(-50%,-50%); height:9px; width:9px; border-radius:50%; background:#ff996d; border:1px solid white }
  abbr { cursor:help; text-underline-offset:3px }
  @container (max-width:415px) {
    .signal { padding:9px; font-size:11px }
    .graph { font-size:10px }
    .stats span { display:grid; gap:4px }
  }
</style>
