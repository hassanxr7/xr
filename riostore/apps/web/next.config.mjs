/** @type {import('next').NextConfig} */
const api = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";

const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // In production Caddy sends /api and /media straight to the API and file store.
  // These rewrites make the same paths work in development.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/media/:path*", destination: `${process.env.MEDIA_DEV_URL || api + "/media"}/:path*` },
    ];
  },
};

export default nextConfig;
