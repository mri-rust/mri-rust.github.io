<script lang="ts">
  import { run } from '../lib/wasi';

  let { decoder }: { decoder?: WebAssembly.Module } = $props();
  let ti = $state(0);
  let reference = $state<HTMLCanvasElement>();
  let selected = $state<HTMLCanvasElement>();

  function simulate(module: WebAssembly.Module | undefined, ms: number) {
    if (!module) return;
    try {
      const bytes = run(module, new Uint8Array([7, ms & 255, ms >> 8]), new Uint8Array());
      if (bytes.length !== 20 + 128 * 128) return;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const image = new ImageData(128, 128);
      for (let i = 20, p = 0; i < bytes.length; i++, p += 4) {
        image.data.fill(bytes[i], p, p + 3);
        image.data[p + 3] = 255;
      }
      return {
        time: Number(view.getFloat64(0, true).toFixed(2)),
        values: [8,12,16].map(offset => view.getFloat32(offset,true).toFixed(4)),
        image
      };
    } catch { return; }
  }

  const early = $derived(simulate(decoder, 1000));
  const current = $derived(simulate(decoder, ti));
  $effect(() => {
    if (early) reference?.getContext('2d')?.putImageData(early.image, 0, 0);
    if (current) selected?.getContext('2d')?.putImageData(current.image, 0, 0);
  });
</script>

<section id="flair" aria-labelledby="flair-title">
  <div>
    <p class="eyebrow">Synthetic MRI · Development branch</p>
    <h2 id="flair-title">Explore FLAIR</h2>
    <p>Fluid-attenuated inversion recovery uses the delay after an inversion pulse to suppress fluid signal. Move the inversion time (TI) to see the two cavities darken and brighten again.</p>
    <p>Choose <strong>Null fluid</strong> to calculate the delay for this phantom’s fluid T1 of 4,000 ms. Repetition time is 9,000 ms and echo time is 100 ms. Both images use the same contrast window.</p>
    <p>This ideal model uses synthetic data only. See the
      <a href="https://github.com/mri-rust/mri-rust/blob/main/spec/index.md#flair-simulation">equation, assumptions and map inputs</a>.</p>
  </div>
  <div class="experiment">
    {#if early && current}
      <div class="pair">
        <figure>
          <canvas bind:this={reference} width="128" height="128" aria-label="Synthetic reference at 1000 ms"></canvas>
          <figcaption>Reference · 1000 ms</figcaption>
        </figure>
        <figure>
          <canvas bind:this={selected} width="128" height="128" aria-label="Synthetic FLAIR at selected TI"></canvas>
          <figcaption>{ti ? 'Selected' : 'Fluid null'} · {current.time} ms</figcaption>
        </figure>
      </div>
      <div class="controls">
        <div class="row">
          <label for="inversion">Inversion time (TI)</label>
          <button onclick={() => ti = 0}>Null fluid</button>
        </div>
        <input id="inversion" type="range" min="500" max="4000" step="1"
          value={Math.round(current.time)} aria-valuetext={current.time+' milliseconds'}
          oninput={event => ti = event.currentTarget.valueAsNumber} />
        <div class="row scale"><span>500 ms</span><span>4000 ms</span></div>
        <div class="values">
          {#each ['Fluid','Inner tissue','Long-T2 focus'] as label, index}
            <span>{label}<b>{current.values[index]}</b></span>
          {/each}
        </div>
      </div>
      <pre><code><span># Recreate with the GitHub build</span>
mri fake --flair{ti ? ' --ti-ms '+ti : ''} \
  --shape 128,128,41 -o flair.nii.gz</code></pre>
    {:else}
      <p>Reload the page if the Rust simulation does not appear.</p>
    {/if}
  </div>
</section>

<style>
  .experiment { min-width:0; background:#17252d; color:#f5f8f9; border-radius:12px; overflow:hidden; align-self:start }
  .pair,.values { display:grid; grid-template-columns:1fr 1fr; gap:1px; background:#354650 }
  figure { margin:0; background:#030609; padding:8px }
  canvas { width:100%; display:block; image-rendering:pixelated }
  figcaption { text-align:center; font-size:clamp(11px,1.4vw,14px); color:#cbdce1; padding:5px 0 }
  .controls { padding:14px 20px 18px; font-size:14px }
  .row { display:flex; justify-content:space-between; gap:8px; align-items:center }
  input { accent-color:#ff8355; margin:12px 0 0; width:100% }
  .scale { font:12px ui-monospace,monospace; color:#bbcdd4 }
  button { font:inherit; font-weight:600; border:0; border-radius:6px; padding:6px 12px; color:#12232a; background:#79e0ce; cursor:pointer }
  button:hover { background:#a0f4e4 }
  .values { grid-template-columns:repeat(3,1fr); margin-top:16px; background:inherit; color:#bbcdd4; font-size:13px; gap:6px }
  b { display:block; color:white; font:16px ui-monospace,monospace; margin-top:4px }
  pre { border-top:1px solid #354650; font-size:13px; border-radius:0; padding:14px 20px; white-space:pre-wrap }
</style>
