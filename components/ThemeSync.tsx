"use client";

import { useEffect } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { useHymnalStore } from "@/store/useHymnalStore";

const SCALES = { s: 0.9, m: 1, l: 1.15, xl: 1.32 } as const;

/** The page colour of each theme (globals.css), for the phone's own bars. */
const BAR = { light: "#fdfbf7", dark: "#16130f" } as const;

/**
 * Colour the phone's status bar like the page you chose, not the phone's own
 * setting. The theme-color tags in the head each answer to the phone's light
 * or dark mode, so someone reading in Night on a phone left in light mode got
 * a pale strip over a dark page. Both are given the chosen colour, so
 * whichever one the phone picks is right.
 */
function paintBars(dark: boolean) {
  const color = dark ? BAR.dark : BAR.light;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    if (meta.content !== color) meta.content = color;
  }
}

/**
 * Keeps the document in step with the stored appearance settings. The inline
 * script in the layout does the first paint; this handles later changes and
 * follows the OS when the theme is left on "system".
 *
 * It waits for hydration. Before then the store reports its defaults, so this
 * used to apply "system" and medium for one frame on every launch — flashing
 * a Light-mode reader's page dark when their phone was in dark mode, and an
 * XL reader's text back to medium, right over what the head script had set.
 */
export default function ThemeSync() {
  const hydrated = useHydrated();
  const theme = useHymnalStore((s) => s.theme);
  const textSize = useHymnalStore((s) => s.textSize);

  useEffect(() => {
    if (!hydrated) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      paintBars(dark);
    };

    apply();
    // Next can put its own head tags back after hydration (it does so with
    // the title); paint the bars again if it does. Writes only on a change,
    // so this never answers itself.
    const head = new MutationObserver(apply);
    head.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] });
    if (theme === "system") media.addEventListener("change", apply);
    return () => {
      head.disconnect();
      media.removeEventListener("change", apply);
    };
  }, [hydrated, theme]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.style.setProperty("--type-scale", String(SCALES[textSize]));
  }, [hydrated, textSize]);

  return null;
}
