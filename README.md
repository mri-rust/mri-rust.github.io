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

**Open local file** reads a 3D NIfTI-1 file in a disposable worker.
Rebuild `static/local.wasm` from the workspace root with a Rust toolchain
that includes the WASI preview 1 target.

```sh
rustup target add wasm32-wasip1
cargo xtask viewer
```

The browser tests use two synthetic files generated with
`mri fake --landmark --shape 8,8,6 -o marker.nii` and the same command
with `-o marker.nii.gz`. Keep real scans out of the repository and tests.

The Playwright suite starts its own preview server. Stop any existing
preview before running it. To test all three engines, install them with
`pnpm exec playwright install` and run `pnpm exec playwright test --browser=all`.

Run `make publish` in the workspace after committing site changes.
The standalone repository deploys its main branch to GitHub Pages via Actions.
