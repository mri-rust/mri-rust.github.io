<script lang="ts">
  import { Header, Footer, NavigationMenu, SkipLink } from '@lilydesignsystem/svelte-headless';
  import Viewer from './Viewer.svelte';
  import Flair from './Flair.svelte';
  import { centre, type Region } from '../lib/phantom';
  import './site.css';
  let point = $state(centre());
  let mask = $state(false);
  let local = $state(false);
  let demo = $state(false);
  let frame = $state(0);
  let region = $state.raw<Region>();
  let decoder = $state.raw<WebAssembly.Module>();
  const boxCommand = $derived(!local && region?.result && region.end
    ? '\nmri roi ' + (demo ? 'moving' : 'scan') + '.nii.gz --from ' + region.start.join(' ') +
      ' --to ' + region.end.join(' ') + ' --mask-output box.nii.gz --json'
    : '');
  const source = $derived(mask ? 'mask.nii.gz' : 'scan.nii.gz');
  const high = $derived(mask ? 1 : 100);
  const repo = 'https://github.com/mri-rust/mri-rust';
  const crates = [
    ['mri','Use one import and choose which features to include.'],
    ['mri-core','Store 3D volumes and 4D series with spatial metadata.'],
    ['mri-nifti','Read scaled intensities and write .nii or .nii.gz files.'],
    ['mri-process','Measure regions, normalize values, resample images, and build masks.'],
    ['mri-render','Render slices, montages, and mask overlays as PNG images or plain text.'],
    ['mri-fake','Create a repeatable geometric phantom with seeded noise.'],
    ['mri-flair','Simulate fluid suppression from quantitative relaxation maps.'],
    ['mri-cli','Parse terminal arguments and run the image commands.']
  ];
  const example = `fn main() -> mri::nifti::Result<()> {
    let mut image = mri::fake::phantom([128, 128, 41], 42)?;
    mri::process::normalize(&mut image)?;
    mri::process::threshold(&mut image, 0.5)?;
    mri::nifti::write("mask.nii.gz", &image)
}`;
</script>
<svelte:head><title>MRI Rust · NIfTI tools for Rust</title></svelte:head>
<SkipLink href="#main" label="Skip to main content" />
<Header label="Site header">
  <div class="wrap head">
    <a class="brand" href="/"><img src="/mark.svg" alt="" width="37" height="37"/>MRI Rust</a>
    <NavigationMenu label="Main">
      <a href="#start">Quick start</a>
      <a href="#flair">FLAIR</a>
      <a href="#crates">Crates</a>
      <a href={repo}>GitHub ↗</a>
    </NavigationMenu>
  </div>
</Header>
<main id="main" class="wrap">
  <section class="hero">
    <div>
      <p class="eyebrow">Rust libraries &amp; CLI</p>
      <h1>Work with MRI<br/>images in Rust<span>.</span></h1>
      <p class="intro">Read, write, and process NIfTI images. Explore a synthetic phantom, open a local 3D scan or play a 4D series in three linked views.</p>
      <div class="actions"><a class="primary" href="#start">Get started ↓</a><a href="#library">Rust example →</a></div>
    </div>
    <Viewer bind:point bind:mask bind:local bind:demo bind:frame bind:region bind:decoder />
  </section>
  <section id="start">
    <div>
      <p class="eyebrow">Quick start</p>
      <h2>From phantom to mask</h2>
      <p>Install the command from crates.io with Rust 1.99 or later. Choose fresh filenames for each run. Existing files are protected.</p>
      <p><a href="#install">Package installation guide ↓</a></p>
    </div>
    <pre><code><span># Install from crates.io</span>
cargo install mri
mri fake --help

<span># Recreate the viewer’s volume</span>
mri fake --shape 128,128,41 --seed 42 -o scan.nii.gz
mri info scan.nii.gz

