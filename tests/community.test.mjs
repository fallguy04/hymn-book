// Songs added in the app, against the real More Songs.
//
// lib/community.ts has no runtime imports, so Node loads it directly.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { notAlreadyIn, titleKey } from "../lib/community.ts";

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const otherSongs = read("../data/hymnals/other-songs.json");
const pendingSongs = read("../data/pending-songs.json").songs;

const added = (number, title, lines = ["a line"]) => ({
  number,
  title,
  author: null,
  meter: "",
  stanzas: [lines],
  refrains: [],
});

describe("titleKey", () => {
  test("case, apostrophes and punctuation don't make a different song", () => {
    assert.equal(titleKey("I'll Count My Blessings"), titleKey("ill count my blessings"));
    assert.equal(titleKey("I’ll Count My Blessings!"), titleKey("I'll Count My Blessings"));
    assert.equal(titleKey("  Holy, Holy, Holy  "), "holy holy holy");
  });

  test("different words are different songs", () => {
    assert.notEqual(titleKey("Count Your Blessings"), titleKey("I'll Count My Blessings"));
  });
});

describe("notAlreadyIn", () => {
  test("the one-line copy added in the app gives way to the book's own", () => {
    // Submission 1 as it sits in the database: the words were one line.
    const phone = [added(1001, "I'll Count My Blessings", ["I lift my heart today"])];
    assert.deepEqual(notAlreadyIn(phone, otherSongs.hymns), []);

    const real = otherSongs.hymns.filter((h) => titleKey(h.title) === titleKey("I'll Count My Blessings"));
    assert.equal(real.length, 1);
    assert.ok(real[0].stanzas.length >= 4, "the book's copy has its verses and refrain");
  });

  test("a song the book doesn't have stays", () => {
    const phone = [added(1002, "A Song Nobody Has Printed Yet")];
    assert.deepEqual(notAlreadyIn(phone, otherSongs.hymns), phone);
  });

  test("two added under one title: the first wins", () => {
    const approved = added(1003, "Some New Song");
    const mine = added(1004, "some new song");
    assert.deepEqual(notAlreadyIn([approved, mine], otherSongs.hymns), [approved]);
  });

  test("a song with no title is not shown", () => {
    assert.deepEqual(notAlreadyIn([added(1005, " ")], []), []);
  });
});

describe("More Songs itself", () => {
  test("no two songs share a title", () => {
    const seen = new Map();
    for (const hymn of otherSongs.hymns) {
      const key = titleKey(hymn.title);
      assert.ok(!seen.has(key), `"${hymn.title}" is in More Songs twice (#${seen.get(key)} and #${hymn.number})`);
      seen.set(key, hymn.number);
    }
  });

  test("a song with words is no longer listed as waiting for them", () => {
    const printed = new Set(otherSongs.hymns.map((h) => titleKey(h.title)));
    const both = pendingSongs.filter((s) => printed.has(titleKey(s.title))).map((s) => s.title);
    assert.deepEqual(both, [], "delete these from data/pending-songs.json now that songs/ has them");
  });
});
