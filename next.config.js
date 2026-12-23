/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
    remotePatterns: [{ protocol: 'https', hostname: 'avatars.githubusercontent.com', pathname: '/**' }],
  },
  serverExternalPackages: ['mongodb'],
  async headers() {
    const security = [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ]
    // The API is same-origin by default; set CORS_ORIGINS to allow one other origin.
    const cors = process.env.CORS_ORIGINS
      ? [
          { source: '/api/:path*', headers: [
            { key: 'Access-Control-Allow-Origin', value: process.env.CORS_ORIGINS },
            { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
            { key: 'Access-Control-Allow-Headers', value: 'Content-Type' },
          ] },
        ]
      : []
    return [{ source: '/(.*)', headers: security }, ...cors]
  },
}

module.exports = nextConfig
