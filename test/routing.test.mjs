import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadHandler, resolve, SITE } from '../scripts/routing.mjs';

const handler = loadHandler();
const served = (url, host) => resolve(handler, url, host);
const rel = (file) => path.relative(SITE, file).split(path.sep).join('/');

test('home page', () => {
  const r = served('/');
  assert.equal(r.status, 200);
  assert.equal(rel(r.file), 'index.html');
});

test('privacy page with and without trailing slash', () => {
  assert.equal(rel(served('/privacy/').file), 'privacy/index.html');
  assert.deepEqual(served('/privacy'), { status: 301, location: '/privacy/' });
  assert.deepEqual(served('/privacy?ref=store'), { status: 301, location: '/privacy/?ref=store' });
});

test('index.html URLs redirect to the folder URL', () => {
  assert.deepEqual(served('/index.html'), { status: 301, location: '/' });
  assert.deepEqual(served('/privacy/index.html'), { status: 301, location: '/privacy/' });
});

test('www redirects to the apex, keeping path and query', () => {
  assert.deepEqual(served('/privacy/?a=1&b', 'www.duckey.app'), {
    status: 301,
    location: 'https://duckey.app/privacy/?a=1&b',
  });
  assert.deepEqual(served('/', 'WWW.DUCKEY.APP'), { status: 301, location: 'https://duckey.app/' });
});

test('short links go to the stores and GitHub', () => {
  for (const [p, host] of [
    ['/chrome', 'chromewebstore.google.com'],
    ['/edge', 'microsoftedge.microsoft.com'],
    ['/firefox', 'addons.mozilla.org'],
    ['/github', 'github.com'],
    ['/Chrome/', 'chromewebstore.google.com'],
  ]) {
    const r = served(p);
    assert.equal(r.status, 302, p);
    assert.equal(new URL(r.location).host, host, p);
  }
});

test('static files are served as-is', () => {
  for (const f of ['styles.css', 'robots.txt', 'sitemap.xml', 'assets/logo.svg', 'fonts/inter-latin-400-normal.woff2']) {
    const r = served('/' + f);
    assert.equal(r.status, 200, f);
    assert.equal(rel(r.file), f);
  }
});

test('unknown paths end on the 404 page', () => {
  assert.equal(served('/nope.png').status, 404);
  assert.deepEqual(served('/nope'), { status: 301, location: '/nope/' });
  const r = served('/nope/');
  assert.equal(r.status, 404);
  assert.equal(rel(r.file), '404.html');
});

test('every internal link and asset on the site resolves', () => {
  const pages = ['index.html', 'privacy/index.html', '404.html'];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(SITE, page), 'utf8');
    const css = fs.readFileSync(path.join(SITE, 'styles.css'), 'utf8');
    const refs = [
      ...[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
      ...[...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]),
    ];
    for (const ref of refs) {
      if (!ref.startsWith('/')) continue; // external links and #anchors
      let url = ref.split('#')[0] || '/';
      let r = served(url);
      if (r.status === 301) r = served(r.location);
      assert.ok([200, 302].includes(r.status), `${page}: ${ref} -> ${r.status}`);
      const anchor = ref.split('#')[1];
      if (anchor && r.file) {
        const target = fs.readFileSync(r.file, 'utf8');
        assert.ok(target.includes(`id="${anchor}"`), `${page}: missing #${anchor} on ${url}`);
      }
    }
  }
});
