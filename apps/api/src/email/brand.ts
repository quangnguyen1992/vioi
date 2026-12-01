// Brand constants for email (source: brand/tokens.json). Hex values only: email clients ignore CSS variables.
export const ORIGIN = 'https://vioi.app';
export const BRAND = {
  forest: '#193C32', forestDeep: '#10291F', forestNight: '#0A1A14', lime: '#8DBE36', lime300: '#C8EA7C', limeSoft: '#DDF4A7',
  paper: '#F5F3EA', ink: '#252925', muted: '#57685C', border: '#D9DED3', white: '#FFFFFF',
  // dark mode counterparts
  nightBg: '#0A1A14', nightCard: '#10291F', nightText: '#F5F3EA', nightMuted: '#AEB9AC', nightBorder: '#2A5043', nightCallout: '#1F4539',
} as const;
// Be Vietnam Pro is used when installed or loaded by the client; no remote font request is made (no tracking).
export const FONT = "'Be Vietnam Pro','Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif";
// Modern Editorial headings (brand direction B): Newsreader when installed, else a system serif.
export const DISPLAY = "Newsreader,'Iowan Old Style',Charter,Georgia,'Times New Roman',serif";
