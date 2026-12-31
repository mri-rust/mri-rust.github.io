# MRI Rust documentation

The site uses SvelteKit 3, the static adapter, and Lily Design System headless
Svelte components. Use Node.js 26 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm preview
```

Edit the site in the [MRI Rust workspace](https://github.com/mri-rust/mri-rust)
under `mri-rust.github.io/`. Run `cargo run -p mri-fake --example preview` from
the workspace root to regenerate the 128 × 128 × 41 synthetic slice data.
The browser reads the included 8-bit buffer locally.

Run `make publish` in the workspace after committing site changes.
The standalone repository deploys its main branch to GitHub Pages via Actions.
