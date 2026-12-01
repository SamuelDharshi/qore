/** @type {import('next').NextConfig} */
export default {
  async rewrites() {
    const target = process.env.ORCHESTRATOR_URL ?? "http://127.0.0.1:8800";
    return [{ source: "/api/:path*", destination: `${target}/:path*` }];
  },
  // The crew's audits can take a while.
  experimental: { proxyTimeout: 300_000 },
};
