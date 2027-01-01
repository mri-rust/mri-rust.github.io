<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonGroup, ToggleButton } from '@lilydesignsystem/svelte-headless';
  import { byteLength, centre, intensity, planes, type Point } from '../lib/phantom';
  import Plane from './Plane.svelte';

  let { point = $bindable(), mask = $bindable() }: { point: Point; mask: boolean } = $props();
  let zoom = $state(1);
  let volume = $state.raw<Uint8Array>();
  let failed = $state(false);

  function reset() {
    point = centre();
    zoom = 1;
    mask = false;
  }

  const controller = new AbortController();
  async function load() {
    failed = false;
    volume = undefined;
    try {
      const response = await fetch('/phantom.bin', { signal: controller.signal });
      if (!response.ok) throw new Error('Preview request failed');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== byteLength) throw new Error('Incomplete preview');
      volume = new Uint8Array(bytes);
    } catch {
      if (!controller.signal.aborted) failed = true;
    }
  }

  onMount(() => {
    void load();
    return () => controller.abort();
  });
</script>

<figure aria-label="Linked MRI viewer" id="viewer">
  <div class="bar">
    <span class="name"><i></i>Phantom <small>· Seed 42</small></span>
    <div class="tools">
      <ToggleButton label="Show binary mask" bind:pressed={mask} disabled={!volume || failed}>Mask</ToggleButton>
      <ButtonGroup label="Zoom">
        {#each [1, 2, 4] as level}
          <button type="button" aria-pressed={zoom === level} aria-label={'Zoom ' + level + '×'}
            disabled={!volume || failed} onclick={() => zoom = level}>{level}×</button>
        {/each}
      </ButtonGroup>
      <button type="button" aria-label="Reset viewer" title="Reset viewer" disabled={!volume || failed} onclick={reset}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 4v6h6"/><path d="M3 10a9 9 0 1 1 2 8"/>
        </svg>
      </button>
    </div>
  </div>
  {#if failed}
    <div class="status"><span role="alert">Preview unavailable</span><button onclick={load}>Retry</button></div>
  {:else if volume}
    <div class="planes">
      {#each planes as plane}
        <Plane {plane} {volume} bind:point {mask} {zoom} onerror={() => failed = true} />
      {/each}
    </div>
    <figcaption>
      <output aria-label="Selected voxel">
        <span>Voxel <b>{point.join(', ')}</b></span>
        <span>RAS <b>{point.join(', ')} mm</b></span>
        <span>Intensity <b>{intensity(volume, point)}</b></span>
      </output>
      <p id="viewer-keys">Select a point or use arrow keys. Page Up and Page Down change slices. Enter centres a view.</p>
      <a href="#inspect">Show CLI commands for this voxel ↓</a>
    </figcaption>
  {:else}
    <div class="status" role="status">Loading synthetic phantom…</div>
  {/if}
</figure>

<style>
  figure { container-type:inline-size; background:#18252d; color:#f9fbfa; margin:0; min-width:0; border-radius:15px; overflow:hidden; box-shadow:0 14px 36px #16252b21; font:13px ui-monospace,monospace }
  .bar,.tools,.name,output,.status { display:flex; align-items:center; gap:10px }
  .bar,output { justify-content:space-between }
  .bar,figcaption { padding:13px 17px }
  .name { font:600 15px system-ui,sans-serif; gap:6px }
  small { font:13px ui-monospace,monospace; color:#c1d2db }
  i { width:8px; height:8px; border-radius:50%; background:#ff7952; margin-right:3px }
  .tools :global(button),.status button { display:inline-grid; place-items:center; color:inherit; background:transparent; border:1px solid #586d78; border-radius:6px; font:inherit; padding:0 9px; min-height:32px; cursor:pointer }
  .tools :global(button:hover:not(:disabled)),.status button:hover { background:#384c57 }
  figure :global(button:focus-visible) { outline:2px solid #ffab88; outline-offset:2px }
  figure :global(button[aria-pressed=true]) { background:#f3f6f5; color:#12212a }
  figure :global(button[aria-pressed=true]:hover:not(:disabled)) { background:#ffb091; color:#12212a }
  .tools :global(.button-group) { display:flex }
  .tools :global(.button-group button) { border-radius:0 }
  .tools :global(.button-group button:first-child) { border-radius:6px 0 0 6px }
  .tools :global(.button-group button:last-child) { border-radius:0 6px 6px 0 }
  .tools :global(.button-group button + button) { border-left:0 }
  .planes { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.1fr); gap:1px; background:#30414b }
  .status { min-height:310px; justify-content:center; background:#080e12 }
  output { color:#b7c9d2; font-size:12px; gap:8px; flex-wrap:wrap }
  output span { display:grid; gap:4px }
  b { color:#fff; font-size:14px; font-weight:500 }
  p { color:#b7c9d2; font:13px/1.45 system-ui,sans-serif; margin:12px 0 0 }
  a { display:inline-block; font:600 13px system-ui,sans-serif; color:#ffae8d; margin-top:8px; text-underline-offset:3px }
  a:hover { color:white }
  @container (max-width:415px) {
    .bar,figcaption { padding:11px }
    .planes { grid-template-columns:repeat(2,minmax(0,1fr)) }
    .tools { gap:5px }
    .name { font-size:13px }
    small { display:none }
    .tools :global(button) { padding-inline:7px }
    output,b { font-size:11px }
  }
  @container (max-width:350px) {
    .name { font-size:12px; gap:0 }
    .tools :global(button) { padding-inline:5px; font-size:12px }
    .planes { grid-template-columns:minmax(0,1fr) }
  }
</style>
