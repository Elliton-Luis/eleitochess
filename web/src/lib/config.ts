const RAW_SERVER_URL = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim() ?? '';

export function getApiBaseUrl(): string {
  if (!RAW_SERVER_URL) return '';
  return RAW_SERVER_URL.replace(/\/+$/, '');
}

export function getWsUrl(roomId: string): string {
  const encoded = encodeURIComponent(roomId);
  if (RAW_SERVER_URL) {
    const base = RAW_SERVER_URL.replace(/\/+$/, '');
    const wsBase = base.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws?roomId=${encoded}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?roomId=${encoded}`;
}
