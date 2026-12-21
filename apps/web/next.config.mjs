// The console talks to the API on the same origin so session cookies stay SameSite=Strict and HttpOnly, and no
// CORS is needed. On Vercel (VIOI_EMBEDDED_API=1) app/v1/[...path] runs the API in-process; locally /v1 is
// rewritten to the standalone API before routes are matched. VIOI_API_ORIGIN is server-side only.
const embeddedApi = process.env.VIOI_EMBEDDED_API === '1';
const api = process.env.VIOI_API_ORIGIN ?? 'http://127.0.0.1:8787';
// React dev tooling needs eval; production builds never get it.
const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';
const security = [
  { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' 'unsafe-inline'${devEval}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
];
// noindex everywhere until launch is approved (G10); afterwards only the console and the API stay out of search
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
const indexable = process.env.VIOI_INDEXABLE === '1';
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@vioi/api', '@vioi/db', '@vioi/finance-core'],
  serverExternalPackages: ['pg'],
  async rewrites() {
    return embeddedApi ? [] : { beforeFiles: [{ source: '/v1/:path*', destination: `${api}/v1/:path*` }], afterFiles: [], fallback: [] };
  },
  // api.vioi.app (used by the iOS app) serves only the API; anything else goes to the website
  async redirects() {
    return [{ source: '/:path((?!v1/).*)', has: [{ type: 'host', value: 'api.vioi.app' }], destination: 'https://vioi.app/:path', permanent: false }];
  },
  async headers() {
    const apiHost = { source: '/:path*', has: [{ type: 'host', value: 'api.vioi.app' }], headers: noindex };
    return indexable
      ? [{ source: '/:path*', headers: security }, { source: '/app/:path*', headers: noindex }, apiHost]
      : [{ source: '/:path*', headers: [...security, ...noindex] }];
  },
};
