/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  async rewrites() {
    return {
      beforeFiles: ['/', '/admin', '/participant', '/race-screen', '/host'].map(source => ({
        source,
        missing: [{type:'query',key:'classic',value:'1'}],
        destination:'/race-ui'
      })),
      afterFiles: [], fallback: []
    }
  },
  env: {
    NEXT_PUBLIC_SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000',
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'
  }
};

module.exports = nextConfig;
