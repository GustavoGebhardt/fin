import type { NextConfig } from "next";

// Static security headers for every response. The Content Security Policy and
// HSTS depend on the request/runtime, so they are set in src/proxy.ts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  // No next/image in the app: skip the optimizer and keep sharp out of the image.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/sharp/**", "node_modules/@img/**"] },
  // Native SQLite driver: loaded from node_modules at runtime, never bundled.
  serverExternalPackages: ["@libsql/client", "libsql"],
  experimental: {
    // Statement import accepts files up to 5 MB (MAX_IMPORT_BYTES) plus multipart overhead.
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
