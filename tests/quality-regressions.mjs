#!/usr/bin/env node
// Offline regression tests for the website-quality rules: custom color paths, photo markup, and
// the section-rhythm contract. Photo fetch uses the checked-in library files; no network or browser.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isVioletColor, validateBrandColors } from '../skills/taste-skill/scripts/brand-colors.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = join(ROOT, 'skills', 'taste-skill');
const START = join(SKILL, 'scripts', 'start.mjs');
const PHOTOS = join(SKILL, 'scripts', 'photos.mjs');
const COMMAND_TMP = mkdtempSync(join(tmpdir(), 'taste-skill-quality-cli-'));
const run = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: COMMAND_TMP, encoding: 'utf8', timeout: 30000, env: { ...process.env, TASTE_SKILL_RECENT: '' } });
const ok = (condition, message) => assert.ok(condition, message);

// The hue boundary is the one written in system.md; neutral colors do not carry a hue policy.
assert.equal(isVioletColor('#24338f'), true, 'the 270-degree edge is excluded');
assert.equal(isVioletColor('#8b5bd6'), true, 'a saturated violet is excluded');
assert.equal(isVioletColor('#1c45b8'), false, 'blue stays available');
assert.equal(isVioletColor('#bd587e'), false, 'rose stays available');
assert.equal(isVioletColor('#777777'), false, 'near-neutral colors are not hue-blocked');

