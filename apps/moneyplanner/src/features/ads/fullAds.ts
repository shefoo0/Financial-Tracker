// When a full-screen ad may show (developer, 2026-12-24):
// - "start": each time the app is opened, over the opening, before Home appears. If it isn't there within a moment the
//   app opens without it. Coming back after a minute away counts as opening again (Android keeps a closed app
//   running, and the lock asks for the PIN again after the same minute); a quick look at another app doesn't.
// - "break": at most once a day, on the way back from "Your balance ahead", and not right after a start ad.
// Never during setup or over the lock screen, and never for Pro.
import type { AdSdk, FullAd } from './types';

export const START_WAIT_MS = 5000;
export const AWAY_MS = 60_000;
/** Google's limit: a start ad loaded longer ago than this is not shown. */
export const FRESH_MS = 4 * 3600_000;
export const BREAK_GAP_MS = 3 * 60_000;
/** An app that just came back to the front may be about to lock: no ad then. */
const SETTLED_MS = 1500;

interface Held {
  ad: FullAd;
  ready: boolean;
  at: number;
}
type State = 'pending' | 'off' | 'on';

export interface FullAdsDeps {
  loadFull: AdSdk['loadFull'];
  now: () => number;
  today: () => string;
  /** The day the last break ad showed. */
  lastBreak: { get: () => Promise<string | null>; set: (day: string) => Promise<void> };
}

export class FullAds {
  private state: State = 'pending';
  private waiters: (() => void)[] = [];
  private held: Held | null = null;
  private breakAd: Held | null = null;
  private due = true;
  private showing = false;
  private lastShown = -Infinity;
  private leftAt: number | null = null;
  private activeSince = -Infinity;
  private inFront = true;

  constructor(private deps: FullAdsDeps) {}

  /** `on` when ads may be requested; `off` for Pro, during setup or without consent. */
  setState(state: State) {
    if (state === this.state) return;
    this.state = state;
    if (state === 'on') this.loadStart();
    if (state === 'off') this.held = this.breakAd = null;
    this.wake();
  }

  /** Whether a start ad is due and may still come. */
  expected() {
    return this.due && !this.showing && this.state !== 'off';
  }

  /** Whether a start ad can show at once. */
  ready() {
    return this.expected() && this.isOn() && !!this.held?.ready;
  }

  /** The first visit, straight after setup, is not interrupted. */
  skipThisStart() {
    this.due = false;
  }

  left() {
    this.inFront = false;
    if (this.leftAt == null) this.leftAt = this.deps.now();
  }

  cameBack() {
    const now = this.deps.now();
    if (!this.showing && this.leftAt != null && now - this.leftAt >= AWAY_MS) this.due = true;
    this.leftAt = null;
    this.inFront = true;
    this.activeSince = now;
  }

  /** Shows the start ad if one is due, waiting at most `wait` for it. Resolves when the app may go on. */
  async start(wait: number): Promise<boolean> {
    if (!this.due || this.showing || this.state === 'off') return false;
    if (wait > 0) await Promise.race([this.startSettled(), new Promise<void>((r) => setTimeout(r, wait))]);
    // Whatever happens now, the user goes on to the app: no ad pops up later over what they are doing.
    this.due = false;
    const held = this.held;
    // Read again: Pro or the consent may have changed while waiting.
    if (!this.isOn() || !this.inFront || !held?.ready) return false;
    this.held = null;
    if (this.deps.now() - held.at > FRESH_MS) {
      this.loadStart();
      return false;
    }
    const shown = await this.show(held.ad);
    if (this.isOn()) this.loadStart();
    return shown;
  }

  /** Gets the break ad ready, if today's has not shown yet. */
  async prepareBreak() {
    if (!this.isOn() || this.breakAd || (await this.deps.lastBreak.get()) === this.deps.today()) return;
    if (this.isOn() && !this.breakAd) this.breakAd = this.load('break');
  }

  async takeBreak(): Promise<boolean> {
    const now = this.deps.now();
    const held = this.breakAd;
    if (!this.isOn() || this.showing || !this.inFront || !held?.ready) return false;
    if (now - this.lastShown < BREAK_GAP_MS || now - this.activeSince < SETTLED_MS) return false;
    this.breakAd = null;
    // An interstitial may be shown for an hour after it is loaded.
    if (now - held.at > 3600_000) return false;
    const shown = await this.show(held.ad);
    if (shown) await this.deps.lastBreak.set(this.deps.today());
    return shown;
  }

  private isOn() {
    return this.state === 'on';
  }

  private async show(ad: FullAd): Promise<boolean> {
    this.showing = true;
    try {
      return await ad.show();
    } catch {
      return false;
    } finally {
      this.showing = false;
      this.lastShown = this.deps.now();
    }
  }

  private load(kind: 'start' | 'break'): Held | null {
    const ad = this.deps.loadFull(kind);
    if (!ad) return null;
    const held: Held = { ad, ready: false, at: 0 };
    ad.loaded.then((ok) => {
      if (ok) {
        held.ready = true;
        held.at = this.deps.now();
      } else if (this.held === held) this.held = null;
      else if (this.breakAd === held) this.breakAd = null;
      this.wake();
    });
    return held;
  }

  private loadStart() {
    this.held = this.load('start');
  }

  /** Until there is an ad to show, or it is clear that there won't be one. */
  private async startSettled() {
    while (this.state === 'pending' || (this.isOn() && this.held && !this.held.ready)) await new Promise<void>((r) => this.waiters.push(r));
  }

  private wake() {
    const w = this.waiters;
    this.waiters = [];
    w.forEach((f) => f());
  }
}
