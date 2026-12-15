// Courtside settings: where ESPN data requests go.
// Browsers block reading ESPN directly, so requests are forwarded:
//  - On Vercel (*.vercel.app), vercel.json forwards /proxy/... to ESPN. Nothing to set.
//  - Elsewhere (e.g. GitHub Pages), paste a Cloudflare Worker address below if you set one up.
window.COURTSIDE_PROXY = location.hostname.endsWith('.vercel.app')
  ? '/proxy'
  : '';  // e.g. 'https://courtside-proxy.yourname.workers.dev'
