#!/usr/bin/env node
// Writes one web page that creates the Android upload key in the developer's own
// browser, so the key never touches this repository, GitHub's logs or the chat
// (the android-upload-key workflow can't run on a public repository). The page is
// self-contained and its content policy blocks every network request.
//
//   node scripts/upload-key-page.mjs <output.html> [owner/repo]

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// Runs in the page (and in the test): an RSA-2048 key with a self-signed
// certificate in a PKCS#12 file, the same as `keytool -genkeypair` makes.
export async function createUploadKey(forge) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let password = "";
  while (password.length < 32) {
    const b = globalThis.crypto.getRandomValues(new Uint8Array(1))[0];
    if (b < 248) password += letters[b % 62]; // 248 = 4 * 62, so every letter is equally likely
  }
  const keys = await new Promise((ok, no) => forge.pki.rsa.generateKeyPair({ bits: 2048 }, (e, k) => (e ? no(e) : ok(k))));
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  const serial = globalThis.crypto.getRandomValues(new Uint8Array(8));
  serial[0] = (serial[0] & 0x7f) | 1; // positive and never zero
  cert.serialNumber = [...serial].map((b) => b.toString(16).padStart(2, "0")).join("");
  cert.validity.notBefore = new Date(Date.now() - 86400e3);
  cert.validity.notAfter = new Date(Date.now() + 10000 * 86400e3); // Google Play needs it to last past 2033
  const name = [{ name: "commonName", value: "Android Upload Key" }];
  cert.setSubject(name);
  cert.setIssuer(name);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { friendlyName: "upload", algorithm: "aes256" });
  return { password, alias: "upload", base64: forge.util.encode64(forge.asn1.toDer(p12).getBytes()) };
}

export function buildPage(forgeSource, repo) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("repo must look like owner/name");
  const safe = (js) => js.replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Create your upload key</title>
<style>
  :root { color-scheme: light; --ink: #12332a; --muted: #52675f; --green: #0c4a3b; --line: #cfdcd6; }
  body { margin: 0; background: #f3f7f5; color: var(--ink); font: 17px/1.55 system-ui, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 680px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: 1.8em; line-height: 1.2; } h2 { font-size: 1.2em; margin: 2em 0 .4em; }
  button, a.button { box-sizing: border-box; font: inherit; font-weight: 600; min-height: 44px; padding: 8px 18px; border: 0; border-radius: 10px; background: var(--green); color: #fff; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; }
  button:disabled { opacity: .55; cursor: default; } button:focus-visible, a:focus-visible { outline: 3px solid #e0a100; outline-offset: 2px; }
  .row { display: flex; gap: 12px; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding: 12px 0; flex-wrap: wrap; }
  code { font-size: .9em; overflow-wrap: anywhere; } .muted { color: var(--muted); } .buttons { display: flex; gap: 8px; flex-wrap: wrap; }
  .warn { border-left: 4px solid #e0a100; padding: 4px 0 4px 14px; }
</style>
</head>
<body>
<main>
<h1>Create your upload key</h1>
<p>This key proves to Google Play that an update comes from you. It is made on this computer, and this page can't send anything over the internet.</p>
<p class="warn">Never send the key file or its password to anyone, and don't paste them in a chat, including with Claude.</p>
<p><button id="create">Create my key</button> <span id="state" role="status" class="muted"></span></p>
<div id="done" hidden>
<h2>1. Save your backup</h2>
<p>Download both files and keep them somewhere private, such as your password manager. You need them if you ever set this up again.</p>
<p class="buttons"><button id="file">Download key file</button><button id="pass">Download password</button></p>
<h2>2. Add four secrets on GitHub</h2>
<p>Open the page below. For each row, copy the name and paste it under <b>Name</b>, copy the value and paste it under <b>Secret</b>, then press <b>Add secret</b>. GitHub hides them after that, even from you.</p>
<p><a class="button" href="https://github.com/${repo}/settings/secrets/actions/new" target="_blank" rel="noopener noreferrer">Open GitHub secrets</a></p>
<div id="rows"></div>
<h2>3. Finish</h2>
<p>Check that GitHub lists all four names, then close this page. Tell Claude "the secrets are added", and nothing more.</p>
</div>
</main>
<script>${safe(forgeSource)}</script>
<script>
${safe(createUploadKey.toString())}
const $ = (id) => document.getElementById(id);
let saved = { file: false, pass: false }, made = false;
function download(name, parts, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(parts, { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function copyButton(label, text, aria) {
  const b = document.createElement("button");
  b.textContent = label; b.setAttribute("aria-label", aria);
  b.onclick = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea");
      t.value = text; document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove();
    }
    b.textContent = ok ? "Copied" : "Could not copy"; setTimeout(() => (b.textContent = label), 1500);
  };
  return b;
}
$("create").onclick = async () => {
  $("create").disabled = true; $("state").textContent = "Creating it. This can take up to a minute.";
  try {
    const key = await createUploadKey(forge);
    made = true;
    const values = { ANDROID_KEYSTORE_BASE64: key.base64, ANDROID_KEYSTORE_PASSWORD: key.password, ANDROID_KEY_ALIAS: key.alias, ANDROID_KEY_PASSWORD: key.password };
    for (const [name, value] of Object.entries(values)) {
      const row = document.createElement("div"), code = document.createElement("code"), buttons = document.createElement("div");
      row.className = "row"; buttons.className = "buttons"; code.textContent = name;
      buttons.append(copyButton("Copy name", name, "Copy the name " + name), copyButton("Copy value", value, "Copy the value of " + name));
      row.append(code, buttons); $("rows").append(row);
    }
    $("file").onclick = () => { download("money-planner-upload-key.p12", [Uint8Array.from(atob(key.base64), (c) => c.charCodeAt(0))], "application/x-pkcs12"); saved.file = true; };
    $("pass").onclick = () => { download("money-planner-upload-key-password.txt", ["Upload key password: " + key.password + "\\nKey alias: upload\\nKeep this private.\\n"], "text/plain"); saved.pass = true; };
    $("done").hidden = false; $("state").textContent = "Your key is ready.";
  } catch (e) { $("create").disabled = false; $("state").textContent = "That did not work. Try again in Chrome or Edge. (" + e.message + ")"; }
};
addEventListener("beforeunload", (e) => { if (made && !(saved.file && saved.pass)) e.preventDefault(); });
</script>
</body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, repo = "shefoo0/financial-tracker"] = process.argv.slice(2);
  if (!out) {
    console.error("Usage: node scripts/upload-key-page.mjs <output.html> [owner/repo]");
    process.exit(2);
  }
  const forgeFile = createRequire(import.meta.url).resolve("node-forge/dist/forge.min.js");
  writeFileSync(out, buildPage(readFileSync(forgeFile, "utf8"), repo));
  console.log(`Wrote ${out}. Open it in a browser on the developer's own computer.`);
}
