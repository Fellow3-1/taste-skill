# Tests

Run the offline regression suite from the repository root:

```bash
node tests/quality-regressions.mjs
node tests/text-encoding.mjs
```

`quality-regressions.mjs` exercises the custom brand-color CLI, validates section-rhythm and phone-growth contracts, and fetches images from the bundled photo library into a temporary directory to verify hero/eager/lazy markup. It needs Node 22+, but no network, packages, or browser.

The skill frontmatter test needs the one YAML dependency used in CI:

```bash
npm install --no-save --no-package-lock yaml@2.6.1
node tests/frontmatter.mjs
```

Browser integration checks use the kit's own models and require Chrome, Chromium, or Edge (set `CHROME_PATH` if it is not in a standard location):

```bash
node tests/kit-clean.mjs --only assets/layout/hero-place.html
node tests/kit-clean.mjs
```

The first command is a focused smoke test; the full run checks every hero model, the starter and the in-page moment examples at desktop and phone sizes. Each page uses a separate browser profile and can take one to three minutes. `--profile`, `--out`, and `--save` can be used to keep the reports outside the skill files. Browser checks are intentionally not part of the fast offline regression suite.
