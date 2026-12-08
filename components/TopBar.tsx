"use client";

import { useState } from "react";
import { type MotionValue, motion, useMotionValueEvent, useReducedMotion, useTransform } from "framer-motion";
import { ChevronRight, Menu, Share, Star } from "lucide-react";
import { type Hymn, type Hymnal, isNumbered } from "@/lib/hymnals";
import { bookName, primaryName } from "@/lib/books";

/** The number's size in the pill. The page scales its big number down to exactly this. */
export const PILL_NUMBER_REM = 1.15;

interface TopBarProps {
  hymnal: Hymnal;
  hymn: Hymn;
  /** Where the hymn sits in the book: ["THE GOSPEL", "REPENTANCE"]. Empty in a book with no sections. */
  path: string[];
  /** 0 with the hymn's heading on the page, 1 once it has risen into the bar. */
  collapse: MotionValue<number>;
  isFavorite: boolean;
  onOpenMenu: () => void;
  onOpenSection: (path: string[]) => void;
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
 * Between them, at the top of a hymn, is where it sits in the book, set small
 * like a running head; a tap opens Contents there. Read down and the hymn's
 * number rises from the page into that spot and becomes the pill, so you
 * still know where you are; a tap on the pill returns to the top. The page
 * draws the number on its way up (see HymnView). This bar only has to be
 * there to catch it, so the pill's frosted glass gathers around the number
 * in the last stretch of the climb.
 *
 * The side columns are a fixed width so the middle is always on the page's
 * centre line, whatever is in it.
 */
export default function TopBar({
  hymnal,
  hymn,
  path,
  collapse,
  isFavorite,
  onOpenMenu,
  onOpenSection,
  onToggleFavorite,
  onOpenShare,
  onTop,
}: TopBarProps) {
  const numbered = isNumbered(hymnal);
  const name = numbered ? String(hymn.number) : primaryName(hymnal, hymn);
  const reduceMotion = useReducedMotion();
  /** The page flies its number up into the pill; with reduced motion, or for a title, the pill shows its own. */
  const caught = numbered && !reduceMotion;

  // Only for what can be tapped. Everything you see moving reads the motion
  // value directly, frame by frame.
  const [docked, setDocked] = useState(() => collapse.get() > 0.5);
  useMotionValueEvent(collapse, "change", (p) => setDocked(p > 0.5));

  const placeOpacity = useTransform(collapse, [0, 0.4], [1, 0]);
  const placeY = useTransform(collapse, [0, 0.4], [0, -6]);
  const pillOpacity = useTransform(collapse, [0.65, 1], [0, 1]);
  const pillScale = useTransform(collapse, [0.65, 1], [0.86, 1]);

  // A section with a heading above it ("THE GOSPEL" over "REPENTANCE") sets
  // the heading as a smaller line on top, so neither has to be cut short.
  const parent = path.length > 1 ? path.slice(0, -1).join(" · ") : null;
  const place = path.at(-1) ?? bookName(hymnal);

  return (
    // The safe-area inset is added *outside* the 56px row, so a notch never
    // squeezes the controls.
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-20"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto grid h-14 w-full max-w-[var(--measure)] grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center gap-2 px-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className={`${ISLAND} press col-start-1 row-start-1 flex h-11 w-11 items-center justify-center justify-self-start rounded-full text-paper-muted hover:text-paper-ink lg:hidden`}
        >
          <Menu className="h-[1.15rem] w-[1.15rem]" />
        </button>

        {/* Where the hymn is in the book. It lifts away as the number arrives. */}
        <motion.button
          type="button"
          onClick={() => onOpenSection(path)}
          inert={docked || undefined}
          aria-label={`Open Contents at ${path.length > 0 ? path.join(", ") : bookName(hymnal)}`}
          style={{ opacity: placeOpacity, y: placeY }}
          className="pointer-events-auto col-start-2 row-start-1 flex min-h-11 max-w-full flex-col items-center justify-center justify-self-center rounded-2xl px-1.5 py-1 text-center font-serif font-semibold uppercase leading-[1.25] text-paper-muted transition-colors hover:bg-paper-sunken hover:text-paper-accent"
        >
          {parent && (
            <span className="block max-w-full truncate text-[0.58rem] tracking-[0.14em] text-paper-faint">
              {parent}
            </span>
          )}
          {/* The arrow rides on the last word, so a name that wraps keeps it
              beside the text rather than out at the edge. */}
          <span className="block text-balance text-[0.68rem] tracking-[0.07em]">
            {place}
            <ChevronRight className="ml-0.5 inline h-3 w-3 -translate-y-px" />
          </span>
        </motion.button>

        <motion.button
          type="button"
          onClick={onTop}
          inert={!docked || undefined}
          aria-label={`${numbered ? `Hymn ${hymn.number}` : name}. Back to the top`}
          style={{ opacity: pillOpacity, scale: pillScale }}
          className={`${ISLAND} col-start-2 row-start-1 flex h-9 min-w-0 max-w-full items-center justify-center justify-self-center rounded-full px-4`}
        >
          {/* With the number flown in from the page, this copy only sizes the
              glass around it. */}
          <span
            className={`truncate font-serif leading-none ${
              numbered ? "font-medium tabular-nums text-paper-accent" : "text-[0.98rem] text-paper-ink"
            } ${caught ? "invisible" : ""}`}
            style={numbered ? { fontSize: `${PILL_NUMBER_REM}rem` } : undefined}
          >
            {name}
          </span>
        </motion.button>

        <div className={`${ISLAND} col-start-3 row-start-1 flex items-center justify-self-end rounded-full`}>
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
