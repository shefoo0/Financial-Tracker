import { test } from "node:test";
import assert from "node:assert/strict";
import { focusedField, keyboardTop, problem } from "../scripts/check-keyboard.mjs";

const node = (id, focused, bounds, cls = "android.widget.EditText") =>
  `<node index="0" text="1500" resource-id="${id}" class="${cls}" focusable="true" focused="${focused}" bounds="${bounds}" />`;
const DUMP = `  InsetsSource id=3 type=statusBars frame=[0,0][1080,136] visible=true flags=
    InsetsSource id=3 type=ime frame=[0,1517][1080,2400] visible=true flags=
    InsetsSource id=9 type=navigationBars frame=[0,2337][1080,2400] visible=true`;

test("finds the focused text field, not other focused views", () => {
  const xml = `<hierarchy>${node("list", "true", "[0,0][1080,2400]", "android.widget.ScrollView")}${node("a", "false", "[0,100][900,200]")}${node("debt-monthly", "true", "[42,1200][1038,1331]")}</hierarchy>`;
  assert.deepEqual(focusedField(xml), { id: "debt-monthly", top: 1200, bottom: 1331 });
  assert.equal(focusedField("<hierarchy />"), null);
});

test("reads where the keyboard starts, and that it is closed", () => {
  assert.equal(keyboardTop(DUMP), 1517);
  assert.equal(keyboardTop(DUMP.replace("[1080,2400] visible=true flags=\n    InsetsSource id=9", "[1080,2400] visible=false flags=\n    InsetsSource id=9")), null);
  assert.equal(keyboardTop(""), null);
});

test("a covered, cut off or missing field fails; one above the keyboard passes", () => {
  assert.equal(problem({ id: "x", top: 1200, bottom: 1331 }, 1517), null);
  assert.match(problem({ id: "x", top: 1500, bottom: 1631 }, 1517), /behind the keyboard/);
  assert.match(problem({ id: "x", top: 1500, bottom: 1510 }, 1517), /cut off/);
  assert.match(problem(null, 1517), /no text field/);
  assert.match(problem({ id: "x", top: 1200, bottom: 1331 }, null), /not open/);
});
