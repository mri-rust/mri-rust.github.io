# MRI Rust documentation

The site uses SvelteKit 3, TypeScript 7.1, the static adapter, and Lily Design System headless
Svelte components. Use Node.js 26 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm exec playwright install --only-shell chromium
pnpm test:viewer
pnpm preview
```

Edit the site in the [MRI Rust workspace](https://github.com/mri-rust/mri-rust)
under `mri-rust.github.io/`. Run `cargo run --locked -p mri-render --example preview`
from the workspace root to regenerate `static/phantom.bin` from the seed-42
phantom. Rust creates both display layers for this 128 × 128 × 41 volume.

**Open local file** reads a 3D or 4D NIfTI-1 file in a disposable worker.
The 8,388,608-sample limit and intensity range cover the complete series.
**Try 4D demo** generates the same moving sphere in WebAssembly as
`mri fake --moving --frames 16 --seed 42 --shape 64,64,32`.
The demo includes a CLI example for mapping standard deviation over
all frames with `mri temporal` and previewing the selected slice.
Rust computes RAS coordinates from the full transform for anatomical
and native views. Contrast changes run in a separate disposable worker
and preserve the original scaled values and mask.
By default the signal graph uses one voxel's scaled intensities.
Rust computes the same statistics as `mri series-info --voxel`
and selects representative frames. Playback moves the marker over the
existing trace. Drag the graph or use its arrow keys to pause and seek.

Choose **Start region**, move the crosshair to the opposite corner and
choose **Measure**. Rust measures the box locally using the same inclusive
indices and scaled samples as `mri roi`. The box stays fixed as you inspect
other voxels. **Clear region** returns the graph to the selected voxel.

The [FLAIR panel](https://mri-rust.github.io/#flair) runs the Rust model
on a synthetic central slice with a fixed 0–0.5 window. Its inputs are
the inversion time and inversion factor. The graph shows the 351 signed
fluid samples from the same Rust sweep used by the CLI. **Null fluid**
asks Rust to compute the finite-TR null at the selected factor.
The panel has no access to selected file bytes.
The comparison table uses eight bundled synthetic readings. Each checked
delay stays out of calibration. Rust recomputes the scale and both error
summaries when the inversion factor or holdout selection changes.
Select **Test each delay in turn** to predict each row using the other
seven. The first column shows the scale for each fit. Clear the option
to restore the previous holdouts. Open
**Reproduce in the CLI** to download the table and copy the matching command.

Rebuild `static/local.wasm` from the workspace root with a Rust toolchain
that includes the WASI preview 1 target.

```sh
rustup target add wasm32-wasip1
cargo xtask viewer
```

Regenerate the synthetic browser fixtures from the workspace root with
`cargo run --locked -p mri-render --example viewer_fixtures -- target/fixtures`
using an empty output directory. Compare the results with `tests/fixtures`.
The tilted landmark at voxel (4, 2, 3) maps to RAS (14, 20, 13) mm.
The timed and untimed series contain three constant frames of intensity
0, 50 and 100. Only the timed series specifies a 250 ms interval and
a −125 ms offset.
The long series in `signal.nii.gz` has 32,767 frames. At voxel (1, 1, 1),
the values at frames 1000, 1001 and 1002 are 80, −80 and 17. Other voxels
have constant intensity −9.5.
Keep real scans out of the repository and tests.

The Playwright suite starts its own preview server. Stop any existing
preview before running it. To test all three engines, install them with
`pnpm exec playwright install` and run `pnpm exec playwright test --browser=all`.

Run `make publish` in the workspace after committing site changes.
The standalone repository deploys its main branch to GitHub Pages via Actions.
