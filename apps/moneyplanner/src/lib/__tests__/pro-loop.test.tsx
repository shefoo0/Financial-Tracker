// The store must be asked once per launch. With the default `verify` the provider once reconnected on every render,
// without end, which kept the phone's store service busy for as long as the app was open.
import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ProProvider } from '../pro';
import type { ProStore } from '../purchases';

it('connects to the store once, however often the provider draws again', async () => {
  let connects = 0;
  const store = {
    connect: async () => {
      connects += 1;
      return connects < 20; // stops a runaway loop, so a failure is a clear count and not a hang
    },
    disconnect: async () => {},
    listen: () => () => {},
    products: async () => [],
    owned: async () => null,
    restore: async () => null,
    buy: async () => {},
  } as unknown as ProStore;
  const view = await render(
    <ProProvider store={store}>
      <Text>app</Text>
    </ProProvider>,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
  expect(connects).toBe(1);
  await view.unmount();
});