<span># Scale to 0–1 and keep values ≥ 0.5</span>
mri normalize scan.nii.gz scaled.nii
mri threshold scaled.nii mask.nii.gz --cutoff 0.5</code></pre>
  </section>
  {#if demo}
    <section id="inspect">
      <div>
        <p class="eyebrow">Development branch</p>
        <h2>Recreate the 4D demo</h2>
        <p>Use the <a href={repo + '/blob/main/INSTALL.md#directly-from-github'}>GitHub build</a> to move a bright sphere through a fixed phantom. Each of the 16 frames lasts 250 ms. Pause to export the current slice with a fixed grayscale window.</p>
        <p>Move the crosshair to choose a voxel. Select <strong>Max</strong> to jump to its highest intensity. Use <strong>Start region</strong>, move to the opposite corner and select <strong>Measure</strong> to graph the average signal and generate a command to save the region as a mask.</p>
        <p>To see the path of the moving sphere, run <code>mri temporal</code> below. The resulting 3D map shows the standard deviation of each voxel over all 16 frames. The background stays constant and appears black.</p>
      </div>
      <pre><code>mri fake --moving --frames 16 --seed 42 \
  --shape 64,64,32 -o moving.nii.gz
mri series-info moving.nii.gz --voxel {point.join(' ')}{boxCommand}
mri preview moving.nii.gz \
  --frame {frame} --slice {point[2]} --window 0 200
mri snapshot moving.nii.gz frame.png \
  --frame {frame} --slice {point[2]} --window 0 200

<span># Show where intensities change across frames</span>
mri temporal moving.nii.gz sd.nii.gz --stat std-dev
mri preview sd.nii.gz --slice {point[2]}</code></pre>
    </section>
  {:else if !local}
  <section id="inspect">
    <div>
      <p class="eyebrow">Development branch</p>
      <h2>Recreate your selection</h2>
      <p>Move the crosshair in the <a href="#viewer">viewer</a> to update these commands.
        Use the <a href={repo + '/blob/main/INSTALL.md#directly-from-github'}>GitHub build</a> and the synthetic scan from the quick start.</p>
      <p>On this phantom, one step along X, Y, or Z moves 1 mm right, anterior, or superior (RAS).
        Mask mode keeps the original intensity in the readout.</p>
      <p>Compare the original phantom with a smoothed copy using
        <a href={repo + '/blob/main/spec/index.md#batch-quality-checks'}>mri batch</a>.
        The two tiles share a scale and contrast window. Each is centred on the selected point.</p>
    </div>
    <pre><code><span># Zero-based voxel indices</span>
mri coords scan.nii.gz --voxel {point.join(' ')}{boxCommand}

<span># View this slice in the terminal</span>
mri preview {source} --slice {point[2]} --window 0 {high}

<span># Export the three slices without crosshairs</span>
mri snapshot {source} axial.png \
  --slice {point[2]} --window 0 {high}
mri snapshot {source} coronal.png \
  --plane coronal --slice {point[1]} --window 0 {high}
mri snapshot {source} sagittal.png \
  --plane sagittal --slice {point[0]} --window 0 {high}

<span># Compare before and after smoothing</span>
mri smooth scan.nii.gz smooth.nii.gz --fwhm-mm 4
mri batch scan.nii.gz smooth.nii.gz \
  --world-mm {point.join(' ')} --pixel-mm 0.5 \
  --window 0 100 --sheet compare.png</code></pre>
  </section>
  {:else}
    <section id="inspect">
      <div><p class="eyebrow">Local preview</p><h2>On this device</h2></div>
      <div>
        <p>Set Black and White, then choose Apply to adjust contrast in all three views. Auto restores the full image range. The intensity readout and the mask at normalized intensity 0.5 stay unchanged.</p>
        <p>In 4D, all frames share one window. Drag the frame slider to pause and inspect a sample. A labelled preview rate is used when the recorded interval is missing or outside the playback range.</p>
        <p>To measure a box, select <strong>Start region</strong> at one corner. Move the crosshair in any view, change slices as needed and select <strong>Measure</strong>. The same box stays selected across all frames. Clear it to return to a single voxel.</p>
        <p>Drag on the signal graph or focus it and use the arrow keys. Max and Min jump to the first frame at each extreme. The graph shows the selected voxel or region mean across frames, with its mean, population standard deviation (SD) and temporal signal-to-noise ratio (tSNR).</p>
        <p>Tilted scans use native slices. The letter I, J or K identifies the fixed voxel axis. Indices increase to the right and down. RAS shows the selected voxel centre in millimetres.</p>
        <p>Close the file to return to the synthetic example. Local images are held in memory. This viewer has no clinical validation.</p>
      </div>
    </section>
  {/if}
  <Flair {decoder} />
  <section id="library">
    <div>
      <p class="eyebrow">Library</p>
      <h2>Build a pipeline</h2>
      <p>Add <code>mri</code> to your Rust project. Enable <code>fake</code>, <code>process</code>, and <code>nifti</code> for this example.</p>
    </div>
    <div class="code">
      <pre><code>cargo add mri --no-default-features \
  --features fake,process,nifti</code></pre>
      <pre><code>{example}</code></pre>
    </div>
  </section>
  <section id="crates">
    <div><p class="eyebrow">Reference</p><h2>Crate directory</h2>
      <p>Explore the development branch. Choose the wrapper or depend on individual crates.</p></div>
    <dl>
      {#each crates as [name, description]}
        <div><dt><a href={repo + '/tree/main/' + name}>{name} ↗</a></dt><dd>{description}</dd></div>
      {/each}
    </dl>
  </section>
  <section id="install">
    <div>
      <p class="eyebrow">Installation</p>
      <h2>Package channels</h2>
      <p>Install with Cargo, Homebrew or Chocolatey. See the <a href={repo + '/blob/main/INSTALL.md'}>installation guide</a> for other channels and development builds.</p>
    </div>
    <dl>
      <div><dt><strong>Cargo</strong></dt><dd><code>cargo install mri</code> installs the <a href="https://crates.io/crates/mri">published crate</a>.</dd></div>
      <div><dt><strong>Homebrew</strong></dt><dd><code>brew install mri-rust/tap/mri</code> installs from the <a href="https://github.com/mri-rust/homebrew-tap">public tap</a>.</dd></div>
      <div><dt><strong>Chocolatey</strong></dt><dd><code>choco install mri</code> installs the latest <a href="https://community.chocolatey.org/packages/mri">approved Windows x64 release</a>.</dd></div>
      <div><dt><strong>WinGet</strong></dt><dd>Once <a href="https://github.com/microsoft/winget-pkgs/pull/524769">Microsoft publishes the package</a>, run <code>winget install --id mri-rust.mri --exact</code> on Windows x64.</dd></div>
      <div><dt><strong>Scoop</strong></dt><dd><code>scoop install mri</code> after adding the project bucket.</dd></div>
      <div><dt><strong>APT</strong></dt><dd><code>sudo apt install mri</code> after configuring the signed Debian repository.</dd></div>
    </dl>
  </section>
  <section>
    <div><p class="eyebrow">File formats</p><h2>What survives a rewrite?</h2></div>
    <div><p>Use <code>mri convert scan.nii scan.nii.gz</code> to write scaled float32 values with the original spacing, spatial units, qform, and sform. Free text and extensions are omitted.</p>
      <p>The crates.io 0.1.0 release reads single-file, 3D scalar NIfTI-1 images. The development branch also handles 4D series. DICOM and paired files are outside the current scope. Use synthetic data for examples. The tools have no clinical validation and do not anonymize images.</p></div>
  </section>
</main>
<Footer label="Site footer"><div class="wrap head"><strong>MRI Rust</strong><span>MIT License</span></div></Footer>
