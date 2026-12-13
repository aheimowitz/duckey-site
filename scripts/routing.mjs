// Loads the CloudFront routing function from infra/template.yml so tests and
// the local server run exactly the code that gets deployed.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = path.join(ROOT, 'site');
export const DOMAIN = 'duckey.app';

export function loadHandler(domain = DOMAIN) {
  const template = fs.readFileSync(path.join(ROOT, 'infra', 'template.yml'), 'utf8');
  const match = template.match(/\/\/ BEGIN routing function\r?\n([\s\S]*?)\/\/ END routing function/);
  if (!match) throw new Error('Routing function markers not found in infra/template.yml');
  const code = match[1].replaceAll('${DomainName}', domain);
  const context = {};
  vm.runInNewContext(code, context);
  return context.handler;
}

// Builds a CloudFront viewer-request event.
export function makeEvent(url, host = DOMAIN) {
  const u = new URL(url, `https://${host}`);
  const querystring = {};
  for (const [k, v] of u.searchParams) querystring[k] = { value: v };
  return { request: { uri: u.pathname, querystring, headers: { host: { value: host } } } };
}

// Follows the function and then S3 the way CloudFront would. Returns
// { status, location?, file? } where file is the site file served.
export function resolve(handler, url, host = DOMAIN) {
  const result = handler(makeEvent(url, host));
  if (result.statusCode) {
    return { status: result.statusCode, location: result.headers.location.value };
  }
  const file = path.join(SITE, decodeURIComponent(result.uri));
  if (file.startsWith(SITE) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return { status: 200, file };
  }
  return { status: 404, file: path.join(SITE, '404.html') };
}
