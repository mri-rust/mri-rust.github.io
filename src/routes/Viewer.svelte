<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonGroup, ToggleButton } from '@lilydesignsystem/svelte-headless';
  import { centre, coordinates, intensity, localPreview, phantom, planes, type Point, type Preview, type Region } from '../lib/phantom';
  import Decoder from '../lib/local.worker.ts?worker&inline';
  import Plane from './Plane.svelte';
  import Contrast from './Contrast.svelte';
  import Playback from './Playback.svelte';
  import RegionTool from './RegionTool.svelte';

  let { point = $bindable(), mask = $bindable(), local = $bindable(), demo = $bindable(), frame = $bindable(), region = $bindable(), decoder = $bindable() }: {
    point: Point; mask: boolean; local: boolean; demo: boolean; frame: number;
    region?: Region;
    decoder?: WebAssembly.Module;
  } = $props();
  let selector: RegionTool | undefined = $state();
  let playing = $state(false);
  let zoom = $state(1);
  let sample = $state.raw<Preview>();
  let selected = $state.raw<Preview>();
  const volume = $derived(selected ?? sample);
  let failed = $state(false);
  let worker = $state.raw<Worker>();
  let contrast = $state.raw<Uint8Array>();
  let controls: Contrast | undefined = $state();
  const disabled = $derived(!volume || !!worker);
  let message = $state('');
  let picker: HTMLInputElement;

  function reset() {
    selector?.clear();
    region = undefined;
    playing = false;
    frame = 0;
    if (selected) controls?.reset();
    contrast = undefined;
    point = centre(volume?.shape);
    zoom = 1;
    mask = false;
  }

  const controller = new AbortController();
  async function load() {
    failed = false;
    sample = undefined;
    try {
      const response = await fetch('/phantom.bin', { signal: controller.signal });
      if (!response.ok) throw new Error('Preview request failed');
      const bytes = await response.arrayBuffer();
      sample = phantom(new Uint8Array(bytes));
    } catch {
      if (!controller.signal.aborted) failed = true;
    }
  }

  function closeLocal() {
    worker?.terminate();
    worker = undefined;
    selected = undefined;
    local = false;
    demo = false;
    message = '';
    reset();
  }

  function reject(reason: string) {
    closeLocal();
    message = reason;
  }

  function openFile() {
    const file = picker.files?.[0];
    picker.value = '';
    if (file) void openPreview(file);
  }

  async function openPreview(file?: File) {
    if (!decoder || worker) return;
    closeLocal();
    if (file && file.size > 64 * 1024 * 1024) return reject('Choose a file of 64 MiB or less.');
    const invalid = file
      ? 'Cannot read this file. Choose a valid 3D or 4D NIfTI-1 image with up to 8,388,608 samples across all frames.'
      : 'Could not generate the 4D demo.';
    try {
      const active = new Decoder();
      worker = active;
      active.onerror = (event) => {
        event.preventDefault();
        if (worker === active) reject(invalid);
      };
      active.onmessage = ({data}: MessageEvent<Uint8Array>) => {
        if (worker !== active) return;
        active.terminate();
        worker = undefined;
        if (data.length === 1 && data[0] === 2) {
          return reject('Use finite samples with a valid qform or sform, known spatial units, no shear and up to 1,024 voxels per spatial axis.');
        }
        try {
          selected = localPreview(data);
          local = !!file;
          demo = !file;
          reset();
        } catch { reject(invalid); }
      };
      const buffer = file ? await file.arrayBuffer().catch(() => undefined) : new ArrayBuffer(0);
      if (worker !== active) return;
      if (!buffer) return reject(invalid);
      const bytes = new Uint8Array(buffer);
      active.postMessage({module:decoder, prefix:new Uint8Array([file ? 0 : 3]), bytes}, [bytes.buffer]);
    } catch { reject(invalid); }
  }

  onMount(() => {
    void load();
    // Finish downloading the decoder before enabling file selection.
    fetch('/local.wasm', {signal: controller.signal})
      .then(res => res.arrayBuffer()).then(bytes => WebAssembly.compile(bytes))
      .then(module => decoder = module)
      .catch(() => message = 'Local viewing is unavailable. Reload the page to retry.');
    window.addEventListener('pagehide', closeLocal);
    return () => {
      window.removeEventListener('pagehide', closeLocal);
      controller.abort();
      worker?.terminate();
    };
  });
</script>

