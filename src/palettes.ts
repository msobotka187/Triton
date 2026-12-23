/**
 * Colour combinations from Sanzo Wada's "A Dictionary of Color Combinations"
 * (Japan, 1930s), by their number in the book. `original` is Triton's own.
 * style.css turns each into the colours of the page, light and dark.
 * Colour values: github.com/mattdesl/dictionary-of-colour-combinations
 */
export const PALETTES = {
  original: { name: 'Triton', colours: ['#e9edf2', '#1747e0', '#222c44'] },
  '167': { name: '167', colours: ['#a7d4e4', '#c2ae93', '#064f6e'] },
  '126': { name: '126', colours: ['#ebd3a2', '#e2b540', '#1c4286'] },
  '152': { name: '152', colours: ['#a5c8d1', '#c55347', '#793327'] },
  '338': { name: '338', colours: ['#c0a9b3', '#fcb315', '#a62c37', '#004f46'] },
  '348': { name: '348', colours: ['#c1c494', '#437742', '#253122', '#501345'] },
  '273': { name: '273', colours: ['#b6bfc1', '#f9c1ce', '#a36752', '#7d133a'] },
} as const;

export type Palette = keyof typeof PALETTES;

export const isPalette = (id: unknown): id is Palette => typeof id === 'string' && Object.hasOwn(PALETTES, id);
