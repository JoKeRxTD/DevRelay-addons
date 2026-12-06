import { useEffect, useState } from 'react';
import { Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { fetchNui } from '../utils/fetchNui';
import { debugData } from '../utils/debugData';
import { isEnvBrowser } from '../utils/misc';

// In a browser (npm start) there is no game, so pretend the client opened the UI.
debugData([{ action: 'setVisible', data: true }]);

interface ClientData {
  x: number;
  y: number;
  z: number;
}

export default function App() {
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<ClientData | null>(null);

  useNuiEvent<boolean>('setVisible', setVisible);

  // Escape closes the UI and gives the mouse and keyboard back to the game.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  const close = () => {
    if (isEnvBrowser()) setVisible(false);
    else fetchNui('hideFrame');
  };

  const getClientData = () => {
    fetchNui<ClientData>('getClientData', undefined, { data: { x: 100, y: 200, z: 30 } }).then(setData);
  };

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // A backdrop only in the browser, so the card is easy to see while you work on it.
        background: isEnvBrowser() ? '#1a1b1e' : 'transparent',
      }}
    >
      {visible && (
        <Paper shadow="xl" p="lg" w={380} withBorder>
          <Stack gap="sm">
            <Group justify="space-between">
              <Title order={3}>__RESOURCE__</Title>
              <Badge variant="light">NUI</Badge>
            </Group>
            <Text size="sm" c="dimmed">
              React, TypeScript and Mantine. Edit web/src/components/App.tsx, then run npm run build in web.
            </Text>
            {data && (
              <Text size="sm" ff="monospace">
                {data.x.toFixed(2)}, {data.y.toFixed(2)}, {data.z.toFixed(2)}
              </Text>
            )}
            <Group justify="flex-end">
              <Button variant="default" onClick={close}>
                Close
              </Button>
              <Button onClick={getClientData}>Get my coords</Button>
            </Group>
          </Stack>
        </Paper>
      )}
    </div>
  );
}
