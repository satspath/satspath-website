import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import test from "node:test";
import worker from "../dist/server/index.js";

const site = "https://satspath.com";

function request(path, options, origin = site) {
  return worker.fetch(
    new Request(origin + path, options),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("renders crawler and social metadata on the production home page", async () => {
  const response = await request("/", { headers: { accept: "text/html" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("strict-transport-security") ?? "", /max-age=31536000/);

  const html = await response.text();
  assert.match(html, /<title>SatsPath \| Bitcoin Payment Discovery and Routing<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/satspath\.com\/"\/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/satspath\.com\/satspath-social\.jpg"\/>/);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg"/);
  const jsonLd = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
  assert.ok(jsonLd);
  assert.equal(JSON.parse(jsonLd[1]).url, site);
  await access(new URL("../dist/client/satspath-social.jpg", import.meta.url));
});

test("preserves preview metadata on local requests", async () => {
  const response = await request("/", { headers: { accept: "text/html" } }, "http://localhost");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-security-policy"), null);
  assert.match(await response.text(), /<meta name="codex-preview" content="development"\/>/);
});

test("advertises the canonical sitemap and redirects alternate production URLs", async () => {
  const robots = await request("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Sitemap: https:\/\/satspath\.com\/sitemap\.xml/);

  const sitemap = await request("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get("content-type") ?? "", /^application\/xml\b/);
  assert.match(await sitemap.text(), /<loc>https:\/\/satspath\.com\/<\/loc>/);

  const redirect = await request("//example.com/path?utm_source=test", {}, "http://www.satspath.com");
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get("location"), site + "//example.com/path?utm_source=test");
  assert.equal((await request("/does-not-exist")).status, 404);
});

test("protects the preview API and accepts valid requests", async () => {
  const payload = JSON.stringify({ recipient: "demo@satspath.com", amountSats: 42 });
  const post = (body, headers = {}) =>
    request("/api/route-decision", {
      method: "POST",
      headers: { "content-type": "application/json", origin: site, ...headers },
      body,
    });

  const response = await post(payload);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.equal((await response.json()).rail, "LIGHTNING");

  assert.equal((await post(payload, { origin: "https://example.com" })).status, 403);
  assert.equal((await post(payload, { "content-type": "text/plain" })).status, 415);
  assert.equal((await post(" ".repeat(4097))).status, 413);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post(JSON.stringify({ recipient: "bad@@example.com", amountSats: 42 }))).status, 400);
});

test("links each sitemap guide from the homepage and renders its own canonical URL", async () => {
  const [home, sitemap] = await Promise.all([request("/"), request("/sitemap.xml")]);
  const [homeHtml, sitemapXml] = await Promise.all([home.text(), sitemap.text()]);
  const paths = [
    "/guides/bitcoin-payment-identity",
    "/guides/bitcoin-payment-discovery",
    "/guides/lightning-onchain-ark-routing",
  ];

  for (const path of paths) {
    assert.ok(homeHtml.includes(`href="${path}"`));
    assert.ok(sitemapXml.includes(`<loc>${site}${path}</loc>`));
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), null);
    const html = await response.text();
    assert.equal(html.match(/<link rel="canonical"[^>]*>/g)?.length, 1);
    assert.ok(html.includes(`rel="canonical" href="${site}${path}"`));
    assert.ok(html.includes(`property="og:url" content="${site}${path}"`));
    assert.match(html, /<h1>[^<]+<\/h1>/);
    assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/);
    for (const related of paths.filter((item) => item !== path)) {
      assert.ok(html.includes(`href="${related}"`));
    }
  }

  assert.equal((await request("/guides/unknown")).status, 404);
  const www = await request(paths[0], {}, "https://www.satspath.com");
  assert.equal(www.status, 308);
  assert.equal(www.headers.get("location"), site + paths[0]);
});
