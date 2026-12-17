# KetoLog

Personal keto tracker: a Next.js 15 / React 19 / Tailwind v4 PWA used on a Pixel phone. No database; see `README.md` for setup and `PRODUCT.md` for who it's for and what matters.

## UI rules

The UI must stay easy to port to another platform later.

1. **Define the look once.** Colors, type sizes and spacing are tokens in `src/app/globals.css`. Use `bg-surface`, `text-ink-muted`, `text-caption` and so on, never raw palette classes (`zinc-*`, `sky-*`) or arbitrary sizes (`text-[11px]`).
2. **Keep server calls out of the UI.** Components and hooks call `src/lib/api-client.ts`. Never call `fetch` or write an `/api/...` path anywhere else.
3. **Separate logic from layout.** State and actions live in `src/hooks/`; components display what they're given.
4. **Share the basic pieces.** Use `src/components/ui/` (Sheet, Button, IconButton, Field). Every modal is a `Sheet`, which handles Android Back, Escape and focus.

Phone first: design at 412px wide. Touch targets are 48px for primary controls, text is at least 12px, and form fields are at least 16px. Never disable zoom.

Browser storage goes through `src/lib/storage.ts`.

## Checking changes

- `npm test`, `npx tsc --noEmit` and `npm run build`. `npm test` runs `tests/*.test.ts` with Node's test runner; a tested file in `src/lib` may import other modules' values only with a `.ts` extension. ESLint is not set up.
- Run `npm run dev` and open `http://localhost:3000/?demo=1` for sample data. Demo mode never contacts Google, uses separate browser storage, and is not available in production builds.
- Never use real Google Health or Drive data for testing or screenshots.
- Phone behavior (keyboard, Back, safe areas) must be confirmed on the Pixel. Desktop emulation doesn't show it.

## Design skills

Use `/impeccable` for design work and `/mobile-native` for phone behavior, one screen at a time. Use `dataviz` for Insights charts. Don't combine Impeccable with `frontend-design`.