<figure aria-label="Linked MRI viewer" id="viewer">
  <div class="bar">
    <span class="name"><i></i>{#if local}Local <small>· {volume?.series ? '4D' : '3D'}</small>{:else if demo}4D demo{:else}Phantom <small>· Seed 42</small>{/if}</span>
    <div class="tools">
      <ToggleButton label="Show binary mask" bind:pressed={mask} {disabled}>Mask</ToggleButton>
      <ButtonGroup label="Zoom">
        {#each [1, 2, 4] as level}
          <button type="button" aria-pressed={zoom === level} aria-label={'Zoom ' + level + '×'}
            {disabled} onclick={() => zoom = level}>{level}×</button>
        {/each}
      </ButtonGroup>
      <button type="button" aria-label="Reset viewer" title="Reset viewer" {disabled} onclick={reset}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 4v6h6"/><path d="M3 10a9 9 0 1 1 2 8"/>
        </svg>
      </button>
    </div>
  </div>
  {#if worker}
    <div class="status"><span role="status">Reading on this device…</span><button onclick={closeLocal}>Cancel</button></div>
  {:else if failed && !selected}
    <div class="status"><span role="alert">Preview unavailable</span><button onclick={load}>Retry</button></div>
  {:else if volume}
    {#key volume}
      <div class="planes">
        {#each planes(volume) as plane}
          <Plane {plane} {volume} {frame} bind:point {mask} {zoom} {contrast} {region} onerror={() => { closeLocal(); failed = true; }} />
        {/each}
      </div>
      {#if decoder}
        <RegionTool bind:this={selector} {volume} {decoder} {point} {frame} bind:region pause={() => playing = false} />
      {/if}
      {#if volume.series && decoder}
        <Playback {volume} {point} {decoder} bind:frame bind:playing means={region?.result?.means} />
      {/if}
      {#if volume.range && decoder}
        <Contrast bind:this={controls} {decoder} bytes={volume.bytes} range={volume.range} {mask} bind:contrast />
      {/if}
    {/key}
    <figcaption>
      <output aria-label="Selected voxel">
        <span>Voxel <b>{point.join(', ')}</b></span>
        <span>RAS <b>{coordinates(volume, point, decoder)} mm</b></span>
        <span>Intensity <b>{intensity(volume, point, frame)}</b></span>
      </output>
      <p id="viewer-keys">Select a point or use arrow keys. Page Up and Page Down change slices. Enter centres a view.</p>
      {#if !local}<a href="#inspect">Show CLI commands for this {demo ? 'frame' : 'voxel'} ↓</a>{/if}
    </figcaption>
  {:else}
    <div class="status" role="status">Loading synthetic phantom…</div>
  {/if}
  <div class="files">
    <input type="file" accept=".nii,.nii.gz" aria-label="Local NIfTI file" hidden bind:this={picker} onchange={openFile} />
    {#if local || demo}
      <button onclick={closeLocal}>{demo ? 'Close demo' : 'Close file'}</button>
      <span>{demo ? 'Synthetic series' : 'Local preview'} · {volume?.shape.join(' × ')}{volume?.series ? ' × ' + volume.frames : ''} · No upload</span>
    {:else}
      <button disabled={!decoder || !!worker} onclick={() => picker.click()}>Open local file</button>
      <button disabled={!decoder || !!worker} onclick={() => openPreview()}>Try 4D demo</button>
      <span>3D or 4D .nii or .nii.gz · Max 64 MiB · No upload</span>
    {/if}
  </div>
  {#if message}<p class="notice" role="alert">{message}</p>{/if}
</figure>

<style>
  figure { container-type:inline-size; background:#18252d; color:#f9fbfa; margin:0; min-width:0; border-radius:15px; overflow:hidden; box-shadow:0 14px 36px #16252b21; font:13px ui-monospace,monospace }
  .bar,.tools,.name,output,.status { display:flex; align-items:center; gap:10px }
  .bar,output { justify-content:space-between }
  .bar,figcaption { padding:13px 17px }
  .files { display:flex; align-items:center; flex-wrap:wrap; gap:10px; border-top:1px solid #364750; padding:12px 16px; font:13px system-ui,sans-serif; color:#bfd0d9 }
  .files button { font:600 13px system-ui,sans-serif; background:#f5f7f7; color:#14252e; padding:9px 12px; border:0; border-radius:6px; cursor:pointer }
  .files button:hover { background:#ffb091 }
  .files button:disabled { opacity:.6; cursor:wait }
  .notice { margin:0; padding:0 16px 14px; color:#ffbc9d }
  output b { overflow-wrap:anywhere }
  output span { min-width:0 }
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
