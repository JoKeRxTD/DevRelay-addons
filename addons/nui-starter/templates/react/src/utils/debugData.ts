import { isEnvBrowser } from './misc';

interface DebugEvent<T = unknown> {
  action: string;
  data: T;
}

/** Sends fake SendNUIMessage events when the page runs in a browser during development. */
export const debugData = <P>(events: DebugEvent<P>[], timer = 500): void => {
  if (import.meta.env.MODE === 'development' && isEnvBrowser()) {
    for (const event of events) {
      setTimeout(() => {
        window.dispatchEvent(new MessageEvent('message', { data: { action: event.action, data: event.data } }));
      }, timer);
    }
  }
};
