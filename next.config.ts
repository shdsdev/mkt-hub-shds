import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  output: "standalone",
  env: {
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN,
  },
  turbopack: {
    root: path.join(__dirname),
  },
  // geoip-lite reads its .dat data files via fs at runtime, relative to its own package
  // directory — Next's build-time file tracing mis-resolves that path if the package gets
  // bundled. Keeping it external leaves it to normal node_modules resolution at request time.
  // fontkit's Unicode tables also resolve binary files from import.meta.url at runtime.
  // Keep its native Node module boundary rather than bundling those file URLs into RSC.
  serverExternalPackages: ["geoip-lite", "fontkit"],
};

export default withSentryConfig(nextConfig, {
  silent: true,
});
