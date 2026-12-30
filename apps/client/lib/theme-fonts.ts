import {
  Atkinson_Hyperlegible_Mono,
  Atkinson_Hyperlegible_Next,
  Fira_Code,
  Fira_Sans,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  JetBrains_Mono,
  Lexend,
  Overpass,
  Overpass_Mono,
  Public_Sans,
  Roboto_Mono,
  Source_Code_Pro,
  Source_Sans_3,
} from "next/font/google";

// Default theme fonts are preloaded. The others are downloaded only when a theme uses them.
const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" });
const overpassMono = Overpass_Mono({ subsets: ["latin"], variable: "--font-overpass-mono" });

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", preload: false });
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  preload: false,
});
const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-sans",
  preload: false,
});
const firaCode = Fira_Code({ subsets: ["latin"], variable: "--font-fira-code", preload: false });
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", preload: false });
const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  preload: false,
});
const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  variable: "--font-source-code-pro",
  preload: false,
});
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-plex-sans",
  preload: false,
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-mono",
  preload: false,
});
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-atkinson",
  preload: false,
});
const atkinsonMono = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  variable: "--font-atkinson-mono",
  preload: false,
});
const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
  preload: false,
});
const robotoMono = Roboto_Mono({
  subsets: ["latin"],
  variable: "--font-roboto-mono",
  preload: false,
});

export const themeFontVariables = [
  overpass,
  overpassMono,
  inter,
  jetbrainsMono,
  firaSans,
  firaCode,
  lexend,
  sourceSans,
  sourceCodePro,
  plexSans,
  plexMono,
  atkinson,
  atkinsonMono,
  publicSans,
  robotoMono,
]
  .map((font) => font.variable)
  .join(" ");
