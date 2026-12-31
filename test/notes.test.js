// Runs JavaScript/script.js against a small stand-in for the page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const script = fs.readFileSync(path.join(root, "JavaScript/script.js"), "utf8");

function openPage(saved) {
  const store = new Map(saved ? [["notes", JSON.stringify(saved)]] : []);
  const elements = {};
  const element = () => ({ value: "", innerHTML: "", addEventListener(type, fn) { this[type] = fn; } });
  for (const id of ["add-btn", "note-title", "note-text", "notes"]) elements[id] = element();
  const page = {
    alerts: [],
    confirmAnswer: true,
    elements,
    notes: () => JSON.parse(store.get("notes") ?? "null"),
    add(title, text) {
      elements["note-title"].value = title;
      elements["note-text"].value = text;
      elements["add-btn"].click();
    },
  };
  const context = {
    window: {},
    document: {
      getElementById: (id) => elements[id],
      querySelector: () => ({ offsetTop: 0, classList: { add() {}, remove() {} } }),
    },
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
    },
    alert: (message) => page.alerts.push(message),
    confirm: () => page.confirmAnswer,
  };
  vm.runInNewContext(script, context);
  page.deleteNote = context.deleteNote;
  page.editNote = context.editNote;
  return page;
}

const a = { title: "Milk", text: "Two litres" };
const b = { title: "Call", text: "Ring home" };

test("a new note is saved after the existing ones and shown", () => {
  const page = openPage([a]);
  page.add(b.title, b.text);
  assert.deepEqual(page.notes(), [a, b]);
  assert.match(page.elements.notes.innerHTML, /Milk[\s\S]*Ring home/);
});

test("a note without a title or a description is refused", () => {
  const page = openPage();
  page.add("", "");
  page.add("", "text");
  page.add("title", "");
  assert.equal(page.alerts.length, 3);
  assert.equal(page.notes(), null);
  assert.match(page.elements.notes.innerHTML, /No Notes Yet/);
});

test("deleting asks first and removes only the chosen note", () => {
  const page = openPage([a, b]);
  page.confirmAnswer = false;
  page.deleteNote("0");
  assert.deepEqual(page.notes(), [a, b]);
  page.confirmAnswer = true;
  page.deleteNote("0");
  assert.deepEqual(page.notes(), [b]);
});

test("editing moves the note into the form, but never over unsaved text", () => {
  const page = openPage([a, b]);
  page.elements["note-title"].value = "draft";
  page.editNote("1");
  assert.equal(page.alerts.length, 1);
  assert.deepEqual(page.notes(), [a, b]);

  page.elements["note-title"].value = "";
  page.editNote("1");
  assert.equal(page.elements["note-title"].value, b.title);
  assert.equal(page.elements["note-text"].value, b.text);
  assert.deepEqual(page.notes(), [a]);
});

test("every local file index.html loads exists, with the same letter case", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const local = [...html.matchAll(/(?:src|href)="(?!https?:)([^"]+)"/g)].map((m) => m[1]);
  assert.ok(local.length >= 2);
  for (const file of local) {
    const dir = path.join(root, path.dirname(file));
    assert.ok(fs.readdirSync(dir).includes(path.basename(file)), file);
  }
});
