/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { guidePaths } from "../lib/guide-paths";
import { SITE_URL } from "../lib/site";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const sitemapEntries = ["/", ...Object.values(guidePaths)]
  .map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`)
  .join("\n");
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;

const canonicalOrigin = new URL(SITE_URL);
const productionHosts = new Set([canonicalOrigin.hostname, `www.${canonicalOrigin.hostname}`]);

// Vinext's rendered HTML includes inline hydration scripts and the site uses inline styles.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

function secureResponse(response: Response, url: URL): Response {
  const headers = new Headers(response.headers);
  headers.delete("x-powered-by");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (productionHosts.has(url.hostname) && url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000");
    if (headers.get("content-type")?.startsWith("text/html")) {
      headers.set("Content-Security-Policy", contentSecurityPolicy);
      headers.set("X-Frame-Options", "DENY");
    }
  }

  if (url.pathname === "/api/route-decision") {
    headers.set("Cache-Control", "no-store");
    headers.set("X-Robots-Tag", "noindex");
  }

  if (url.pathname === "/api/network") {
    // Shared, short-lived cache keeps the homepage pulse cheap for mempool.space.
    headers.set("Cache-Control", "public, max-age=30");
    headers.set("X-Robots-Tag", "noindex");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function crawlerResponse(request: Request, url: URL): Response | undefined {
  if (request.method !== "GET" && request.method !== "HEAD") return;

  const headers = { "Cache-Control": "public, max-age=3600" };
  if (url.pathname === "/robots.txt") {
    return new Response(request.method === "HEAD" ? null :
      `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`, {
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (url.pathname === "/sitemap.xml") {
    return new Response(request.method === "HEAD" ? null : sitemap, {
      headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" },
    });
  }
}

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (productionHosts.has(url.hostname) && url.origin !== SITE_URL) {
      const target = new URL(SITE_URL);
      target.pathname = url.pathname;
      target.search = url.search;
      return secureResponse(Response.redirect(target, 308), url);
    }

    const crawler = crawlerResponse(request, url);
    if (crawler) return secureResponse(crawler, url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return secureResponse(await handler.fetch(request, env, ctx), url);
  },
};

export default worker;
