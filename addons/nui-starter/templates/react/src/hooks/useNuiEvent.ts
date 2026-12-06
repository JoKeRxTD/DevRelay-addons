import { MutableRefObject, useEffect, useRef } from 'react';
import { noop } from '../utils/misc';

interface NuiMessageData<T = unknown> {
  action: string;
  data: T;
}

/**
 * Listens for SendNUIMessage({ action = '...', data = ... }) from the client scripts.
 * @example useNuiEvent<boolean>('setVisible', setVisible)
 */
export const useNuiEvent = <T = unknown>(action: string, handler: (data: T) => void) => {
  const saved: MutableRefObject<(data: T) => void> = useRef(noop);

  useEffect(() => {
    saved.current = handler;
  }, [handler]);

  useEffect(() => {
    const listener = (event: MessageEvent<NuiMessageData<T>>) => {
      if (event.data?.action === action) saved.current(event.data.data);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [action]);
};
