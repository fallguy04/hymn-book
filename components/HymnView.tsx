"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  type MotionValue,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { Music } from "lucide-react";
import { type Hymn, type Hymnal, isNumbered, lineIndent, lineText } from "@/lib/hymnals";
import { PILL_NUMBER_REM } from "@/components/TopBar";

interface HymnViewProps {
  hymnal: Hymnal;
  hymn: Hymn;
  direction: number;
  /** A line under the title: for a song added on this phone, who can see it. */
  note?: string;
  onNext: () => void;
  onPrev: () => void;
  onOpenTunes: () => void;
  /**
   * Written here, read by the top bar: 0 with the heading on the page, 1 once
   * it has risen into the bar. Follows the finger, frame by frame.
   */
  collapse: MotionValue<number>;
}

const INDENT_CLASS = ["", "stanza-indent-1", "stanza-indent-2", "stanza-indent-3"];

/** Distance × velocity; past this, a flick counts as a page turn. */
const SWIPE_THRESHOLD = 8000;

/**
 * How far a drag alone turns the page, with no flick at all. A slow deliberate
 * swipe ends with almost no velocity, so a velocity test on its own quietly
 * requires everyone to swipe briskly.
 */
const SWIPE_DISTANCE = 80;

/** Each tab in the source sets a line in by this much (the stanza-indent utilities). */
const INDENT_EM = 1.25;

/** How far the header's notes lift on their way out, beyond the scroll itself. */
const LIFT = 18;

/** Room left between the bar and the first verse once the header is put away. */
const WORDS_GAP = 16;

/**
 * One left edge for a whole book at one type size.
 *
 * Each hymn used to be centred on its own typical line, so the verses started
 * somewhere different on every page: 224 sat left, 225 further in, 226 further
 * still, and swiping through the book the text jumped from side to side. Now
 * the edge is worked out once for the book: where its typical line would be
 * centred, pulled in only as far as nine in ten of its hymns need to keep
 * their longest line from wrapping. Those all start on the same line; the
 * rest move left only as far as their own longest line asks. Hymns with a line
 * too long for the screen at all wrap wherever they start, so they don't get
 * a say.
 */
const bookLines = new Map<string, { typical: number; longest: number[] }>();
let ruler: CanvasRenderingContext2D | null | undefined;

