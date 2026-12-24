// A code that unlocks Pro for Google Play's reviewers: Google asks for free access to paid features to review the app.
// The repository is public, so only the code's SHA-256 is here; the code (20 random characters) is typed into Play
// Console (App content > Sign-in details). If it ever leaks, make a new one and replace the hash: old unlocks end with
// that update. Android only: Apple does not allow codes like this, and its reviewers buy for free.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

const REVIEW_CODE_SHA256 = '9008e2231220a205fe5f4cff81858f21c102715949fec419277e2c2b2283a81b';

/** Without dashes and spaces, in capitals: however the reviewer types it. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const isReviewCode = (code: string | null | undefined, hash = REVIEW_CODE_SHA256): boolean =>
  !!code && bytesToHex(sha256(utf8ToBytes(cleanCode(code)))) === hash;
