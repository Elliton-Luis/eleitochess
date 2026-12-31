import { ChessRoomDO, type Env } from './ChessRoomDO.js';

export { ChessRoomDO };

function generateRoomId(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}

function sanitizeRoomId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || generateRoomId();
}

function buildCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowed.length === 0) {
    headers.set('Access-Control-Allow-Origin', origin ?? '*');
  } else if (origin && allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }

  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  return headers;
}

function withCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of buildCorsHeaders(request, env).entries()) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return withCors(
        Response.json({ ok: true, service: 'eleitochess-worker', now: Date.now() }),
        request,
        env
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const roomId = generateRoomId();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://room.internal/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, roomId }),
      });
      return withCors(res, request, env);
    }

    const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (request.method === 'GET' && roomMatch) {
      const roomId = sanitizeRoomId(decodeURIComponent(roomMatch[1]));
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://room.internal/state');
      return withCors(res, request, env);
    }

    if (url.pathname === '/ws') {
      const roomId = sanitizeRoomId(url.searchParams.get('roomId') || 'mesa');
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return withCors(Response.json({ error: 'Rota não encontrada.' }, { status: 404 }), request, env);
  },
} satisfies ExportedHandler<Env>;
