# KetoLog — Application Architecture

## Purpose
KetoLog is a lightweight, mobile-first Progressive Web App (PWA) for personal keto diet tracking. It uses Gemini for conversational food logging and the Google Health API (v4) as its sole database.

## Tech Stack
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
- **AI SDK:** `@google/genai` (default model: `gemini-3-flash`, configurable via `GEMINI_MODEL` in `.env.local`)
- **Auth:** Google OAuth 2.0 via encrypted HTTP-only session cookie (or Auth.js / NextAuth)
- **Storage:** Zero external database.
  - Food logs -> Google Health API v4 (`nutrition-log`)
  - User daily targets (Calories, Protein g, Net Carbs g) -> Browser `localStorage`
  - Recipes, leftover batches and scheduled servings -> `ketolog-recipes.json` in the KetoLog Drive folder, also kept in the browser. Each item carries `updatedAt`; syncing keeps the newest of each, and deletions are kept as `deleted: true` so another device can't bring them back.
  - Recipes being written that aren't saved yet -> browser storage only
  - Saved recipes -> also a Google Doc in the chosen recipes folder. Before updating one, KetoLog checks the Doc's `modifiedTime`; a Doc edited by hand gets a new Doc instead.

## Core UX Requirements
1. **Sticky Top Dashboard (Always Visible):**
   - Three compact cards: **Calories**, **Protein (g)**, and **Net Carbs (g)**.
   - Each card displays: **Consumed → Target → Remaining**.
   - Color-code Remaining (green when on track, red when over Calories/Net Carbs).
2. **Today's Food Log (Main Body):**
   - Chronological list of today's entries pulled from Google Health.
   - Each row shows: Time, Food Name (with `[SA:Xg]` tag stripped from display), Calories, Protein, and Net Carbs, plus **Edit** and **Delete** buttons.
3. **Conversational Input Bar (Fixed Bottom):**
   - Textarea + Send button for natural language (meals, pasted recipes, fractions, and references to yesterday's meals).
   - Submitting calls `/api/parse-food` and opens an **Editable Confirmation Card** showing parsed items and net carb math before saving to Google Health.
4. **7-Day Token Refresh Banner:**
   - Because Google Cloud "Testing" mode expires OAuth refresh tokens every 7 days, intercept any `401` from Google Health and display a clean one-tap **"Reconnect Google"** banner.
5. **PWA Support:**
   - Include `manifest.json` and app icons so the app can be pinned to Android/iOS home screens.

## Recipes
- **Screens:** the Recipes page (Not saved yet, Leftovers, Scheduled to make, My recipes, then the files in the Drive recipes folder not read yet) and the open recipe, both opened over the log so Android Back returns (`useView`). Today's and missed planned meals show on the Log screen as dashed cards (a fold remembered in storage) with Log it, change and remove; removing scheduled leftovers asks whether the serving was tossed or stays in the leftovers.
- **Logic lives in hooks:** `useRecipeChat` (drafts and the conversation), `useRecipes` (logging, scheduling, leftovers, saving, Undo), `useRecipePages` (what the two screens show and where their buttons lead), `useChatBox` (on the Log screen, whether a message logs food or starts a recipe, asking when unclear; on the Recipes page it always starts a recipe).
- **Nutrition:** `/api/recipes/foods` (USDA) and `/api/recipes/label` (a label found or photographed). Gemini writes recipes in `/api/recipes/chat` but never supplies numbers. Totals are worked out in `recipe-math.ts`; a missing ingredient makes the total incomplete, never zero.
- **Logging rule:** nothing reaches Google Health until the food was eaten. A serving for a meal still to come is a plan, not a log entry.
- **Casting:** `/cast` is the page a Nest display opens. It has its own root layout and plain CSS, since a display's browser can be too old for the app's styles. The display decides where the recipe is (`cast-recipe.ts`, `useCastDisplay`), so it goes on without the phone; the phone (`useCast`) sends the recipe, can move it, and asks where it is (`cast-check.ts`). Google's code is behind `cast-receiver.ts` and `cast-sender.ts`. The first cast asks Gemini which ingredients each step uses (`/api/recipes/steps`), saved with the recipe as `stepLinks` and dropped when its ingredients or steps change. To try it without Google, open `/?demo=1` and `/cast?demo=1` in two tabs; add `&fail=steps` to see matching fail.
- **Food preferences:** a list in Settings, sent with every recipe chat and backed up with the other settings; never included when a recipe is shared.
- **Drive files:** Google Docs, PDFs, Word files (read on the server by `docx-text.ts`) and photos can be opened as recipes or logged from. Files are never copied or changed. Opening one from the Recipes page reads it with Gemini once and saves the result in the recipe book, linked by `original` (file id and when it was changed). Recipes are used from the book after that, so opening, casting and logging need no AI. A newer change time in the folder list means the file was edited, and the recipe offers to read it again (`recipe-files.ts`).
