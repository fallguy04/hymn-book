"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, Lightbulb, Music, Settings, Smartphone, Star, Users } from "lucide-react";
import { type Hymnal, expandableHymnal, getHymn, isNumbered } from "@/lib/hymnals";
import { useBooks } from "@/lib/useBooks";
import { bookName, countLabel, primaryName } from "@/lib/books";
import { countAll, forBook, useHymnalStore, type TextSize, type Theme } from "@/store/useHymnalStore";
import TableOfContents from "./TableOfContents";
import AuthorIndex from "./AuthorIndex";
import TuneList from "./TuneList";
import SyncPanel from "./SyncPanel";
import SuggestSong from "./SuggestSong";
import { InstallRow } from "./InstallPrompt";
import HymnRow from "./ui/HymnRow";
import Segmented from "./ui/Segmented";

export type Panel = "contents" | "authors" | "favorites" | "settings" | "sync" | "suggest" | "tunes";

/** Where Back goes from each panel. Settings' own pages return to Settings. */
const PARENT: Record<Panel, Panel | null> = {
  contents: null,
  authors: null,
  favorites: null,
  settings: null,
  sync: "settings",
  suggest: "settings",
  tunes: "settings",
};

const TITLE: Record<Panel, string> = {
  contents: "Contents",
  authors: "Authors",
  favorites: "Favorites",
  settings: "Settings",
  sync: "Move to another device",
  suggest: "Add a song",
  tunes: "Your tunes",
};

interface BrowsePanelsProps {
  hymnal: Hymnal;
  /** The hymn on screen, so Contents and Authors can open at it. */
  current: number;
  /** Open on Contents at these sections (from the label above a title). */
  openPath?: string[];
  onSelect: (number: number, hymnalId: string) => void;
  /** A book from the switch at the top; the one you are in, too. */
  onChooseBook: (hymnalId: string) => void;
}

/**
 * The menu: one component in two frames, the phone's drawer and the desktop
 * sidebar.
 *
 * The first screen has no title bar and no close button. "Menu" said what the
 * drawer was while you were looking at it, and the ✕ did what a tap beside it
 * or a swipe already does. The books take the top instead, as a switch: each
 * shows where you are in it, so changing book is one tap from here and you
 * can see where it will land. What you go to is in the middle. What you
 * adjust — text size, then Settings — is at the bottom, under the thumb.
 */
