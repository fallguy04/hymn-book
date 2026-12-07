"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Delete, Search } from "lucide-react";
import Overlay, { SheetGrip } from "@/components/ui/Overlay";
import { type Hymn, getDefaultHymnal, getHymn, reachableDigits } from "@/lib/hymnals";
import { MAX_DIGITS, primaryName } from "@/lib/books";

interface NumberPadProps {
  /** A digit typed on a keyboard before the pad was open. */
  seed?: string;
  /** Recent hymn numbers in the collection, most recent first. */
  recents: number[];
  onGo: (number: number) => void;
  onWordSearch: () => void;
  onClose: () => void;
}

/** A light tick on each press; silently absent where unsupported. */
const tick = () => navigator.vibrate?.(8);

/**
 * Type a number, go.
 *
 * Numbers are what get called out from the front, and they are the printed
 * collection's numbers — the other book's are internal ids nobody ever says.
 * So the pad dials the collection only.
 *
 * Searching by words sits at the top of the sheet, looking like the search
 * field it opens. It used to be a wide bar right under Go, and a thumb
 * reaching for Go would land on it. Now the two are the sheet's whole height
 * apart, and nothing sits below Go.
 *
 * The number lives here, not in the page, so every opening starts empty. It
 * used to survive closing: type 24, close, reopen, and the next call became
 * hymn 245.
 */
export default function NumberPad({ seed = "", recents, onGo, onWordSearch, onClose }: NumberPadProps) {
  const book = getDefaultHymnal();
  const [digits, setDigits] = useState(() => (getHymn(book, Number(seed)) ? seed : ""));

  const target: Hymn | undefined = digits ? getHymn(book, Number(digits)) : undefined;
  const reachable = reachableDigits(book, digits);
  const canGrow = digits.length < MAX_DIGITS && reachable.size > 0;
  const isDead = (key: string) => digits.length >= MAX_DIGITS || !reachable.has(key);

  // Pure updates, so a key and the keyboard can share them. The keyboard used
  // to skip the dead-key rule entirely and could type "024" or "600".
  const press = (key: string) =>
    setDigits((prev) =>
      prev.length < MAX_DIGITS && reachableDigits(book, prev).has(key) ? prev + key : prev,
    );
  const backspace = () => setDigits((prev) => prev.slice(0, -1));
  const go = () => {
    if (target) onGo(target.number);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        // A focused key answers its own Enter; without this guard one press
        // both submitted and typed.
        e.preventDefault();
        go();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const shownRecents = recents.slice(0, 3).flatMap((n) => {
    const hymn = getHymn(book, n);
    return hymn ? [hymn] : [];
  });

  /** Every key is the same shape; what it does decides its surface. */
  const KEY = "press flex h-[3.75rem] select-none items-center justify-center rounded-[1.15rem] touch-manipulation";

  const digitKey = (key: string) => {
    const dead = isDead(key);
    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          tick();
          press(key);
        }}
        disabled={dead}
        className={`${KEY} font-serif text-[1.85rem] tabular-nums ${
          dead
            ? "bg-paper-key/45 text-paper-faint/45"
            : "bg-paper-key text-paper-ink shadow-[inset_0_-1.5px_0_var(--rule)]"
        }`}
      >
        {key}
      </button>
    );
  };

  return (
    <Overlay label="Go to a hymn by number" placement="bottom" onClose={onClose}>
      <SheetGrip label="Close keypad" />

      <div className="px-5 pb-5">
        <button
          type="button"
          onClick={onWordSearch}
          aria-label="Word search"
          className="press flex min-h-12 w-full items-center gap-2.5 rounded-full bg-paper-sunken px-4 text-left"
        >
          <Search className="h-[1.1rem] w-[1.1rem] shrink-0 text-paper-faint" />
          <span className="font-serif text-[1.08rem] text-paper-faint">Search words</span>
        </button>

        {/* What you are about to open: the number large in gold, the hymn's
            first line under it. Before a digit, your last few hymns. */}
        <p role="status" className="sr-only">
          {target ? `${target.number}, ${primaryName(book, target)}` : digits}
        </p>
        <div className="my-1 flex h-[7rem] flex-col items-center justify-center text-center">
          {digits ? (
            <>
              <span
                aria-hidden
                className="font-serif text-[3.1rem] font-semibold leading-none tracking-[-0.02em] tabular-nums text-paper-accent"
              >
                {digits}
                {canGrow && <i className="digit-wait" />}
              </span>
              <span
                aria-hidden
                className="mt-2.5 line-clamp-1 max-w-full px-2 font-serif text-[1.05rem] italic text-paper-muted"
              >
                {target ? primaryName(book, target) : " "}
              </span>
            </>
          ) : shownRecents.length > 0 ? (
            <div className="flex w-full justify-center gap-2">
              {shownRecents.map((hymn) => (
                <button
                  key={hymn.number}
                  type="button"
                  onClick={() => onGo(hymn.number)}
                  aria-label={`Hymn ${hymn.number}, ${primaryName(book, hymn)}`}
                  className="press flex min-h-12 min-w-0 max-w-[12rem] flex-1 items-baseline gap-1.5 rounded-2xl px-3 py-2.5 text-left ring-1 ring-paper-rule"
                >
                  <span className="shrink-0 font-serif text-[1rem] font-semibold tabular-nums text-paper-accent">
                    {hymn.number}
                  </span>
                  <span className="truncate font-serif text-[0.9rem] italic text-paper-muted">
                    {primaryName(book, hymn)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <span aria-hidden className="font-serif text-[3.1rem] leading-none">
              <i className="digit-wait digit-wait-idle" />
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(digitKey)}

          {/* Delete and Go do something to the number rather than add to it,
              so they don't look like digits: Delete is bare, Go is gold. */}
          <button
            type="button"
            onClick={() => {
              tick();
              backspace();
            }}
            disabled={!digits}
            aria-label="Delete"
            className={`${KEY} text-paper-muted disabled:opacity-25`}
          >
            <Delete className="h-6 w-6" strokeWidth={1.75} />
          </button>

          {digitKey("0")}

          <button
            type="button"
            onClick={() => {
              tick();
              go();
            }}
            disabled={!target}
            aria-label={target ? `Go to hymn ${target.number}` : "Type a hymn number first"}
            className={`${KEY} transition-[background-color,color,box-shadow] ${
              target
                ? "bg-paper-accent text-paper shadow-[0_10px_22px_-12px_var(--accent)]"
                : "bg-paper-key/45 text-paper-faint/45"
            }`}
          >
            <ArrowRight className="h-6 w-6" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    </Overlay>
  );
}
