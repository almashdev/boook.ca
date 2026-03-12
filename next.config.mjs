/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    turbopackUseSystemTlsCerts: true,
  },
  async redirects() {
    return [
      { source: "/for-owners", destination: "/owners", permanent: true },
      { source: "/for-vehicles", destination: "/owners", permanent: true },
      { source: "/for-investors", destination: "/owners", permanent: true },
      { source: "/concierge", destination: "/book", permanent: true },
      { source: "/about", destination: "/contact", permanent: true },
      { source: "/calculator", destination: "/#calculator", permanent: false },
    ]
  },
}

export default nextConfig
