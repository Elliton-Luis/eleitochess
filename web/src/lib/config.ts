const RAW_SERVER_URL = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim() ?? '';
const DEFAULT_PRODUCTION_WORKER_URL = 'https://eleitochess.ellitonjunior05.workers.dev';

function resolveServerBase(): string {
  if (RAW_SERVER_URL) {
    return RAW_SERVER_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocal =
      host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
    const isWorkerOrigin = host.endsWith('.workers.dev');
    // Same-origin works natively on local Vite proxy and on Cloudflare Workers Static Assets
    if (isLocal || isWorkerOrigin) {
      return '';
    }
  }
  // On Vercel (*.vercel.app) or custom static domains, connect automatically to the live Worker!
  return DEFAULT_PRODUCTION_WORKER_URL;
}

export function getApiBaseUrl(): string {
  return resolveServerBase();
}

export function getWsUrl(roomId: string): string {
  const encoded = encodeURIComponent(roomId);
  const base = resolveServerBase();
  if (base) {
    const wsBase = base.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws?roomId=${encoded}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?roomId=${encoded}`;
}
