import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Minimal self-contained server bundle for the production Docker image.
  output: "standalone",
  experimental: {
    // Logo uploads go through a Server Action; the default 1 MB body cap would
    // silently reject larger images (taking the whole branding save with it).
    serverActions: { bodySizeLimit: "8mb" },
  },
  // Baseline static security headers. The full Content-Security-Policy (incl. a
  // per-request nonce'd script-src) is set in middleware.ts, since the nonce must
  // be generated per response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
