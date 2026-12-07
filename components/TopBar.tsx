"use client";

import { Menu, Share, Star } from "lucide-react";
import { type Hymn, type Hymnal, isNumbered } from "@/lib/hymnals";
import { primaryName } from "@/lib/books";

interface TopBarProps {
  hymnal: Hymnal;
  hymn: Hymn;
  /** The hymn's own heading has scrolled up out of sight. */
  condensed: boolean;
  isFavorite: boolean;
  onOpenMenu: () => void;
  onToggleFavorite: () => void;
  onOpenShare: () => void;
  /** Back to the top of the hymn. */
  onTop: () => void;
}

/** One frosted surface for everything that floats over the words. */
const ISLAND =
  "pointer-events-auto bg-paper/75 ring-1 ring-paper-rule/70 backdrop-blur-xl backdrop-saturate-150 shadow-[0_8px_24px_-14px_rgba(36,31,26,0.45)]";

/**
 * Not a bar. The page runs to the top of the screen, and the few controls
 * float in its corners: the menu on the left, the star and share on the
 * right, each on its own small frosted island like the capsule at the foot.
 *
 * The middle stays empty while the hymn's big number is on screen; saying
 * "Hymn 244" up here as well said it twice. Read down past the number and it
 * comes back small, in the middle, so you still know where you are. A tap on
 * it returns to the top.
 *
 * The book's name used to sit here too, as the way to change book. That is
 * now the switch at the top of the menu, which shows where each book will
 * open; the page itself names the book above a song's title.
 */
export default function TopBar({
  hymnal,
  hymn,
  condensed,
  isFavorite,
  onOpenMenu,
  onToggleFavorite,
  onOpenShare,
  onTop,
}: TopBarProps) {
  const numbered = isNumbered(hymnal);
  const name = numbered ? String(hymn.number) : primaryName(hymnal, hymn);

  return (
    // The safe-area inset is added *outside* the 56px row, so a notch never
    // squeezes the controls.
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-20"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      {/* A three-column grid, so the middle stays on the page's centre line
          however many buttons sit either side. */}
      <div className="mx-auto grid h-14 w-full max-w-[var(--measure)] grid-cols-[1fr_auto_1fr] items-center gap-2 px-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className={`${ISLAND} press col-start-1 flex h-11 w-11 items-center justify-center justify-self-start rounded-full text-paper-muted hover:text-paper-ink lg:hidden`}
        >
          <Menu className="h-[1.15rem] w-[1.15rem]" />
        </button>

        <button
          type="button"
          onClick={onTop}
          inert={!condensed || undefined}
          aria-label={`${numbered ? `Hymn ${hymn.number}` : name}. Back to the top`}
          className={`${ISLAND} col-start-2 flex h-9 min-w-0 max-w-[11rem] items-center justify-center rounded-full px-4 transition-[opacity,transform] duration-300 ease-[var(--settle)] ${
            condensed ? "" : "-translate-y-1.5 scale-95 opacity-0"
          }`}
        >
          <span
            className={`truncate font-serif leading-none ${
              numbered
                ? "text-[1.1rem] font-semibold tabular-nums text-paper-accent"
                : "text-[0.98rem] text-paper-ink"
            }`}
          >
            {name}
          </span>
        </button>

        <div className={`${ISLAND} col-start-3 flex items-center justify-self-end rounded-full`}>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label="Favorite"
            aria-pressed={isFavorite}
            className="press flex h-11 w-11 items-center justify-center rounded-full"
          >
            <Star
              className={`h-[1.15rem] w-[1.15rem] transition-colors ${
                isFavorite ? "fill-paper-accent text-paper-accent" : "text-paper-muted"
              }`}
            />
          </button>
          <button
            type="button"
            onClick={onOpenShare}
            aria-label={`Share this ${numbered ? "hymn" : "song"}`}
            className="press flex h-11 w-11 items-center justify-center rounded-full text-paper-muted hover:text-paper-ink"
          >
            <Share className="h-[1.15rem] w-[1.15rem]" />
          </button>
        </div>
      </div>
    </header>
  );
}
