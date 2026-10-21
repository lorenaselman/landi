/**
 * Concept build (`pnpm build:concept`): a shareable design demo that is clearly not
 * the real store. Neutral wordmark, no live links, placeholder artist details.
 */
export const CONCEPT = import.meta.env.VITE_CONCEPT === '1'
export const BRAND = CONCEPT ? 'Taller' : 'Landi'
/** Links that would leave for the real store point here and show a demo notice instead. */
export const DEMO_HREF = '#demo'
