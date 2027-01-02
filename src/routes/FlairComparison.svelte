<script lang="ts">
  import { run } from '../lib/wasi';

  type Row = {time:number; observed:number; predicted:number; error:number; held:boolean};
  type Report = {rows:Row[]; test:number; table:string} & (
    {scale:number; fit:number; held:number[]} |
    {scales:number[]; bias:number; mae:number}
  );

  let { decoder, percent, reserved = $bindable(), testEach = $bindable() }: {
    decoder: WebAssembly.Module; percent: number; reserved: number; testEach: boolean;
  } = $props();

  function compare(module: WebAssembly.Module, factor: number, bits: number): Report | undefined {
    try {
      const bytes = run(module, new Uint8Array([8, factor, bits]), new Uint8Array());
      if (bytes.length) return JSON.parse(new TextDecoder().decode(bytes));
    } catch { return; }
  }

  const report = $derived(compare(decoder, percent, testEach ? 0 : reserved));
</script>

<div class="comparison" role="group" aria-label="Phantom comparison">
  <h3>Test a prediction</h3>
  <p>These synthetic values use factor 0.80 and a scale of 1,000, rounded to whole numbers.</p>
  <label><input type="checkbox" bind:checked={testEach} /> Test each delay in turn</label>
  {#if testEach}
    <p>Each row uses a scale fitted to the other seven readings. The errors below cover all eight predictions.</p>
  {:else}
    <p>Check a delay to exclude it from the scale fit. Keep at least one row in each group.</p>
  {/if}
  {#if report}
    <table>
      <caption>Fluid magnitude at factor {(percent/100).toFixed(2)}. Error is data minus prediction.</caption>
      <thead>
        <tr><th>{testEach ? 'Scale' : 'Hold out'}</th><th>TI (ms)</th><th>Data</th><th>Predicted</th><th>Error</th></tr>
      </thead>
      <tbody>
        {#each report.rows as row, i (row.time)}
          <tr class={{held: !testEach && row.held}}>
            <td>
              {#if 'scales' in report}
                {report.scales[i].toFixed(2)}
              {:else}
                <input type="checkbox" aria-label={'Hold out '+row.time+' ms'} checked={row.held}
                  disabled={row.held ? report.held.length === 1 : report.held.length === report.rows.length - 1}
                  onchange={() => reserved ^= 1 << i} />
              {/if}
            </td>
            <th scope="row">{row.time}</th>
            <td>{row.observed}</td><td>{row.predicted.toFixed(2)}</td><td>{row.error.toFixed(2)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="metrics" aria-live="polite">
      {#if 'scales' in report}
        <span>Mean error<b>{report.bias.toFixed(2)}</b></span>
        <span>Mean abs. error<b>{report.mae.toFixed(2)}</b></span>
      {:else}
        <span>Fitted scale<b>{report.scale.toFixed(2)}</b></span>
        <span>Fit RMSE<b>{report.fit.toFixed(2)}</b></span>
      {/if}
      <span>Held-out RMSE<b>{report.test.toFixed(2)}</b></span>
    </div>
    <details>
      <summary>Reproduce in the CLI</summary>
      <p>RMSE is the root mean square error in the table’s intensity units.
        <a href={'data:text/tab-separated-values;charset=utf-8,'+encodeURIComponent(report.table)}
          download="flair.tsv">Download the table</a> and run the GitHub build.</p>
      <code>mri flair compare --table flair.tsv \
  --t1-ms 4000 --t2-ms 2000 \
  --inversion-factor {percent/100} \
  {'held' in report ? '--hold-out-ms '+report.held.join(',') : '--leave-one-ti-out'}</code>
    </details>
  {:else}
    <p role="alert">Could not calculate the comparison. Reload to retry.</p>
  {/if}
</div>

<style>
  .comparison { font-size:14px; line-height:1.45; border-top:1px solid #bdc9c9; padding-top:18px }
  h3 { font-size:22px; letter-spacing:-.04em; margin:0 }
  p { margin:6px 0 12px }
  table { border-collapse:collapse; width:100%; text-align:right; font:13px ui-monospace,monospace; font-variant-numeric:tabular-nums }
  caption { caption-side:bottom; text-align:left; color:#495b63; margin:7px 0; font:12px/1.4 system-ui,sans-serif }
  th,td { padding:5px 4px; border-bottom:1px solid #d7e0df }
  thead { background:#e9edeb; font:12px system-ui,sans-serif }
  td:first-child,thead th:first-child { text-align:center }
  input { display:block; margin:0 auto; accent-color:#146e62; width:16px; height:16px; cursor:pointer }
  label { display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer }
  label input { margin:0 }
  input:disabled { cursor:default }
  .held { background:#dcf2e9; color:#115d55 }
  .metrics { display:flex; justify-content:space-between; gap:6px; color:#425960; font-size:12px; margin:8px 0 14px }
  b { display:block; margin-top:3px; color:#14252e; font:600 16px ui-monospace,monospace }
  .metrics span:last-child b { color:#146e62 }
  summary { cursor:pointer; font-weight:600 }
  code { display:block; padding:12px; border-radius:8px; background:#192329; color:white; white-space:pre-wrap; overflow-wrap:anywhere; font-size:12px }
  @media(max-width:420px) {
    th,td { padding:6px 2px }
    thead { font-size:11px }
    table { font-size:12px }
  }
</style>
