# KetoLog — Complete Process Guide

This is your master checklist from zero to a working personal keto food-logging PWA on your phone, using **Gemini** for conversational logging and **Google Health API (v4)** as your sole database.

---

## Phase 1: Keys & Google Cloud Setup (5–10 Minutes)

1. **Get a Gemini API Key:**
   - Go to **Google AI Studio** → **Get API key** → Create an API key and copy it.
2. **Create a Google Cloud Project:**
   - Go to **Google Cloud Console** → Create a new project named `ketolog-personal`.
3. **Enable the Google Health API:**
   - Go to **APIs & Services → Library**, search for **Google Health API**, and click **Enable**.
4. **Configure the OAuth Consent Screen (Critical for Personal Use):**
   - Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
   - Select **External** and leave the Publishing Status in **Testing**. *(Do **not** click Publish—publishing triggers a mandatory paid CASA security audit for restricted health scopes.)*
   - Under **Test users**, add your personal Gmail address.
   - Under **Data Access / Scopes**, add the Google Health nutrition read and write scopes:
     - `https://www.googleapis.com/auth/googlehealth.nutrition.readonly`
     - `https://www.googleapis.com/auth/googlehealth.nutrition.writeonly`
5. **Create OAuth 2.0 Credentials:**
   - Go to **Credentials → Create Credentials → OAuth client ID → Web application**.
   - Under **Authorized JavaScript origins**, add `http://localhost:3000`.
   - Under **Authorized redirect URIs**, add `http://localhost:3000/api/auth/callback/google`.
   - Copy your **Client ID** and **Client Secret**.

---

## Phase 2: Build in Antigravity

1. Unzip this package into a new project folder (e.g., `ketolog-app`) so that the `docs/` folder sits at the root of your workspace.
2. Open that folder in **Antigravity**.
3. Open `ANTIGRAVITY_PROMPTS.md` and paste **Prompt 1 (Kickoff Build)** into Antigravity's agent chat.
4. Once Antigravity scaffolds the project, copy `.env.example` to `.env.local` and paste in your `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a random `SESSION_SECRET`.
5. Paste **Prompt 2 (Live Verification)** into Antigravity so it starts the dev server on `http://localhost:3000` and helps you verify your first live OAuth login and food log.

---

## Phase 3: Deploy to Your Phone (Optional, $0 Hosting)

1. Push your repo to GitHub and deploy to **Vercel** or **Firebase App Hosting** (free tier).
2. Add your environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`) in your hosting provider's dashboard.
3. Return to Google Cloud Console → **Credentials** → your OAuth Client, and add your live `https://your-app.vercel.app` URL to **Authorized JavaScript origins** and `https://your-app.vercel.app/api/auth/callback/google` to **Authorized redirect URIs**.
4. Open the URL in Chrome (Android) or Safari (iOS) and tap **Add to Home Screen** so it behaves like a native app.

---

## Ongoing Maintenance Note
Because your Google Cloud project stays in **Testing** mode (keeping it $0 and skipping the security audit), Google OAuth refresh tokens expire every **7 days**. Whenever you see the **"Reconnect Google"** banner, just tap it once to re-authenticate.
