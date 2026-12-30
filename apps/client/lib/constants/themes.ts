/** Theme ids match the data-theme selectors in packages/ui/src/themes.css. */
export const THEMES = [
  {
    id: "forklift",
    name: "Forklift Yellow",
    description: "Charcoal sidebar with safety-yellow actions.",
  },
  {
    id: "cobalt",
    name: "Cobalt Ledger",
    description: "Classic blue with a light sidebar.",
  },
  {
    id: "slate",
    name: "Slate and Stock Green",
    description: "Quiet grays that let status colors stand out.",
  },
  {
    id: "navy",
    name: "Navy and Signal Blue",
    description: "Formal navy buttons with blue links.",
  },
  {
    id: "harbor",
    name: "Harbor Teal",
    description: "Dark teal sidebar with teal actions.",
  },
  {
    id: "clear-sight",
    name: "Clear Sight",
    description: "High contrast and extra-legible text.",
  },
  {
    id: "night-shift",
    name: "Night Shift",
    description: "Soft indigo and neutral grays for long hours.",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export type ColorMode = "light" | "dark" | "system";

export const DEFAULT_THEME: ThemeId = "forklift";
export const DEFAULT_COLOR_MODE: ColorMode = "light";

export const THEME_STORAGE_KEY = "ims.theme.v1";
export const COLOR_MODE_STORAGE_KEY = "ims.colorMode.v1";

/**
 * Runs in <head> before the first paint so that a saved theme does not flash the default.
 * It must stay in step with the store in lib/theme.ts.
 */
export const THEME_INIT_SCRIPT = `(function(){var r=document.documentElement,t=null,m=null;try{t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY
)});m=localStorage.getItem(${JSON.stringify(COLOR_MODE_STORAGE_KEY)})}catch(e){}if(${JSON.stringify(
  THEMES.map((t) => t.id)
)}.indexOf(t)>-1)r.setAttribute("data-theme",t);if(m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))r.classList.add("dark")})()`;
