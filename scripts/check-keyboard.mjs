#!/usr/bin/env node
// Checks on a running Android emulator that the field being typed in is above
// the keyboard. Run it while a Maestro flow has just typed into a field
// (run-maestro.sh does, with MAESTRO_AFTER_FLOW). Maestro itself can't tell: a
// field behind the keyboard still counts as visible.
//
//   node scripts/check-keyboard.mjs
//
// Exit code 1 when the field is covered, or no field or keyboard is found.

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** The focused text field's box on screen ({ id, top, bottom }) from a `uiautomator dump`, or null. */
export function focusedField(xml) {
  for (const [node] of xml.matchAll(/<node [^>]*>/g)) {
    if (!/ focused="true"/.test(node) || !/ class="[^"]*EditText"/.test(node)) continue;
    const b = / bounds="\[-?\d+,(-?\d+)\]\[-?\d+,(-?\d+)\]"/.exec(node);
    if (b) return { id: / resource-id="([^"]*)"/.exec(node)?.[1] ?? "", top: Number(b[1]), bottom: Number(b[2]) };
  }
  return null;
}

/** The top edge of the keyboard on screen from `dumpsys window`, or null when it is closed. */
export function keyboardTop(dump) {
  const tops = [];
  for (const line of dump.split("\n")) {
    if (!/InsetsSource\b.*\btype=ime\b/.test(line) || !/\bvisible=true\b/.test(line)) continue;
    const f = /\bframe=\[-?\d+,(\d+)\]\[\d+,(\d+)\]/.exec(line);
    if (f && Number(f[2]) > Number(f[1])) tops.push(Number(f[1]));
  }
  return tops.length ? Math.min(...tops) : null;
}

/** What is wrong, or null when the whole field is on screen above the keyboard. */
export function problem(field, top) {
  if (top === null) return "the keyboard is not open";
  if (!field) return "no text field has the focus";
  if (field.bottom - field.top < 40) return `the field ${field.id} is cut off (${field.top} to ${field.bottom})`;
  if (field.bottom > top) return `the field ${field.id} (${field.top} to ${field.bottom}) is behind the keyboard, which starts at ${top}`;
  return null;
}

const adb = (...args) => spawnSync("adb", args, { encoding: "utf8", timeout: 40_000, maxBuffer: 64 * 1024 * 1024 }).stdout ?? "";

function main() {
  let said = "";
  // The screen may still be moving: look again a few times.
  for (let i = 0; i < 4; i++) {
    spawnSync("sleep", ["2"]);
    const dump = adb("shell", "dumpsys", "window");
    adb("shell", "uiautomator", "dump", "/sdcard/keyboard-check.xml");
    const field = focusedField(adb("shell", "cat", "/sdcard/keyboard-check.xml"));
    const top = keyboardTop(dump);
    said = problem(field, top);
    if (!said) {
      console.log(`Keyboard check passed: ${field.id} ends at ${field.bottom}, the keyboard starts at ${top}.`);
      return 0;
    }
    if (i === 3 && top === null) console.log(dump.split("\n").filter((l) => /\bime\b|InputMethod/i.test(l)).slice(0, 25).join("\n"));
  }
  console.log(`::error::Keyboard check failed: ${said}.`);
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main());
