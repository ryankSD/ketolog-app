# KetoLog

A lightweight, mobile-first Progressive Web App (PWA) for personal keto diet tracking. KetoLog uses **Gemini** for multimodal food and recipe logging, **Google Health API (v4)** as its live nutrition and health database, and an optional app-governed **Google Drive** folder for long-term trends, settings backup, and recipe lookup—with **zero external database**.

---

## Features

- **Waterline:** Net carbs, calories, fat and protein as levels against one limit line, with the amount left as the big number. Going over a limit turns it red and says by how much. Protein is a goal, so passing it is fine. It shrinks to a strip of numbers while you scroll the log.
- **Conversational & Multimodal Logging:** Log meals with natural language, Google Search-grounded packaged food lookups, **camera/gallery photos** (Nutrition Facts labels, plates, or recipes), or **Google Drive Docs, PDFs, Word files and photos**.
- **Recipes:** Say what you have and a recipe is written by talking it through. Nutrition comes from USDA FoodData Central or a label found or photographed, never from AI estimates, and an ingredient without data is named rather than counted as zero. Saved recipes go to KetoLog and as Google Docs in your recipes folder; unsaved ones wait on the phone. The Recipes page also lists the files already in that folder: opening one reads it once and saves it as a recipe, and the file itself is never changed. If the file is edited in Drive later, its recipe offers to update. One form logs or schedules any amount by day and meal. Leftovers exist only when some are left over, and planned meals wait on the Log screen, counting only once you log them. Star a recipe to make it a favorite. Food preferences in Settings (such as "No spinach") are followed in every recipe and never shared.
- **Cast to a Kitchen Display:** A saved recipe can be cast to a Nest display: first the ingredients to check off, then one step at a time with only what that step uses. The display runs by itself, and the phone can also move it. The Cast app's receiver address, set in the [Cast console](https://cast.google.com/publish), is `/cast` on the live site.
- **Automatic Recipe Recall:** Type *"a serving of turkey chili"* to log a saved recipe with its own numbers, taking it out of the leftovers. Point Settings at a Google Drive Recipes folder (including shared folders) and phrases like *"1/4 of my pizza sauce recipe"* also match Drive files.
- **Exact Keto Net Carbs in Google Health:** Computes `Net Carbs = max(0, Total Carbs − Fiber − Sugar Alcohols)` and preserves sugar alcohols cleanly via a hidden `[SA:Xg]` tag on Google Health entries.
- **7-Day Log & Favorites:** See at a glance which of the last 7 days went over a limit, sort foods by time or net carbs, and group them by meal with totals. Star, edit or delete each food with its buttons, or swipe right to edit and left to delete. Tapping a favorite opens it ready to set the servings and time, or logs it right away with Undo; choose which in Settings, separately for the bottom bar and the full list. Drag favorites into the order you want.
- **Trends & AI Insights:** Automatically creates and manages `KetoLog/KetoLog History` (Google Sheet) syncing Nutrition (with permanent Net Carbs), Hydration, Weight, Body Fat %, Calories Burned, Calorie Deficit, Steps, Exercise Calories, Sleep, and Resting HR. Insights shows each week's average net carbs, calories, fat and weight, its total exercise calories, and how many days were logged, alongside **Ask Your Data** powered by Gemini.
- **Zero-Database Cloud Backup:** Optionally backs up daily targets, favorites, and folder settings to `KetoLog/ketolog-config.json` and archives meal photos to `KetoLog/Meal Photos/` in your own Google Drive.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **AI:** `@google/genai` (`gemini-3.8-flash` with Structured Outputs & Google Search grounding)
- **Charts:** Recharts
- **Auth & Data:** Isolated encrypted HTTP-only cookies for Google Health API v4 (`googlehealth.*`) and Google Drive / Sheets APIs (`drive.readonly`, `drive.file`)

---

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | API key from [Google AI Studio](https://aistudio.google.com/) |
| `GEMINI_MODEL` | Gemini model ID (default: `gemini-3.8-flash`) |
| `USDA_API_KEY` | Free key from [USDA FoodData Central](https://fdc.nal.usda.gov/api-key-signup), for recipe nutrition |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth 2.0 Web Client Secret |
| `SESSION_SECRET` | Random 32+ character secret used to AES-256-GCM encrypt session cookies |

### 3. Google Cloud Console Setup (Personal Testing Mode — $0)
1. Create a Google Cloud project and enable:
   - **Google Health API**
   - **Google Drive API** *(optional, for recipes, backup & insights)*
   - **Google Sheets API** *(optional, for `KetoLog History` & Insights tab)*
2. Configure the **OAuth consent screen** as **External** in **Testing** mode (add your Gmail under **Test users**—keeping it in Testing avoids paid CASA verification).
3. Add scopes under **Data Access**:
   - **Google Health:**
     - `https://www.googleapis.com/auth/googlehealth.nutrition.readonly`
     - `https://www.googleapis.com/auth/googlehealth.nutrition.writeonly`
     - `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
     - `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
     - `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
   - **Google Drive / Sheets:**
     - `https://www.googleapis.com/auth/drive.readonly`
     - `https://www.googleapis.com/auth/drive.file`
4. Create an **OAuth 2.0 Web Client** with:
   - **Authorized JavaScript origin:** `http://localhost:3000` (plus your production `https://` URL)
   - **Authorized redirect URI:** `http://localhost:3000/api/auth/callback/google` (plus `https://<your-domain>/api/auth/callback/google`)

### 4. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`. Add `?demo=1` for sample data that never contacts Google (development only).

### 5. Check Changes
```bash
npm test
npx tsc --noEmit
npm run build
```
`npm test` runs the unit tests in `tests/` with Node's built-in test runner.

---

## Deploying as a Phone PWA

Deploy to Vercel (or any Next.js host over HTTPS), add the environment variables from `.env.example`, add your live `https://` origin and callback URL in Google Cloud Console, and tap **Install app** (Android Chrome) or **Share → Add to Home Screen** (iOS Safari).

> **Note:** Google Cloud OAuth apps in **Testing** mode expire refresh tokens every 7 days. KetoLog detects `401` responses and shows a notice with a one-tap **Reconnect** button.

---

## License

See [LICENSE](./LICENSE).
