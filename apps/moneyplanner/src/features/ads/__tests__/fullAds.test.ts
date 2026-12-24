import { AWAY_MS, BREAK_GAP_MS, FRESH_MS, FullAds, START_WAIT_MS } from '../fullAds';
import { REAL_UNITS, SAMPLE_UNITS, unitFor } from '../units';

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function make() {
  const t = { now: 1_000_000_000, day: '2026-12-24', last: null as string | null };
  const made: { kind: string; ok: (v: boolean) => void; close: (v: boolean) => void; shown: boolean }[] = [];
  const ads = new FullAds({
    now: () => t.now,
    today: () => t.day,
    lastBreak: { get: async () => t.last, set: async (d) => void (t.last = d) },
    loadFull: (kind) => {
      const m = { kind, ok: (_: boolean) => {}, close: (_: boolean) => {}, shown: false };
      const loaded = new Promise<boolean>((r) => (m.ok = r));
      made.push(m);
      return {
        loaded,
        show: () => {
          m.shown = true;
          return new Promise<boolean>((r) => (m.close = r));
        },
      };
    },
  });
  const of = (kind: string) => made.filter((m) => m.kind === kind);
  return { ads, t, of };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('start ad', () => {
  it('waits for the ad, shows it and goes on when it is closed; then not again until the app is opened again', async () => {
    const { ads, t, of } = make();
    let done: boolean | null = null;
    void ads.start(START_WAIT_MS).then((v) => (done = v));
    ads.setState('on');
    await flush();
    expect(done).toBeNull();
    of('start')[0].ok(true);
    await flush();
    expect(of('start')[0].shown).toBe(true);
    expect(done).toBeNull();
    of('start')[0].close(true);
    await flush();
    expect(done).toBe(true);

    of('start')[1].ok(true);
    await flush();
    expect(await ads.start(0)).toBe(false);
    ads.left();
    t.now += AWAY_MS - 1;
    ads.cameBack();
    expect(await ads.start(0)).toBe(false);
    ads.left();
    t.now += AWAY_MS;
    ads.cameBack();
    void ads.start(0);
    await flush();
    expect(of('start')[1].shown).toBe(true);
  });

  it('opens the app without it when it is slow, and does not show it later over the app', async () => {
    const { ads, of } = make();
    ads.setState('on');
    const p = ads.start(START_WAIT_MS);
    await jest.advanceTimersByTimeAsync(START_WAIT_MS);
    expect(await p).toBe(false);
    of('start')[0].ok(true);
    await flush();
    expect(await ads.start(0)).toBe(false);
    expect(of('start')[0].shown).toBe(false);
  });

  it('goes on at once when there is no ad, or ads are off (Pro, setup, no consent)', async () => {
    const a = make();
    a.ads.setState('on');
    const p = a.ads.start(START_WAIT_MS);
    a.of('start')[0].ok(false);
    expect(await p).toBe(false);

    const b = make();
    const q = b.ads.start(START_WAIT_MS);
    b.ads.setState('off');
    expect(await q).toBe(false);
    expect(b.of('start')).toHaveLength(0);
  });

  it('does not interrupt the first visit after setup', async () => {
    const { ads, of } = make();
    ads.skipThisStart();
    ads.setState('on');
    of('start')[0].ok(true);
    await flush();
    expect(await ads.start(START_WAIT_MS)).toBe(false);
  });

  it('drops a loaded ad when Pro is bought, and one that is too old', async () => {
    const a = make();
    a.ads.setState('on');
    a.of('start')[0].ok(true);
    await flush();
    a.ads.setState('off');
    expect(await a.ads.start(0)).toBe(false);

    const b = make();
    b.ads.setState('on');
    b.of('start')[0].ok(true);
    await flush();
    b.t.now += FRESH_MS + 1;
    expect(await b.ads.start(0)).toBe(false);
    expect(b.of('start')).toHaveLength(2);
  });
});

describe('break ad', () => {
  const ready = async (x: ReturnType<typeof make>) => {
    x.ads.setState('on');
    await x.ads.prepareBreak();
    x.of('break').at(-1)?.ok(true);
    await flush();
  };

  it('shows once a day', async () => {
    const x = make();
    await ready(x);
    const p = x.ads.takeBreak();
    x.of('break')[0].close(true);
    expect(await p).toBe(true);
    expect(x.t.last).toBe('2026-12-24');
    x.t.now += 10 * BREAK_GAP_MS;
    await x.ads.prepareBreak();
    expect(x.of('break')).toHaveLength(1);
    x.t.day = '2026-12-25';
    await x.ads.prepareBreak();
    expect(x.of('break')).toHaveLength(2);
  });

  it('not right after a start ad, nor when the app has just come back (it may be locking)', async () => {
    const x = make();
    x.ads.setState('on');
    x.of('start')[0].ok(true);
    await flush();
    const s = x.ads.start(0);
    await flush();
    x.of('start')[0].close(true);
    await s;
    await ready(x);
    expect(await x.ads.takeBreak()).toBe(false);
    x.t.now += BREAK_GAP_MS;
    x.ads.left();
    expect(await x.ads.takeBreak()).toBe(false);
    x.ads.cameBack();
    expect(await x.ads.takeBreak()).toBe(false);
    x.t.now += 2000;
    void x.ads.takeBreak();
    await flush();
    expect(x.of('break')[0].shown).toBe(true);
  });
});

it('shows real ads only in a build that asks for them', () => {
  expect(unitFor('banner')).toBe(SAMPLE_UNITS.banner);
  expect(unitFor('break', true)).toBe(REAL_UNITS.break);
  const real = Object.values(REAL_UNITS);
  expect(new Set(real).size).toBe(real.length);
  for (const u of real) expect(u).toMatch(/^ca-app-pub-6436972338326734\/\d{10}$/);
  for (const u of Object.values(SAMPLE_UNITS)) expect(u).toMatch(/^ca-app-pub-3940256099942544\//);
});