const validBrand = { bg: '#fff', ink: '#111', accent: '#0069ff', surface: '#f5f5f5', muted: '#666' };
assert.deepEqual(validateBrandColors(validBrand, 'service'), [], 'a readable non-violet brand palette is accepted');
assert.ok(validateBrandColors({ ...validBrand, accent: '#8b5bd6' }, 'service').some((x) => /--accent is violet/.test(x)));
assert.ok(validateBrandColors({ ...validBrand, muted: '#8b5bd6' }, 'service').some((x) => /--muted is violet/.test(x)));
assert.ok(validateBrandColors({ ...validBrand, bg: '#8b5bd6' }, 'service').some((x) => /--bg is violet/.test(x)));
assert.ok(validateBrandColors({ ...validBrand, accent: '#aaa' }, 'service').some((x) => /accent.*3:1/.test(x)));
assert.ok(validateBrandColors({ ...validBrand, ink: '#767676' }, 'service').some((x) => /ink.*7:1/.test(x)));
assert.equal(validateBrandColors({ ...validBrand, ink: '#767676', surface: undefined }, 'place').length, 0, 'place body copy uses its documented 4.5:1 minimum');
assert.ok(validateBrandColors({ ...validBrand, bg: 'white' }, 'service').some((x) => /#RGB or #RRGGBB/.test(x)));

const type = JSON.parse(readFileSync(join(SKILL, 'library', 'type.json'), 'utf8')).find((t) => (t.kinds || {}).service > 0)?.id;
ok(type, 'test needs a service-compatible type pairing');
const validCli = run(START, ['brand', '--page', 'service', '--bg', '#fff', '--ink', '#111', '--accent', '#0069ff', '--type', type]);
assert.equal(validCli.status, 0, `valid brand command should pass: ${validCli.stderr}`);
assert.match(validCli.stdout, /--p-action: #0069ff/);
const violetCli = run(START, ['brand', '--page', 'service', '--bg', '#fff', '--ink', '#111', '--accent', '#8b5bd6', '--type', type]);
assert.equal(violetCli.status, 2, 'a custom violet brand should be rejected');
assert.match(violetCli.stderr, /violet\/lavender/);
const paletteCli = run(START, ['css', '--page', 'service', '--palette', 'mustard-field', '--type', type]);
assert.equal(paletteCli.status, 2, 'direct css selection must not bypass the palette hue filter');
assert.match(paletteCli.stderr, /excluded by the house rules/);
const darkPaletteCli = run(START, ['css', '--page', 'product', '--palette', 'black-crimson', '--type', type]);
assert.equal(darkPaletteCli.status, 2, 'direct css selection must not bypass the dark-page restriction');
assert.match(darkPaletteCli.stderr, /dark pages are reserved/);
const lowAccentCli = run(START, ['css', '--page', 'product', '--palette', 'paper-grey-brass', '--type', type]);
assert.equal(lowAccentCli.status, 0, `a palette with a low-contrast accent should keep working via its ink action: ${lowAccentCli.stderr}`);
const generatedInk = lowAccentCli.stdout.match(/--p-ink: ([^;]+)/)?.[1];
ok(generatedInk, 'generated palette should expose its ink token');
assert.ok(lowAccentCli.stdout.includes(`--p-action: ${generatedInk}`), 'low-contrast palette accent falls back to the ink action');

// The responsive section checker must not accept data-screen="free" as an opt-out. The system CSS
// must continue to let phone sections grow with their content rather than clipping them at one screen.
const layoutCheck = readFileSync(join(SKILL, 'assets', 'layout', 'layout-check.js'), 'utf8');
const gateScript = readFileSync(join(SKILL, 'scripts', 'gate.mjs'), 'utf8');
const systemCss = readFileSync(join(SKILL, 'assets', 'system.css'), 'utf8');
const sectionsGuide = readFileSync(join(SKILL, 'references', 'sections.md'), 'utf8');
const layoutGuide = readFileSync(join(SKILL, 'references', 'layout-v4.md'), 'utf8');
assert.match(layoutCheck, /freeRequested:\s*s\.matches\('\[data-screen="free"\]'\)/);
assert.match(layoutCheck, /add\('screen-free'/);
assert.match(gateScript, /'screen-free': 'remove data-screen=/);
assert.doesNotMatch(layoutCheck, /if\s*\(\s*!s\.free/);
assert.match(systemCss, /min-height:\s*calc\(var\(--hm, var\(--h, 1\)\) \* 100lvh\)/);
assert.match(sectionsGuide, /under 495px tall \(464px at 390\)/);
assert.match(layoutGuide, /empty-area.*35% uncovered area.*50%/s);
assert.match(layoutGuide, /Do not use `data-screen="free"`/);

// Fetch four bundled library files so the generated hero, comma/space-separated eager images, and
// default lazy image stay distinguishable. No external network is used by this fixture.
const photoLibrary = JSON.parse(readFileSync(join(SKILL, 'assets', 'photos', 'photos.json'), 'utf8')).photos;
const localPhotos = photoLibrary.filter((p) => !p.weak && p.files?.some((f) => existsSync(join(SKILL, 'assets', 'photos', f.file))));
const selected = [];
for (const photo of localPhotos) if (!selected.some((x) => x.id === photo.id)) selected.push(photo);
assert.ok(selected.length >= 4, 'test needs four local photo fixtures');
const [hero, eager, lazy, eager2] = selected;
const out = mkdtempSync(join(tmpdir(), 'taste-skill-quality-'));
try {
  const fetched = run(PHOTOS, ['fetch', `${hero.id},${eager.id},${lazy.id},${eager2.id}`, '--out', out, '--hero', hero.id, '--eager', `${eager.id}, ${eager2.id}`]);
  assert.equal(fetched.status, 0, `bundled photo fetch should pass: ${fetched.stderr}\n${fetched.stdout}`);
  const imgs = [...fetched.stdout.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const tagFor = (photo) => imgs.find((tag) => tag.includes(`/photo-${photo.id}-`));
  const heroTag = tagFor(hero), eagerTag = tagFor(eager), lazyTag = tagFor(lazy), eagerTag2 = tagFor(eager2);
  ok(heroTag && eagerTag && lazyTag && eagerTag2, 'fetch should print all four image tags');
  assert.match(heroTag, /fetchpriority="high"/);
  assert.doesNotMatch(heroTag, /loading="lazy"/);
  assert.doesNotMatch(eagerTag, /loading="lazy"/);
  assert.doesNotMatch(eagerTag, /fetchpriority="high"/);
  assert.doesNotMatch(eagerTag2, /loading="lazy"/);
  assert.match(lazyTag, /loading="lazy"/);
  for (const tag of [heroTag, eagerTag, eagerTag2, lazyTag]) {
    assert.match(tag, /srcset="/);
    assert.match(tag, /width="\d+" height="\d+"/);
    assert.match(tag, /alt="[^"]+"/);
    assert.match(tag, /data-source="(?:library-057|stand-in)"/);
    assert.match(tag, /data-subject="/);
  }
  const invalidEager = run(PHOTOS, ['fetch', hero.id, '--out', out, '--eager', 'not-in-this-fetch']);
  assert.notEqual(invalidEager.status, 0, 'eager ids not being fetched must fail');
  assert.match(invalidEager.stderr, /--eager may name only ids in this fetch command/);
} finally {
  rmSync(out, { recursive: true, force: true });
}

rmSync(COMMAND_TMP, { recursive: true, force: true });
console.log('ok - brand color guards, section rhythm contract and responsive photo markup');
