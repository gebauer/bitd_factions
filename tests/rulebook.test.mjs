import test from "node:test";
import assert from "node:assert/strict";
import { cleanUuid, pdfPage } from "../scripts/rulebook.mjs";

const text = { id: "t", type: "text", sort: 1 };
const second = { id: "b", type: "pdf", sort: 3 };
const first = { id: "a", type: "pdf", sort: 2 };

test("rulebook: a journal resolves to its first PDF page", () => {
  assert.equal(pdfPage({ documentName: "JournalEntry", pages: new Set([second, text, first]) }), first);
  assert.equal(pdfPage({ documentName: "JournalEntry", pages: [text] }), null);
});

test("rulebook: a page is used as it is, a missing document stays null", () => {
  assert.equal(pdfPage(first), first);
  assert.equal(pdfPage(null), null);
});

test("rulebook: UUIDs may be pasted as a link", () => {
  assert.equal(cleanUuid(" JournalEntry.abc "), "JournalEntry.abc");
  assert.equal(cleanUuid("@UUID[JournalEntry.abc.JournalEntryPage.x]{Core}"), "JournalEntry.abc.JournalEntryPage.x");
});
