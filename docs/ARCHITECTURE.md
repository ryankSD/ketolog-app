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
