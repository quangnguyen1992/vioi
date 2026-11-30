// The console talks to the API through a same-origin rewrite so session cookies stay SameSite=Strict and
// HttpOnly, and no CORS is needed. VIOI_API_ORIGIN is server-side only.
const api = process.env.VIOI_API_ORIGIN ?? 'http://127.0.0.1:8787';
// React dev tooling needs eval; production builds never get it.
const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';
const security = [
  { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' 'unsafe-inline'${devEval}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() { return [{ source: '/v1/:path*', destination: `${api}/v1/:path*` }]; },
  async headers() { return [{ source: '/:path*', headers: security }]; },
};
