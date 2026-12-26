import localFont from 'next/font/local';

/* Host Grotesk and JetBrains Mono, both SIL Open Font License 1.1. Licences sit next to the files. */
export const grotesk = localFont({
  src: '../fonts/host-grotesk-latin-wght-normal.woff2',
  weight: '300 800',
  variable: '--font-grotesk',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

/* Extra glyphs such as the rupee sign, fetched only on pages that use them. */
export const groteskExt = localFont({
  src: '../fonts/host-grotesk-latin-ext-wght-normal.woff2',
  weight: '300 800',
  variable: '--font-grotesk-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+100-17E, U+20A0-20C0' }],
});

export const code = localFont({
  src: '../fonts/jetbrains-mono-latin-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-code',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
});

export const codeExt = localFont({
  src: '../fonts/jetbrains-mono-latin-ext-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-code-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+100-17E, U+20A0-20C0' }],
});

export const fontVariables = [grotesk, groteskExt, code, codeExt].map((font) => font.variable).join(' ');
