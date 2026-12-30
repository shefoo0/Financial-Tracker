// The recent apps picture must not show amounts (plugins/with-private-recents.js).
import app from '../../app.json';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addPrivateRecents } = require('../../plugins/with-private-recents') as { addPrivateRecents: (source: string) => string };

const ACTIVITY = `class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}`;

describe('recent apps picture', () => {
  it('is switched off right after the activity is created; only older phones block screenshots', () => {
    const out = addPrivateRecents(ACTIVITY);
    expect(out).toMatch(/super\.onCreate\(null\)\s+\/\/ with-private-recents[^\n]*\n\s+if \([^\n]*TIRAMISU\) \{\s+setRecentsScreenshotEnabled\(false\)\s+\} else \{\s+window\.addFlags\([^\n]*FLAG_SECURE\)\s+\}\s+\}/);
  });

  it('is added once, and a changed template fails the build', () => {
    const once = addPrivateRecents(ACTIVITY);
    expect(addPrivateRecents(once)).toBe(once);
    expect(() => addPrivateRecents('class MainActivity')).toThrow('no super.onCreate');
  });

  it('is part of the app config', () => {
    expect(app.expo.plugins).toContain('./plugins/with-private-recents');
  });
});
