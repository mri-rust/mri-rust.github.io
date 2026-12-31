<script lang="ts">
  import { onMount } from 'svelte';
  let canvas: HTMLCanvasElement;
  let slice = $state(21);
  let cutoff = $state(false);
  let volume = $state<Uint8Array>();
  let failed = $state(false);

  onMount(() => {
    fetch('/phantom.u8')
      .then(res => res.arrayBuffer())
      .then(buffer => {
        if (buffer.byteLength !== 128 * 128 * 41) throw Error('Missing phantom');
        volume = new Uint8Array(buffer);
      })
      .catch(() => failed = true);
  });

  $effect(() => {
    if (!volume) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(128, 128);
    const start = (slice - 1) * 128 * 128;
    for (let i = 0; i < 128 * 128; ++i) {
      const n = volume[start + i];
      const v = cutoff ? (n >= 128 ? 255 : 0) : n;
      pixels.data.set([v,v,v,255], i*4);
    }
    ctx.putImageData(pixels,0,0);
  });
</script>

<figure>
  <div class="bar">
    <span><i></i> Synthetic phantom</span>
    <button aria-pressed={cutoff} onclick={() => cutoff = !cutoff}>Mask {cutoff ? 'on' : 'off'}</button>
  </div>
  <div class="scan">
    <span class="left">128 × 128<br/>AXIAL</span>
    <canvas bind:this={canvas} width="128" height="128" aria-label="Axial slice of a synthetic volume"></canvas>
    {#if failed}<p>Preview unavailable</p>{/if}
    <span class="right">SEED 42</span>
  </div>
  <figcaption>
    <label for="slice">Slice</label>
    <input id="slice" type="range" min="1" max="41" bind:value={slice} />
    <output for="slice">{String(slice).padStart(2,'0')} / 41</output>
  </figcaption>
</figure>

<style>
  figure { background:#090e12; color:#f9fbfa; margin:0; border-radius:14px; overflow:hidden; box-shadow:0 12px 32px #16252b18; font:13px ui-monospace,monospace }
  .bar, figcaption { display:flex; align-items:center; gap:16px; justify-content:space-between; padding:14px 22px; background:#192329 }
  i { display:inline-block; width:8px; height:8px; border-radius:50%; background:#ff7952; margin-right:5px }
  button { background:transparent; color:white; font:inherit; border:1px solid #637278; border-radius:6px; padding:5px 9px; cursor:pointer }
  button:hover,button[aria-pressed=true] { background:#fff; color:#101b22 }
  input { flex:1; min-width:0; cursor:pointer; accent-color:#ff7952 }
  .scan { display:grid; place-items:center; position:relative; padding:8px; background:black }
  canvas { width:min(78%,310px); display:block }
  .scan span { position:absolute; font-size:11px; line-height:1.6; color:#adbcc1 }
  .left { top:14px; left:18px }
  .right { bottom:14px; right:18px }
  p { position:absolute; background:black }
  figcaption { padding-block:20px }
  @media(max-width:420px){ .bar,figcaption { padding:13px; gap:8px; font-size:12px } }
</style>
