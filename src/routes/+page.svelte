<script lang="ts">
  import { Header, Footer, NavigationMenu, SkipLink } from '@lilydesignsystem/svelte-headless';
  import Viewer from './Viewer.svelte';
  import './site.css';
  const repo = 'https://github.com/mri-rust/mri-rust';
  const crates = [
    ['mri','Use one import and choose which features to include.'],
    ['mri-core','Store a 3-D grid of float32 intensities with spatial metadata.'],
    ['mri-nifti','Read scaled intensities and write .nii or .nii.gz files.'],
    ['mri-process','Measure the intensity range and mean, normalize values, or build a mask.'],
    ['mri-fake','Create a repeatable geometric phantom with seeded noise.'],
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
      <p class="intro">Read, write, and process 3D NIfTI volumes. Generate a synthetic image and explore it one slice at a time.</p>
      <div class="actions"><a class="primary" href="#start">Get started ↓</a><a href="#library">Rust example →</a></div>
    </div>
    <Viewer />
  </section>
  <section id="start">
    <div>
      <p class="eyebrow">Quick start</p>
      <h2>From phantom to mask</h2>
      <p>From the workspace root, install the command with Rust 1.99 or later. Choose fresh filenames for each run. Existing files are protected.</p>
      <p><a href="#install">Package installation guide ↓</a></p>
    </div>
    <pre><code><span># Install from source</span>
git clone https://github.com/mri-rust/mri-rust.git
cd mri-rust
cargo install --locked --path mri
mri fake --help

<span># Recreate the viewer’s volume</span>
mri fake --shape 128,128,41 --seed 42 -o scan.nii.gz
mri info scan.nii.gz

<span># Scale to 0–1 and keep values ≥ 0.5</span>
mri normalize scan.nii.gz scaled.nii
mri threshold scaled.nii mask.nii.gz --cutoff 0.5</code></pre>
  </section>
  <section id="library">
    <div>
      <p class="eyebrow">Library</p>
      <h2>Build a pipeline</h2>
      <p>In a sibling crate, add <code>mri</code> as a path dependency. Enable <code>fake</code>, <code>process</code>, and <code>nifti</code> for this example.</p>
    </div>
    <div class="code">
      <pre><code>cargo add --path ../mri --no-default-features \
  --features fake,process,nifti</code></pre>
      <pre><code>{example}</code></pre>
    </div>
  </section>
  <section id="crates">
    <div><p class="eyebrow">Reference</p><h2>Six crates</h2>
      <p>Choose the wrapper for a complete workflow or depend on individual crates.</p></div>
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
      <p>Use the <a href={repo + '/blob/main/INSTALL.md'}>source installation guide</a> for now. These short commands require a published package and the corresponding repository or feed.</p>
    </div>
    <dl>
      <div><dt><strong>Cargo</strong></dt><dd><code>cargo install mri</code> requires a crates.io release.</dd></div>
      <div><dt><strong>Homebrew</strong></dt><dd><code>brew install mri</code> after adding the project tap.</dd></div>
      <div><dt><strong>Chocolatey</strong></dt><dd><code>choco install mri</code> from a feed with the Windows x64 package.</dd></div>
      <div><dt><strong>Scoop</strong></dt><dd><code>scoop install mri</code> after adding the project bucket.</dd></div>
      <div><dt><strong>APT</strong></dt><dd><code>sudo apt install mri</code> after configuring the signed Debian repository.</dd></div>
    </dl>
  </section>
  <section>
    <div><p class="eyebrow">File formats</p><h2>What survives a rewrite?</h2></div>
    <div><p>Use <code>mri convert scan.nii scan.nii.gz</code> to write scaled float32 values with the original spacing, spatial units, qform, and sform. Free text and extensions are omitted.</p>
      <p>Input is limited to single-file, 3D scalar NIfTI-1 images. DICOM, 4D time series, and paired files are outside this release. Use synthetic data for examples. The tools have no clinical validation and do not anonymize images.</p></div>
  </section>
</main>
<Footer label="Site footer"><div class="wrap head"><strong>MRI Rust</strong><span>MIT License</span></div></Footer>
