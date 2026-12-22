import { lookOf, LOOK_NAMES } from '../theme';

describe('lookOf', () => {
  it('keeps real colours and turns a removed one (or anything unknown) into green', () => {
    expect(lookOf('ocean')).toBe('ocean');
    expect(lookOf('calm')).toBe('calm');
    for (const old of ['violet', 'plain', 'emerald', undefined, 7]) expect(lookOf(old)).toBe('green');
    expect(LOOK_NAMES).not.toContain('violet');
  });
});
