// A field being typed in must stay above the keyboard on every screen, sheet and dialog.
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { KeyboardRoot, KeyboardScroll, KeyboardSpace } from '../keyboard.android';

jest.mock('react-native-keyboard-controller', () => {
  const React = jest.requireActual('react');
  const RN = jest.requireActual('react-native');
  const box = (id: string) => {
    const Box = ({ children, ...props }: { children?: unknown }) => React.createElement(RN.View, { testID: id, given: props }, children);
    return Box;
  };
  return { KeyboardProvider: box('provider'), KeyboardAwareScrollView: box('aware'), KeyboardAvoidingView: box('avoid') };
});

type Entry = { name: string; isDirectory: () => boolean };
// The app's types leave Node out; the tests run in it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readdirSync, readFileSync } = require('fs') as { readdirSync: (d: string, o: { withFileTypes: true }) => Entry[]; readFileSync: (f: string, e: 'utf8') => string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join } = require('path') as { join: (...p: string[]) => string };
declare const __dirname: string;

const SRC = join(__dirname, '../../..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.name === '__tests__' ? [] : f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.tsx') ? [join(dir, f.name)] : []));

describe('Android keyboard', () => {
  it('leaves room under the field, and passes the scroll settings on', async () => {
    await render(<KeyboardScroll scrollEnabled={false}><Text>a</Text></KeyboardScroll>);
    const p = screen.getByTestId('aware').props.given;
    expect(p.bottomOffset).toBeGreaterThanOrEqual(24);
    expect(p.scrollEnabled).toBe(false);
  });

  it('moves pop-ups up, and keeps the app drawn behind the system bars', async () => {
    await render(<KeyboardRoot><KeyboardSpace><Text>a</Text></KeyboardSpace></KeyboardRoot>);
    expect(screen.getByTestId('avoid').props.given).toMatchObject({ behavior: 'padding', automaticOffset: true });
    expect(screen.getByTestId('provider').props.given).toMatchObject({ statusBarTranslucent: true, navigationBarTranslucent: true, preserveEdgeToEdge: true });
  });
});

describe('every place to type', () => {
  it('sits in the shared screen, sheet or dialog: no other window or scroll view holds fields', () => {
    const own = files(SRC).filter((f) => {
      const code = readFileSync(f, 'utf8');
      return /<Modal\b/.test(code) || (/<(TextInput|TextField|MoneyField|AmountField|AmountInput|InstantMoneyField)\b/.test(code) && /<(ScrollView(?!\s+horizontal)|FlatList|SectionList)\b/.test(code));
    });
    expect(own.map((f) => f.slice(SRC.length + 1)).sort()).toEqual(['components/ui/Dialog.tsx', 'components/ui/Sheet.tsx']);
  });

  it('and those use the shared keyboard parts', () => {
    const code = (n: string) => readFileSync(join(SRC, n), 'utf8');
    expect(code('components/ui/Screen.tsx')).toContain('<KeyboardScroll');
    expect(code('components/ui/Sheet.tsx')).toContain('<KeyboardSpace>');
    expect(code('components/ui/Dialog.tsx')).toContain('<KeyboardSpace>');
    expect(code('app/_layout.tsx')).toContain('<KeyboardRoot>');
  });
});
