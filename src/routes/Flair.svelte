<script lang="ts">
  import { run } from '../lib/wasi';
  import FlairComparison from './FlairComparison.svelte';

  let { decoder }: { decoder?: WebAssembly.Module } = $props();
  let ti = $state(0);
  let percent = $state(100);
  // Reserve 1500, 2000 and 3000 ms in the eight-row synthetic table.
  const initialHoldouts = 0b00101100;
  let reserved = $state(initialHoldouts);
  let testEach = $state(false);
  let reference = $state<HTMLCanvasElement>();
  let selected = $state<HTMLCanvasElement>();

  const display = (ms: number) => Number(ms.toFixed(2));
  const x = (ms: number) => (ms - 500) / 10;
  const y = (signal: number) => 60 - signal * 80;
  function simulate(module: WebAssembly.Module | undefined, ms: number, factor: number) {
    if (!module) return;
    try {
      const request = new Uint8Array(10);
      request.set([7, factor]);
      new DataView(request.buffer).setFloat64(2, ms, true);
      const bytes = run(module, request, new Uint8Array());
      const count = 351;
      const pixels = 36 + count * 4;
      if (bytes.length !== pixels + 128 * 128) return;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const image = new ImageData(128, 128);
      for (let i = pixels, p = 0; i < bytes.length; i++, p += 4) {
        image.data.fill(bytes[i], p, p + 3);
        image.data[p + 3] = 255;
      }
      return {
        time: view.getFloat64(0, true),
        nullTime: view.getFloat64(8, true),
        signed: view.getFloat64(16, true),
        values: [24,28,32].map(offset => view.getFloat32(offset,true).toFixed(4)),
        curve: Array.from({length: count}, (_,i) =>
          i + ',' + y(view.getFloat32(36 + i * 4, true)).toFixed(4)).join(' '),
        image
      };
    } catch { return; }
  }

  const early = $derived(simulate(decoder, 1000, 100));
  const current = $derived(simulate(decoder, ti, percent));
  function changeFactor(value: number) {
    // Hold the exact previous TI until the user requests a new fluid null.
    if (current) ti = current.time;
    percent = value;
  }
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
    <p>Lower the <strong>inversion factor</strong> from 1.00 to 0.80. The delay stays fixed and some fluid signal returns. Choose <strong>Null fluid</strong> to find the new delay where the curve crosses zero.</p>
    <p>The graph shows signed signal. The images show magnitude, so signal on either side of zero appears bright. The reference keeps perfect inversion and both images share a contrast window.</p>
    <p>This synthetic example uses fluid T1 of 4,000 ms, repetition time of 9,000 ms and echo time of 100 ms. See the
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
          <figcaption>{ti ? 'Selected' : 'Fluid null'} · {display(current.time)} ms</figcaption>
        </figure>
      </div>
      <div class="controls">
        <div class="row">
          <label for="factor">Inversion factor <b>{(percent/100).toFixed(2)}</b></label>
          <button class="reset" onclick={() => { percent = 100; ti = 0; reserved = initialHoldouts; testEach = false; }}>Reset model</button>
        </div>
        <input id="factor" type="range" min="50" max="100" step="1" value={percent}
          aria-label="Inversion factor" aria-valuetext={(percent/100).toFixed(2)}
          oninput={event => changeFactor(event.currentTarget.valueAsNumber)} />
        <div class="row scale"><span>0.50</span><span>1.00 · perfect</span></div>
        <div class="chart">
          <div class="row">Signed fluid signal <b>{Number(current.signed.toFixed(4)).toFixed(4)}</b></div>
          <div class="plot">
          <svg viewBox="0 0 350 120" preserveAspectRatio="none" role="img"
            aria-label={'Signed fluid signal crosses zero at '+display(current.nullTime)+' milliseconds'}>
            <path d="M0 20H350M0 100H350M87.5 0V120M175 0V120M262.5 0V120" stroke="#29404a" />
            <path d="M0 60H350" stroke="#7894a1" />
            {#if percent !== 100}
              <polyline points={early.curve} stroke="#b3c2c9" stroke-dasharray="4 4" />
            {/if}
            <polyline points={current.curve} stroke="#79e0ce" stroke-width="2" />
            <line x1={x(current.time)} x2={x(current.time)} y1="0" y2="120" stroke="#ff936c" />
          </svg>
          <span class="marker" style:left={x(current.time)/3.5+'%'} style:top={y(current.signed)/1.2+'%'}></span>
          <div class="axis" aria-hidden="true"><span>+0.5</span><span>0</span><span>−0.5</span></div>
          </div>
          <div class="row caption">
            <span>{percent === 100 ? 'Perfect inversion' : 'Dashed · perfect inversion'}</span>
            <span>Null · {display(current.nullTime)} ms</span>
          </div>
        </div>
        <div class="row">
          <label for="inversion">Inversion time (TI)</label>
          <button onclick={() => ti = 0}>Null fluid</button>
        </div>
        <input id="inversion" type="range" min="500" max="4000" step="1"
          value={Math.round(current.time)} aria-valuetext={display(current.time)+' milliseconds'}
          oninput={event => ti = event.currentTarget.valueAsNumber} />
        <div class="row scale"><span>500 ms</span><span>4000 ms</span></div>
        <div class="values">
          {#each ['Fluid','Inner tissue','Long-T2 focus'] as label, index}
            <span>{label}<b>{current.values[index]}</b></span>
          {/each}
        </div>
      </div>
      <pre><code><span># Recreate with the GitHub build</span>
mri fake --flair{ti ? ' --ti-ms '+ti : ''}{percent === 100 ? '' : ' \\\n  --inversion-factor '+percent/100} \
  --shape 128,128,41 -o flair.nii.gz</code></pre>
    {:else}
      <p>Reload the page if the Rust simulation does not appear.</p>
    {/if}
  </div>
  {#if decoder}
    <FlairComparison {decoder} {percent} bind:reserved bind:testEach />
  {/if}
</section>

<style>
  @media(min-width:851px) {
    #flair { grid-template-rows:auto 1fr; row-gap:8px; align-items:start }
    .experiment { grid-area:1 / 2 / 3 / 3 }
  }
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
  b { color:white; font:15px ui-monospace,monospace }
  .values b { display:block; margin-top:4px }
  label b { margin-left:6px; color:#79e0ce }
  .reset { background:transparent; color:#d4e3e8; border:1px solid #526772; font-size:12px }
  .reset:hover { background:#354650 }
  .chart { margin:16px 0; padding:10px 12px; background:#101e26; border-radius:8px; font-size:13px }
  .chart b { color:#ffad8f }
  .plot { position:relative; margin-left:36px }
  .axis { position:absolute; top:20px; bottom:20px; left:-36px; width:29px; display:flex; flex-direction:column; align-items:flex-end; justify-content:space-between; color:#a3bac6; font:11px/0 ui-monospace,monospace }
  .marker { position:absolute; transform:translate(-50%,-50%); width:9px; height:9px; border-radius:50%; background:#ff8355; border:1px solid white }
  svg { width:100%; height:120px; display:block; fill:none; overflow:visible }
  svg * { vector-effect:non-scaling-stroke }
  .caption { color:#bbcdd4; font-size:12px; flex-wrap:wrap }
  pre { border-top:1px solid #354650; font-size:13px; border-radius:0; padding:14px 20px; white-space:pre-wrap }
</style>