function bookEdge(hymnal: Hymnal, type: CSSStyleDeclaration, room: number): number {
  const em = parseFloat(type.fontSize);
  const font = `${type.fontStyle} ${type.fontWeight} ${type.fontSize} ${type.fontFamily}`;
  const key = `${hymnal.id}:${hymnal.hymns.length}:${font}`;
  let book = bookLines.get(key);
  if (!book) {
    ruler ??= document.createElement("canvas").getContext("2d");
    if (!ruler) return 0;
    ruler.font = font;
    const typicals: number[] = [];
    const longest: number[] = [];
    for (const hymn of hymnal.hymns) {
      const widths = hymn.stanzas
        .flat()
        .map((line) => lineIndent(line) * INDENT_EM * em + ruler!.measureText(lineText(line)).width);
      if (widths.length === 0) continue;
      typicals.push(widths.reduce((a, b) => a + b, 0) / widths.length);
      longest.push(Math.max(...widths));
    }
    typicals.sort((a, b) => a - b);
    longest.sort((a, b) => a - b);
    book = { typical: typicals[Math.floor(typicals.length / 2)] ?? 0, longest };
    // Until the serif has loaded, a canvas measures the fallback face; those
    // numbers are used but not kept.
    const face = `${type.fontStyle} ${type.fontWeight} ${type.fontSize} ${type.fontFamily.split(",")[0]}`;
    if (document.fonts?.check(face) ?? true) bookLines.set(key, book);
  }
  const fitting = book.longest.filter((w) => w <= room);
  const reach = fitting[Math.floor(0.9 * (fitting.length - 1))] ?? room;
  return Math.max(0, Math.min((room - book.typical) / 2, room - reach));
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Hymns open with a word or two set in capitals. Split that run off so it can
 * be set in small caps instead of left shouting in full capitals.
 */
function splitOpening(line: string): [string, string] {
  // The lookahead used to demand whitespace, so any opening run followed by
  // punctuation — "LORD, at thy sacred feet" — kept shouting in full capitals.
  // That was 138 of 577 hymns: a quarter of the book, in the one place this
  // function exists to fix.
  const match = line.match(/^[^a-z]*[A-Z][A-Z’'-]*(?=[\s,.;:!?]|$)/);
  if (!match) return ["", line];
  const opening = match[0];
  // Guard against a line that is entirely capitals (a shout in the original).
  if (opening.length > line.length * 0.6) return ["", line];
  return [opening, line.slice(opening.length)];
}

/** "OUR" as the book sets it: a full capital, then the rest as small capitals. */
function Opening({ word }: { word: string }) {
  const [, lead = "", first = word, rest = ""] = word.match(/^([^A-Za-z]*)([A-Za-z])([^]*)$/) ?? [];
  return (
    <>
      {lead}
      {first}
      {rest && <span className="opening-caps">{rest}</span>}
    </>
  );
}

export default function HymnView({
  hymnal,
  hymn,
  direction,
  note,
  onNext,
  onPrev,
  onOpenTunes,
  collapse,
}: HymnViewProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** The middle of the top bar, where the pill sits: the number's last stop. */
  const dock = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const here = `${hymnal.id}:${hymn.number}`;
  const numbered = isNumbered(hymnal);

  /**
   * A verse you've tapped, underlined in dots — a finger on the page, the way
   * you'd keep your place in a printed book. Belongs to one hymn: turning the
   * page clears it.
   */
  const [mark, setMark] = useState<{ at: string; stanza: number } | null>(null);
  const marked = mark?.at === here ? mark.stanza : null;
  const pressed = useRef<{ x: number; y: number } | null>(null);

  const tapVerse = (stanza: number, e: React.MouseEvent) => {
    const from = pressed.current;
    pressed.current = null;
    // A swipe to turn the page, or a long press to select words, is not a tap.
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) return;
    if (window.getSelection()?.toString()) return;
    navigator.vibrate?.(6);
    setMark(marked === stanza ? null : { at: here, stanza });
  };

  /**
   * Set the verses on the book's left edge (see bookEdge), unless this hymn's
   * longest line needs it further left to stay on one line. Lines stay flush
   * with each other on the left, so the indents that carry the meter still
   * read.
   */
  useLayoutEffect(() => {
    const el = block.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;

    const balance = () => {
      el.style.marginLeft = "";
      el.style.marginRight = "";
      const pad = getComputedStyle(frame);
      const room = frame.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      // Each line at its natural, unwrapped width, measured in one pass.
      const lines = [...el.querySelectorAll<HTMLElement>(".stanza-line")];
      for (const line of lines) {
        line.style.whiteSpace = "nowrap";
        line.style.width = "max-content";
      }
      const origin = el.getBoundingClientRect().left;
      const reach = lines.map((line) => line.getBoundingClientRect().right - origin);
      for (const line of lines) {
        line.style.whiteSpace = "";
        line.style.width = "";
      }
      if (reach.length === 0) return;
      const shared = bookEdge(hymnal, getComputedStyle(lines[0]), room);
      const inset = Math.max(0, Math.min(shared, room - Math.max(...reach)));
      el.style.marginLeft = `${inset}px`;
      el.style.marginRight = "0";
    };

    balance();
    // Again once the serif face has loaded, and whenever the column or the
    // text size changes.
    document.fonts?.ready.then(balance).catch(() => {});
    const observer = new ResizeObserver(() => balance());
    observer.observe(frame);
    return () => observer.disconnect();
  }, [here, hymnal]);

  /*
   * The header puts itself away as you read down. The number rises with the
   * page, shrinking as it goes, until it sits in the middle of the top bar as
   * the pill; the title and the meter fade as they lift. Every step is the
   * scroll position itself, so it moves exactly as far as the finger does and
   * runs backwards when you scroll back up. Nothing pops in on a timer.
   */
  const { scrollY } = useScroll({ container: scroller });
  /** Scroll at which the number has risen into the bar. */
  const travel = useMotionValue(0);
  /** The number's size in the bar, as a fraction of its size on the page. */
  const shrink = useMotionValue(1);
  /** Scroll at which the first verse sits just under the bar: the header fully away. */
  const putAway = useRef(0);
  /**
   * The page's sideways movement: under a swipe, and as a new page slides in.
   * The number follows it while it is on the page. Driven here rather than by
   * the article's initial/animate, which do not move a value passed in style.
   */
  const pageX = useMotionValue(0);
  useLayoutEffect(() => {
    // direction is 0 on first render — there is no page turn to imply, so the
    // page only fades. Sliding on load left the text sitting 20px off the
    // centre line the bars are aligned to.
    if (reduceMotion || direction === 0) {
      pageX.jump(0);
      return;
    }
    pageX.jump(direction > 0 ? 20 : -20);
    const slide = animate(pageX, 0, { duration: 0.2, ease: "easeOut" });
    return () => slide.stop();
    // A new page is the only thing that slides; direction and the motion
    // setting are read as they stand when it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);
  /** Measured once the page is on screen; until then the number is drawn on the page as usual. */
  const [measured, setMeasured] = useState(false);
  /** The number flies up into the bar. With reduced motion it fades as the pill fades in. */
  const flying = numbered && !reduceMotion && measured;

  const sync = () => {
    const d = travel.get();
    collapse.set(d > 0 ? clamp01(scrollY.get() / d) : 0);
  };
  useMotionValueEvent(scrollY, "change", sync);

  const numberY = useTransform(() => Math.max(0, travel.get() - scrollY.get()));
  const numberScale = useTransform(() => 1 - (1 - shrink.get()) * collapse.get());
  const numberX = useTransform(() => pageX.get() * (1 - collapse.get()));
  const fading = useTransform(collapse, (p) => 1 - p);
  /** A heading that doesn't fly is gone before the pill's copy of it appears, so the two never double up. */
  const handingOver = useTransform(collapse, [0, 0.6], [1, 0]);
  const metaY = useTransform(collapse, (p) => (reduceMotion ? 0 : -LIFT * p));

  useLayoutEffect(() => {
    const root = scroller.current;
    const mark = heading.current;
    const anchor = dock.current;
    const words = block.current;
    const article = mark?.closest("article");
    if (!root || !mark || !anchor || !words || !article) return;

    const measure = () => {
      const view = root.getBoundingClientRect().top;
      // Where the top of the page is on screen, so positions come out the
      // same however far it has been scrolled.
      const origin = view - root.scrollTop;
      const at = mark.getBoundingClientRect();
      const bar = anchor.getBoundingClientRect();
      travel.set(Math.max(0, at.top + at.height / 2 - origin - (bar.top + bar.height / 2 - view)));
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      shrink.set(Math.min(1, (PILL_NUMBER_REM * rem) / parseFloat(getComputedStyle(mark).fontSize)));
      putAway.current = Math.max(
        travel.get(),
        words.getBoundingClientRect().top - origin - (bar.bottom - view) - WORDS_GAP,
      );
      // A short hymn can still be scrolled far enough to put its header away,
      // so it never has to rest halfway.
      root.style.setProperty("--put-away", `${putAway.current}px`);
      sync();
      setMeasured(true);
    };

    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    const observer = new ResizeObserver(() => measure());
    observer.observe(root);
    observer.observe(article);
    return () => observer.disconnect();
    // sync reads only motion values, which never change identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);

  /**
   * Never leave the header halfway. Let go between the top and the point where
   * the first verse meets the bar, and the page finishes the way it was going:
   * down to put the header away, up to bring it back. Near either end it goes
   * to the nearer one, so a swipe that wanders a few pixels doesn't fold it.
   */
  useEffect(() => {
    const root = scroller.current;
    if (!root || reduceMotion) return;
    const ends = "onscrollend" in window;
    let last = root.scrollTop;
    let going = 0;
    let touching = false;
    let timer = 0;
    // Glided here rather than with the browser's smooth scroll, which on some
    // phones takes over a second to cover a hundred pixels. Any touch, wheel
    // or key takes the page back at once.
    let glide: { stop: () => void } | null = null;
    const halt = () => {
      glide?.stop();
      glide = null;
    };

    const settle = () => {
      if (touching || glide) return;
      const s = root.scrollTop;
      const end = Math.min(putAway.current, root.scrollHeight - root.clientHeight);
      if (s <= 0.5 || s >= end - 0.5) return;
      const nearEdge = 16;
      const top = s < nearEdge ? 0 : s > end - nearEdge ? end : going < 0 ? 0 : end;
      glide = animate(s, top, {
        duration: 0.34,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (v) => {
          root.scrollTop = v;
        },
        onComplete: () => {
          glide = null;
        },
      });
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 140);
    };
    const onScroll = () => {
      const s = root.scrollTop;
      if (s !== last) going = Math.sign(s - last);
      last = s;
      if (!ends) later();
    };
    const down = () => {
      touching = true;
      halt();
    };
    const up = () => {
      touching = false;
      if (!ends) later();
    };

    root.addEventListener("scroll", onScroll, { passive: true });
    if (ends) root.addEventListener("scrollend", settle);
    root.addEventListener("touchstart", down, { passive: true });
    root.addEventListener("touchend", up, { passive: true });
    root.addEventListener("touchcancel", up, { passive: true });
    root.addEventListener("wheel", halt, { passive: true });
    root.addEventListener("keydown", halt);
    return () => {
      halt();
      window.clearTimeout(timer);
      root.removeEventListener("wheel", halt);
      root.removeEventListener("keydown", halt);
      root.removeEventListener("scroll", onScroll);
      root.removeEventListener("scrollend", settle);
      root.removeEventListener("touchstart", down);
      root.removeEventListener("touchend", up);
      root.removeEventListener("touchcancel", up);
    };
    // Per page, so a glide still running when the page turns stops there.
  }, [reduceMotion, here]);

  /**
   * Verse numbers count verses, not stanzas. A refrain printed between them is
   * not verse 2 — numbering it as one pushes every real verse after it up by
   * one, which is exactly the thing a song leader calling "verse three" needs
   * the page to get right.
   */
  const verseNumbers = useMemo(() => {
    const refrains = new Set(hymn.refrains ?? []);
    let n = 0;
    return hymn.stanzas.map((_, s) => (refrains.has(s) ? null : ++n));
  }, [hymn.stanzas, hymn.refrains]);

  const verseCount = verseNumbers.filter((n) => n !== null).length;

  // Landing halfway down the next hymn is the single most jarring thing the
  // old build did. One scroll container, reset on every change of hymn.
  // Keyed on the book as well as the number: crossing books to the same number
  // is a different song, but the number alone hadn't changed — so the reset
  // never ran and song 3 of the other book opened halfway down.
  // Before paint, so the new page never shows for a frame at the old one's
  // scroll, with its header already put away.
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [hymnal.id, hymn.number]);

  // Keep the screen awake while a hymn is on it — you cannot tap the phone
  // mid-verse. Feature-detected; Safari support is partial.
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) lock.release().catch(() => {});
      } catch {
        // Denied or unsupported — nothing to do.
      }
    };

    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <>
      {/* Focusable so arrow keys and PageDown reach it. It is the only scroll
          container and `body` is overflow:hidden, so without this a keyboard user
          could not read past the first screen of a long hymn — and on a hymn with
          no metre there was nothing inside to tab to either. */}
      <div
        ref={scroller}
        id="hymn-text"
        tabIndex={0}
        role="region"
        aria-label="Hymn text"
        className="h-full w-full overflow-y-auto overscroll-contain no-scrollbar"
      >
        {/*
          The new hymn simply replaces the old one and fades in. An exit
          animation would mean waiting for the outgoing article to finish — and
          because that article is also the drag target, a swipe could leave the
          transition half-done and the screen blank.
        */}
        <motion.article
            key={`${hymnal.id}:${hymn.number}`}
            // It slides in by pageX (above), from the side the page turned to.
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            /* Reduced motion means less movement on screen, not fewer ways to
               turn the page. A drag that tracks the finger is not a vestibular
               trigger, and removing it left this audience with only the small
               arrows in the bar. The transitions below still go to zero. */
            drag="x"
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.15}
            onDragEnd={(_, { offset, velocity }) => {
              /*
                Magnitude × signed velocity — the abs() is what was missing, and
                it made forward swipes barely work while back swipes always did.
                An honest swipe has offset and velocity pointing the same way, so
                multiplying the *signed* offset by velocity gave a positive number
                in both directions. The back branch tested for positive and so
                always fired; the forward branch tested for negative and could
                only fire if you dragged left and flicked back right at the end.
              */
              const power = Math.abs(offset.x) * velocity.x;
              // A firm flick the other way is a change of mind: dragging past the
              // distance and then throwing it back used to turn the page anyway.
              const cancelled = offset.x * velocity.x < -SWIPE_THRESHOLD;
              if (!cancelled) {
                if (offset.x < -SWIPE_DISTANCE || power < -SWIPE_THRESHOLD) onNext();
                else if (offset.x > SWIPE_DISTANCE || power > SWIPE_THRESHOLD) onPrev();
              }
            }}
            /* At least a screen tall, so a short hymn can still be swiped
               anywhere, not only across its eight lines of text — plus the
               distance that puts its header away. hymn-swipe gives back the
               pinch-zoom and text selection the drag gesture takes away (see
               globals.css). */
            className="hymn-swipe mx-auto w-full max-w-[var(--measure)] px-7"
            // The bars float over the text, so it starts just below the top one
            // and can scroll clear of the capsule at the foot.
            style={{
              x: pageX,
              minHeight: "calc(100% + var(--put-away, 0px))",
              paddingTop: "calc(var(--chrome-top) + 0.25rem)",
              paddingBottom: "calc(var(--chrome-bottom) + 2.5rem)",
            }}
          >
            {/* Where the hymn sits in the book is named in the top bar now, so
                the page opens on the number and the words come up a screen's
                worth sooner. */}
            <header className="mb-12 text-center">
              {/* The page's one large moment: the number people call out, in gold.
                  Once measured, this is only its place on the page: the number you
                  see is drawn above the bar so it can rise into it (below). A song
                  in More Songs has no number anyone uses, so its name takes the
                  place, and fades under the bar as the pill fades in. */}
              {numbered ? (
                <motion.h1
                  ref={heading}
                  className="font-serif font-medium leading-none tabular-nums text-paper-accent"
                  style={{ fontSize: "calc(var(--type-base) * 3.4)", opacity: flying ? 0 : handingOver }}
                >
                  <span className="sr-only">Hymn </span>
                  {hymn.number}
                </motion.h1>
              ) : (
                <motion.h1
                  ref={heading}
                  className="text-balance font-serif text-[calc(var(--type-base)*1.6)] leading-tight text-paper-ink"
                  style={{ opacity: handingOver }}
                >
                  {hymn.title}
                </motion.h1>
              )}

              {/* The notes under the number fade and lift a little faster than the
                  page as it scrolls, so they are gone by the time the number has
                  reached the bar instead of lingering under the glass. */}
              <motion.div style={{ opacity: fading, y: metaY }}>
                {numbered && hymn.title && (
                  <p
                    className="mx-auto mt-2.5 max-w-[22em] text-balance font-serif italic leading-snug text-paper-muted"
                    style={{ fontSize: "calc(var(--type-base) * 1.02)" }}
                  >
                    {hymn.title}
                  </p>
                )}

                {(hymn.meter || hymn.author) && (
                  <p
                    className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-sans text-paper-muted"
                    style={{ fontSize: "calc(0.78rem * var(--type-scale))" }}
                  >
                    {/* The meter is what a song leader picks a tune by. It opens the
                        tunes noted for it, and looks like it does something. */}
                    {hymn.meter && (
                      <button
                        type="button"
                        onClick={onOpenTunes}
                        aria-label={`Tunes for ${hymn.meter}`}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-paper-rule px-3 transition-colors hover:border-paper-faint hover:text-paper-accent"
                      >
                        <Music className="h-3.5 w-3.5" />
                        {hymn.meter}
                      </button>
                    )}
                    {hymn.author && <span>{hymn.author}</span>}
                  </p>
                )}
                {note && (
                  <p
                    className="mt-3 font-sans text-paper-faint"
                    style={{ fontSize: "calc(0.75rem * var(--type-scale))" }}
                  >
                    {note}
                  </p>
                )}
              </motion.div>
            </header>

            {/*
              Lines stay left-aligned, but the block as a whole is centred on the
              page — the way a printed hymnal sets it. Centring the lines
              themselves would destroy the indentation that carries the metre,
              and leaving the block flush left reads as off-centre under a
              centred title.
            */}
            <div ref={block} className="mx-auto w-fit max-w-full space-y-7">
              {hymn.stanzas.map((stanza, s) => {
                const verse = verseNumbers[s];
                const isRefrain = verse === null;
                return (
                  <section
                    key={s}
                    onPointerDown={(e) => {
                      pressed.current = { x: e.clientX, y: e.clientY };
                    }}
                    onClick={(e) => tapVerse(s, e)}
                    className={`relative ${isRefrain ? "italic" : ""} ${marked === s ? "verse-marked" : ""}`}
                  >
                    {isRefrain ? (
                      <span className="text-label mb-1.5 block">Refrain</span>
                    ) : (
                      verseCount > 1 && (
                        <span
                          aria-hidden
                          className="absolute -left-5 top-[0.42em] font-sans tabular-nums text-paper-faint"
                          style={{ fontSize: "calc(0.68rem * var(--type-scale))" }}
                        >
                          {verse}
                        </span>
                      )
                    )}
                    {!isRefrain && <span className="sr-only">Stanza {verse}. </span>}

                    {stanza.map((line, l) => {
                      const text = lineText(line);
                      const [opening, rest] = s === 0 && l === 0 ? splitOpening(text) : ["", text];
                      return (
                        <p
                          key={l}
                          className={`stanza-line ${INDENT_CLASS[lineIndent(line)]}`}
                          // The underline runs down the verse a line at a time.
                          style={marked === s ? { transitionDelay: `${l * 45}ms` } : undefined}
                        >
                          {opening && <Opening word={opening} />}
                          {rest}
                        </p>
                      );
                    })}
                  </section>
                );
              })}
            </div>
        </motion.article>
      </div>

      {/* The number itself, drawn above the bar's glass so it stays sharp all
          the way up. It is laid out at the pill's place in the middle of the top
          bar, then moved down to its place on the page and scaled up to its page
          size; scrolling undoes both, a pixel for a pixel, until it is the pill.
          It follows a swipe while it is on the page. */}
      <div
        ref={dock}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 z-[21] flex h-14 items-center justify-center"
        style={{ top: "env(safe-area-inset-top)" }}
      >
        {flying && (
          <motion.span
            key={here}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="block font-serif font-medium leading-none tabular-nums text-paper-accent"
            style={{ fontSize: "calc(var(--type-base) * 3.4)", x: numberX, y: numberY, scale: numberScale }}
          >
            {hymn.number}
          </motion.span>
        )}
      </div>
    </>
  );
}
