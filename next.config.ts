import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: { agentUpgrade: "security" },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,

  // Flutter Web runs on a different localhost port from the Next.js API.
  // The Flutter client sends Authorization headers, which require a CORS preflight.
  // This configuration supports browser-based local development without cookies.
  async rewrites() {
    return { beforeFiles: [{ source: '/uploads/:name*', destination: '/api/files/:name*' }], afterFiles: [], fallback: [] }
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, PATCH, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
          { key: "Access-Control-Max-Age", value: "86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
