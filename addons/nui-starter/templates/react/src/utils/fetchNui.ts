import { isEnvBrowser } from './misc';

/**
 * Calls a RegisterNUICallback in the client scripts and returns what it passes to cb().
 * In a browser there is no game: give mock data to test with.
 */
export async function fetchNui<T = unknown>(eventName: string, data?: unknown, mock?: { data: T; delay?: number }): Promise<T> {
  if (isEnvBrowser()) {
    if (!mock) return new Promise(() => {});
    await new Promise((resolve) => setTimeout(resolve, mock.delay ?? 0));
    return mock.data;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resourceName = (window as any).GetParentResourceName ? (window as any).GetParentResourceName() : 'nui-frame-app';
  const resp = await fetch(`https://${resourceName}/${eventName}`, {
    method: 'post',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(data ?? {}),
  });
  return resp.json();
}