export default function BrowsePanels({ hymnal, current, openPath, onSelect, onChooseBook }: BrowsePanelsProps) {
  const [panel, setPanel] = useState<Panel | null>(openPath ? "contents" : null);
  const textSize = useHymnalStore((s) => s.textSize);
  const setTextSize = useHymnalStore((s) => s.setTextSize);
  const starred = useHymnalStore((s) => countAll(s.favorites));

  const subtitle = panel === "contents" || panel === "authors" ? bookName(hymnal) : null;

  if (!panel) {
    return (
      <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-3 pt-4">
        <BookSwitch current={hymnal} onChoose={onChooseBook} />

        <ul className="mt-4">
          <MenuRow icon={BookOpen} label="Contents" onClick={() => setPanel("contents")} />
          <MenuRow icon={Users} label="Authors" onClick={() => setPanel("authors")} />
          <MenuRow
            icon={Star}
            label="Favorites"
            detail={starred > 0 ? String(starred) : undefined}
            onClick={() => setPanel("favorites")}
          />
        </ul>

        <div className="mt-auto space-y-2 pt-8">
          {/* Four A's, small to large, say what this is without a heading. */}
          <Segmented<TextSize>
            label="Text size"
            value={textSize}
            onChange={setTextSize}
            options={[
              { id: "s", label: "A", ariaLabel: "Small", style: { fontSize: "0.8rem" } },
              { id: "m", label: "A", ariaLabel: "Medium", style: { fontSize: "0.98rem" } },
              { id: "l", label: "A", ariaLabel: "Large", style: { fontSize: "1.18rem" } },
              { id: "xl", label: "A", ariaLabel: "Extra large", style: { fontSize: "1.4rem" } },
            ]}
          />
          <ul>
            <MenuRow icon={Settings} label="Settings" onClick={() => setPanel("settings")} />
          </ul>
        </div>
      </nav>
    );
  }

  return (
    <>
      <header className="flex shrink-0 items-center gap-1 px-2 pb-1 pt-2">
        <button
          type="button"
          onClick={() => setPanel(PARENT[panel])}
          aria-label={PARENT[panel] ? `Back to ${TITLE[PARENT[panel]!]}` : "Back to menu"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-paper-muted transition-colors hover:bg-paper-sunken hover:text-paper-ink"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate font-serif text-[1.3rem] text-paper-ink">
          {TITLE[panel]}
          {subtitle && (
            <span className="ml-2 font-sans text-[0.8rem] font-semibold text-paper-faint">{subtitle}</span>
          )}
        </h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {panel === "contents" && (
          <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
            <TableOfContents
              hymnal={hymnal}
              current={current}
              openPath={openPath}
              onSelect={(n) => onSelect(n, hymnal.id)}
            />
          </div>
        )}

        {panel === "authors" && (
          <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
            <AuthorIndex hymnal={hymnal} current={current} onSelect={(n) => onSelect(n, hymnal.id)} />
          </div>
        )}

        {panel === "favorites" && (
          <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
            <Favorites current={hymnal} onSelect={onSelect} />
          </div>
        )}

        {panel === "settings" && (
          <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain">
            <SettingsPanel onOpen={setPanel} />
          </div>
        )}

        {panel === "sync" && (
          <div className="flex-1 overflow-y-auto overscroll-contain">
            <SyncPanel />
          </div>
        )}

        {panel === "suggest" && (
          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-5">
            <SuggestSong
              query=""
              hymnalId={(expandableHymnal() ?? hymnal).id}
              compact
              startOpen
              onOpen={onSelect}
            />
          </div>
        )}

        {panel === "tunes" && <TuneList />}
      </div>
    </>
  );
}

/**
 * The books, side by side, the one you're in lit. Under each name is where you
 * are in it — the hymn's number, or the song's name — since each book keeps
 * its own place and that is where a tap takes you. It replaces a sheet that
 * explained each book in a sentence and said "You were at Hymn 245".
 */
function BookSwitch({ current, onChoose }: { current: Hymnal; onChoose: (hymnalId: string) => void }) {
  const books = useBooks();
  const positions = useHymnalStore((s) => s.positions);

  return (
    <div
      role="group"
      aria-label="Book"
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-[1.15rem] bg-paper-sunken p-1"
    >
      {books.map((book) => {
        const on = book.id === current.id;
        const at = positions[book.id];
        const place = at !== undefined ? getHymn(book, at) : undefined;
        return (
          <button
            key={book.id}
            type="button"
            onClick={() => onChoose(book.id)}
            aria-pressed={on}
            className={`press min-w-0 rounded-[0.9rem] px-3.5 pb-2.5 pt-2 text-left ${
              on ? "bg-paper shadow-[0_1px_2px_rgba(36,31,26,0.08),0_4px_14px_-6px_rgba(36,31,26,0.18)]" : ""
            }`}
          >
            <span
              className={`block truncate font-serif text-[1.22rem] leading-tight transition-colors ${
                on ? "text-paper-ink" : "text-paper-muted"
              }`}
            >
              {bookName(book)}
            </span>
            <span
              className={`mt-0.5 block truncate ${
                place && isNumbered(book)
                  ? "font-serif text-[1rem] font-semibold tabular-nums text-paper-accent"
                  : "font-serif text-[0.9rem] italic text-paper-faint"
              }`}
            >
              {place
                ? isNumbered(book)
                  ? place.number
                  : primaryName(book, place)
                : countLabel(book.hymns.length, book)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function MenuRow({
  icon: Icon,
  label,
  detail,
  onClick,
}: {
  icon: typeof BookOpen;
  label: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-13 w-full items-center gap-3.5 rounded-2xl px-3 text-left transition-colors hover:bg-paper-sunken active:bg-paper-sunken"
      >
        <Icon className="h-[1.15rem] w-[1.15rem] shrink-0 text-paper-faint" strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate font-serif text-[1.18rem] text-paper-ink">{label}</span>
        {detail && <span className="shrink-0 font-sans text-[0.82rem] tabular-nums text-paper-faint">{detail}</span>}
      </button>
    </li>
  );
}

/**
 * Every starred song, grouped by book, current book first.
 *
 * Each row has its own star. Removing one used to mean opening the hymn
 * (which closed the menu), finding the star at the top, and coming back. A
 * row you unstar stays on screen until the panel closes, so a slip of the
 * thumb is one tap to undo.
 */
function Favorites({
  current,
  onSelect,
}: {
  current: Hymnal;
  onSelect: (n: number, hymnalId: string) => void;
}) {
  const favorites = useHymnalStore((s) => s.favorites);
  const toggleFavorite = useHymnalStore((s) => s.toggleFavorite);
  const [shown] = useState(() => favorites);
  const books = useBooks();

  const groups = books
    .map((book) => ({ book, numbers: forBook(shown, book.id) }))
    .filter((g) => g.numbers.length > 0)
    .sort((a, b) => Number(b.book.id === current.id) - Number(a.book.id === current.id));

  // The star itself, the one at the top of every hymn, is the instruction.
  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <Star className="h-9 w-9 text-paper-rule" strokeWidth={1.5} />
        <p className="font-serif text-[1.05rem] italic text-paper-faint">Nothing starred yet</p>
      </div>
    );
  }

  return (
    <>
      {groups.map(({ book, numbers }) => (
        <section key={book.id} className="mb-4 last:mb-0">
          {/* Named whenever it isn't obviously your own book, so a list of the
              other book's songs never passes for this one's. */}
          {(groups.length > 1 || book.id !== current.id) && (
            <p className="text-label mb-1 px-3">{bookName(book)}</p>
          )}
          <ul>
            {numbers.map((n) => {
              const hymn = getHymn(book, n);
              if (!hymn) return null;
              const on = forBook(favorites, book.id).includes(n);
              return (
                <HymnRow
                  key={n}
                  book={book}
                  hymn={hymn}
                  onSelect={() => onSelect(n, book.id)}
                  trailing={
                    <button
                      type="button"
                      onClick={() => toggleFavorite(book.id, n)}
                      aria-pressed={on}
                      aria-label="Favorite"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-paper-sunken"
                    >
                      <Star
                        className={`h-5 w-5 ${on ? "fill-paper-accent text-paper-accent" : "text-paper-faint"}`}
                      />
                    </button>
                  }
                />
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/**
 * Each theme drawn as the page it gives you, rather than named in a row of
 * words. The colours are the themes' own, from globals.css, fixed here: a
 * preview of Night has to look like Night while you are reading in Light.
 */
const SWATCH = {
  light: { page: "#fdfbf7", ink: "#241f1a", rule: "#e0d9cb" },
  dark: { page: "#16130f", ink: "#ece4d6", rule: "#3a3329" },
};

function Page({ tone, clip }: { tone: keyof typeof SWATCH; clip?: string }) {
  const c = SWATCH[tone];
  return (
    <span
      className="absolute inset-0 flex flex-col justify-center gap-1.5 px-3.5"
      style={{ background: c.page, clipPath: clip }}
    >
      <span className="font-serif text-[1.3rem] leading-none" style={{ color: c.ink }}>
        Aa
      </span>
      <span className="block h-[3px] w-4/5 rounded-full" style={{ background: c.rule }} />
      <span className="block h-[3px] w-3/5 rounded-full" style={{ background: c.rule }} />
    </span>
  );
}

const THEMES: { id: Theme; label: string }[] = [
  { id: "system", label: "Automatic" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Night" },
];

function ThemePicker() {
  const theme = useHymnalStore((s) => s.theme);
  const setTheme = useHymnalStore((s) => s.setTheme);

  return (
    <div role="group" aria-label="Appearance" className="grid grid-cols-3 gap-2.5">
      {THEMES.map(({ id, label }) => {
        const on = theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTheme(id)}
            aria-pressed={on}
            className="press flex flex-col items-center gap-2 rounded-2xl"
          >
            <span
              aria-hidden
              className={`relative block h-[4.5rem] w-full overflow-hidden rounded-xl ring-1 transition-shadow ${
                on ? "ring-2 ring-paper-accent ring-offset-2 ring-offset-paper" : "ring-paper-rule"
              }`}
            >
              {id === "dark" ? <Page tone="dark" /> : <Page tone="light" />}
              {/* Automatic is both: day above the diagonal, night below. */}
              {id === "system" && <Page tone="dark" clip="polygon(100% 0, 100% 100%, 0 100%)" />}
            </span>
            <span
              className={`font-sans text-[0.8rem] font-semibold transition-colors ${
                on ? "text-paper-ink" : "text-paper-faint"
              }`}
            >
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SettingsPanel({ onOpen }: { onOpen: (panel: Panel) => void }) {
  const tunes = useHymnalStore((s) => s.tunes);
  const suggestTo = expandableHymnal();

  return (
    <div className="flex min-h-full flex-col px-3 pb-4 pt-3">
      <div className="px-1">
        <ThemePicker />
      </div>

      <ul className="mt-6">
        <MenuRow
          icon={Music}
          label="Your tunes"
          detail={tunes.length ? String(tunes.length) : undefined}
          onClick={() => onOpen("tunes")}
        />
        {suggestTo && <MenuRow icon={Lightbulb} label="Add a song" onClick={() => onOpen("suggest")} />}
        <MenuRow icon={Smartphone} label="Move to another device" onClick={() => onOpen("sync")} />
        <InstallRow />
      </ul>

      {/* A colophon closes the page, the way a printed book's does. */}
      <section className="mt-auto px-1 pt-10 text-center">
        <p className="font-serif text-[1.05rem] italic text-paper-muted">A Collection of Hymns and Sacred Songs</p>
        <p className="text-label mt-1.5">Old German Baptist Brethren Church</p>
        <p className="text-label mt-0.5">32nd edition</p>
        <Link
          href="/privacy"
          className="mt-3 inline-flex min-h-11 items-center font-sans text-[0.85rem] text-paper-muted underline decoration-paper-rule underline-offset-4 transition-colors hover:text-paper-accent"
        >
          Privacy
        </Link>
      </section>
    </div>
  );
}
