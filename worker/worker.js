// Courtside proxy — a Cloudflare Worker.
//
// Browsers won't let a website read ESPN's JSON directly (ESPN doesn't send
// the CORS header that allows it). This Worker fetches the data server-side
// and returns it with that header added.
//
// It only forwards GET requests to ESPN's public JSON hosts, and only grants
// browser access to the sites listed in ALLOWED_ORIGINS, so others can't use
// up your free quota through their own websites.
//
// Usage:  https://<your-worker>.workers.dev/site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard

const ALLOWED_HOSTS = ['site.api.espn.com', 'site.web.api.espn.com'];
const ALLOWED_ORIGINS = [
  'https://amoschiu69.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return new Response('Only GET is allowed', { status: 405, headers: cors });

    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/+/, '');
    const host = path.split('/')[0];
    if (!ALLOWED_HOSTS.includes(host)) {
      return new Response('Courtside proxy: only ESPN JSON hosts are allowed.', { status: 403, headers: cors });
    }

    // Live scores refresh fast; everything else can be cached longer.
    const ttl = /scoreboard|summary/.test(path) ? 15 : 300;
    let upstream;
    try {
      upstream = await fetch(`https://${path}${url.search}`, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (Courtside NBA fan app)' },
        cf: { cacheTtl: ttl, cacheEverything: true },
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'upstream fetch failed' }), {
        status: 502, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const headers = new Headers({
      'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
      'Cache-Control': `public, max-age=${ttl}`,
      ...cors,
    });
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
