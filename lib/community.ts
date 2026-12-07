/**
 * Songs people add from the app, as the server sends them and the phone
 * keeps them.
 *
 * Numbered from 1000 up, by the order they were added, so they can never
 * collide with the songs built from songs/*.txt, whose ids count up from 1.
 * A star or a place on one of these survives in the same way.
 */

export const COMMUNITY_FROM = 1000;

export type SongStatus = "pending" | "approved" | "rejected";

export interface CommunitySong {
  number: number;
  title: string;
  author: string | null;
  meter: string;
  stanzas: string[][];
  refrains: number[];
}

export const isCommunityNumber = (n: number): boolean => n >= COMMUNITY_FROM;

/**
 * A title reduced to what makes it the same song: case, accents, apostrophes
 * (straight or curly) and punctuation don't count. "I'll Count My Blessings"
 * and "ill count my blessings!" are one song.
 */
export const titleKey = (title: string): string =>
  title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The added songs a book should show: one per title, and none the book
 * already prints.
 *
 * A song added in the app lives in the database and on the phone that added
 * it. When the same song is later written into songs/ by hand (the usual
 * thing once its proper words have been found) the phone's copy used to stay,
 * so More Songs listed it twice: "I'll Count My Blessings" with its three
 * verses, and again with the one line that had been pasted in. The book's own
 * song wins, and of two added under one title the first in `songs` does
 * (approved before this phone's own, oldest first).
 *
 * Nothing is deleted: the phone keeps its copy, so if the book's song were
 * ever taken out, the added one would come back.
 */
export function notAlreadyIn<T extends { title: string }>(
  songs: T[],
  book: readonly { title: string }[],
): T[] {
  const taken = new Set(book.map((h) => titleKey(h.title)));
  return songs.filter((song) => {
    const key = titleKey(song.title);
    if (!key || taken.has(key)) return false;
    taken.add(key);
    return true;
  });
}
