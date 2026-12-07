/** @type {import('next').NextConfig} */
const api = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";

const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // In production Caddy sends /api and /media straight to the API and file store.
  // These rewrites make the same paths work in development.
  // The scanner's readers (zxing-cpp, Tesseract) are large and change only with a new version: keep them a week.
  async headers() {
    return [{ source: "/ocr/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] }];
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/media/:path*", destination: `${process.env.MEDIA_DEV_URL || api + "/media"}/:path*` },
      // QR labels are printed in capitals (smaller QR): HTTPS://RIOSTORE.NET/I/CODE
      { source: "/I/:code", destination: "/i/:code" },
    ];
  },
};

export default nextConfig;
