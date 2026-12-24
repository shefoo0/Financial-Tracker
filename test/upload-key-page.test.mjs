import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPage, createUploadKey } from "../scripts/upload-key-page.mjs";

const forge = createRequire(import.meta.url)("node-forge");
const hasKeytool = (() => { try { execFileSync("keytool", ["-help"], { stdio: "ignore" }); return true; } catch { return false; } })();

// A throwaway key made for this test only, deleted at the end.
test("makes a key that Java's keytool opens, valid past 2033", { skip: !hasKeytool && "keytool not installed" }, async () => {
  const key = await createUploadKey(forge);
  assert.match(key.password, /^[A-Za-z0-9]{32}$/);
  const dir = mkdtempSync(join(tmpdir(), "throwaway-key-"));
  try {
    writeFileSync(join(dir, "test-key"), Buffer.from(key.base64, "base64"));
    const out = execFileSync("keytool", ["-list", "-v", "-keystore", join(dir, "test-key"), "-storepass", key.password, "-alias", key.alias], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    assert.match(out, /PrivateKeyEntry/);
    assert.match(out, /CN=Android Upload Key/);
    assert.match(out, /SHA256withRSA/);
    assert.ok(Number(/until: .*?(\d{4})\s/.exec(out)[1]) > 2033);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the page can't use the network, and checks the repository name", () => {
  const html = buildPage("var forge;", "owner/repo");
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /connect-src|<script src|<link/);
  assert.match(html, /github\.com\/owner\/repo\/settings\/secrets\/actions\/new/);
  assert.throws(() => buildPage("", 'x"><script>'), /owner\/name/);
});
