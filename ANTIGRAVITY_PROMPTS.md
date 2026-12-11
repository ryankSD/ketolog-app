# Antigravity Prompts for KetoLog

Copy and paste these prompts into Antigravity's agent chat in order.

---

## Prompt 1: Kickoff Build
*(Run this first after unzipping the `docs/` folder into your Antigravity workspace)*

```text
Read all specification files inside the `docs/` directory (`ARCHITECTURE.md`, `GOOGLE_HEALTH_API_SPEC.md`, and `GEMINI_PARSER_SPEC.md`).

Build the complete Next.js (App Router, TypeScript, Tailwind CSS) KetoLog PWA following those specs exactly.

Requirements:
1. Scaffold the app, PWA `manifest.json`, and `.env.example` containing `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3-flash`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET`.
2. Implement Google OAuth 2.0 routes (`/api/auth/login`, `/api/auth/callback/google`, `/api/auth/logout`, `/api/auth/status`) without `include_granted_scopes=true`.
3. Implement `/api/parse-food` using `@google/genai` with the exact Structured Output schema in `GEMINI_PARSER_SPEC.md`.
4. Implement `/api/health/nutrition` (`GET`, `POST`, `PUT` as batchDelete+create, and `DELETE` via `batchDelete`) following `GOOGLE_HEALTH_API_SPEC.md`.
5. Build the mobile-first, dark-mode-friendly UI with the sticky **Consumed → Target → Remaining** dashboard, chronological log list, settings modal for `localStorage` targets, bottom chat input, editable confirmation card, and 401 "Reconnect Google" banner.
6. Ensure `npm run build` passes with zero TypeScript errors.
```

---

## Prompt 2: Live Verification
*(Run this after copying `.env.example` to `.env.local` and adding your Gemini API key and Google Cloud OAuth credentials)*

```text
I have populated `.env.local` with my Gemini API key and Google Cloud OAuth credentials.

1. Start the dev server on `http://localhost:3000`.
2. Verify the UI renders cleanly in the browser without console errors.
3. Wait for me to click "Connect Google" and test a live food log; if Google Health API v4 returns any payload validation errors on `POST` or `batchDelete`, inspect the exact error response and patch `/api/health/nutrition` to match.
```
