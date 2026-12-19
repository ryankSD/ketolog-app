# Cast Recipes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cast a saved recipe to a Nest display: ingredients to check off, then one step per screen, with the phone as a backup control.

**Architecture:** The display runs its own page at `/cast` and is in charge of where the recipe is. The phone sends the recipe, moves it, and asks where it is. Both talk through small transport files, so demo mode can swap Google's cast code for a `BroadcastChannel` between two tabs. Everything that decides something is a pure function in `src/lib` with unit tests.

**Tech Stack:** Next.js 15, React 19, Google Cast Web Sender and CAF Receiver v3, Gemini, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-18-cast-recipes-design.md`

## Global Constraints

- Cast application `9FC6EA80`, namespace `urn:x-cast:dev.headspin.ketolog`, display page `/cast`.
- UI rules in `CLAUDE.md`: tokens only, server calls in `api-client.ts`, logic in hooks, `ui/` pieces, 48px targets, storage through `storage.ts`.
- The display page doesn't load `globals.css`: its Chromium version is unknown, and `light-dark()` needs 123. It has its own plain CSS with the same dark values, and a test that they match.
- Text sizes on the display are the test page's: 4.6vh list, 6.4vh title, 3.6vh small, 4.2vh step ingredients, 5.8vh step text.
- Demo mode never loads Google's sender code or calls Gemini.
- No new dependencies. Lib files tested by Node import siblings with `.ts`.

## Review Focus

- A recipe with no steps: Start Cooking would lead nowhere, so the ingredients screen offers **Stop Cooking**. (Task 2)
- A recipe changed to fewer steps while on a later one: the display stays on a step that exists. (Task 2)
- The phone reopened while the display is mid-recipe: it finds its place from the display and doesn't send it back to the start. (Tasks 2, 5)
- The recipe edited while Gemini is matching: the late answer is dropped. (Tasks 1, 5)
- The same recipe cast again after Stop: starts fresh, even if the display missed the Stop. (Task 2)

---

### Task 1: Which ingredients each step uses

**Files:** Create `src/lib/step-links.ts`, `src/app/api/recipes/steps/route.ts`, `tests/step-links.test.ts`. Modify `recipe-types.ts`, `recipe-book.ts`, `api-client.ts`, `demo/demo-server.ts`, `demo/demo-recipes.ts`, `tests/recipe-book.test.ts`.

**Interfaces (produces):**
- `StepUse { ingredientId: string; amount?: string }`, `StepLinks { key: string; uses: StepUse[][] }`, `Recipe.stepLinks?: StepLinks`
- `getLinkKey(recipe): string`: changes with the steps and with each ingredient's id and name, not its line or grams
- `needsLinks(recipe): boolean`: has steps and ingredients, and `stepLinks` is missing or has another key
- `readStepUses(raw: unknown, recipe): StepUse[][] | null`: Gemini's `{ steps: [{ step, uses: [{ ingredient, amount }] }] }`, 1-based numbers; one list per step; unknown or repeated ingredients dropped; null when nothing is usable
- `readStepLinks(raw: unknown): StepLinks | null`: the saved form
- `api.linkSteps(recipe)` → `{ uses: StepUse[][] }` from `POST /api/recipes/steps`

- [ ] Tests for each rule above, and that `stepLinks` survives `sanitizeRecipeBook`; see them fail; implement; see them pass; commit.

### Task 2: What the display shows and where it is

**Files:** Create `src/lib/cast-recipe.ts`, `tests/cast-recipe.test.ts`. Modify `ingredient-line.ts`, `tests/ingredient-line.test.ts`.

**Interfaces (produces):**
- `formatForScale(line, grams): string`: weight on every line unless it already says ounces (fluid ounces don't count), is unknown, or is under 0.1 oz
- `CastRecipe { id, title, facts, sections: [{ section, items: [{ id, text }] }], steps: [{ title, text, uses: string[] }] }`, `toCastRecipe(recipe)`, `readCastRecipe(raw)`
- `Place { recipeId, page, checked: string[], at }` (page 0 is the ingredients), `openPlace(saved, recipe, now, fresh)`, `movePlace(place, by, recipe, now)`, `toggleChecked(place, id, now)`
- Messages: `ToDisplay = show{recipe,fresh} | next | back | stop | status`, `DisplayStatus { type: 'status', recipeId, page, steps }`, `readToDisplay(raw)`, `readStatus(raw)`
- `describePlace(page, steps)`: "Ingredients" or "Step 2 of 4"
- `IDLE_MS` = 2 hours, `SETTLE_MS` = 500

- [ ] Tests: weights; resume, fresh, expired and other-recipe places; clamping; `uses` ignored when the key is out of date; per-step amounts; bad messages; see them fail; implement; pass; commit.

### Task 3: The display page

**Files:** Move `src/app/layout.tsx` and `page.tsx` to `src/app/(app)/`. Create `src/app/cast/layout.tsx`, `page.tsx`, `display.css`, `src/components/cast/CastDisplay.tsx`, `src/hooks/use-cast-display.ts`, `src/lib/cast-receiver.ts`, `src/lib/demo/demo-cast.ts`, `tests/display-colors.test.ts`.

**Interfaces (produces):** `startReceiver(onMessage): Receiver` with `report(status)`, `keepTouch(title)`, `setStatusText(text)`, `stop()`.

- Touch workaround as in `public/cast-test/display.html`. Page changes and new phones set the application state, which makes Chrome on the phone register its listeners again.
- [ ] Build; check at 1024x600 and 1280x800 in demo mode; commit.

### Task 4: Asking the display whether it's there

**Files:** Create `src/lib/cast-check.ts`, `tests/cast-check.test.ts`.

**Interfaces (produces):** `createCheck({ ask, onChange })` with `start()`, `answered()`, `stop()`. No answer in 3 s: `'checking'` and asks again; none after 3 tries: `'lost'`. Any later answer: `'live'`. `start()` while waiting doesn't restart the count.

- [ ] Tests with mock timers; implement; pass; commit.

### Task 5: Cast and the phone controls

**Files:** Create `src/lib/cast-sender.ts`, `src/hooks/use-cast.ts`, `src/components/recipes/CastBar.tsx`. Modify `use-recipes.ts` (total time was lost on saving), `KetoLogApp.tsx`, `RecipeScreen.tsx`.

- **Cast** beside Print and Share. `CastBar` sits on top of the bottom area.
- The list closing within 700 ms is retried once, then "The list of displays didn't open. Tap Cast again."
- **Reconnect** ends the old session first, which works even when Chrome has let go of it, then opens the list.
- [ ] Build; check both tabs together in demo mode at 412px, light and dark, and with the display tab closed; commit.

### Task 6: Clean up, review, ship

- [ ] Remove `public/cast-test/` and its Settings section; document in `README.md` and `docs/ARCHITECTURE.md`.
- [ ] `npm test`, `npx tsc --noEmit`, `npm run build`; a fresh reviewer reads the branch; fix what it finds.
- [ ] Push to `main`; check the live pages. The owner changes the display's address in the Cast console.
