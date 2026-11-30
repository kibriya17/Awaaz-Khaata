# Dukaan Udhaar Agent — دکان ادھار ایجنٹ

**Bolo, aur udhaar likh jayega.** A voice-first PWA that keeps a Pakistani kiryana
shop's credit ledger ("udhaar") accurate — the shopkeeper speaks in Urdu, Roman
Urdu or English, and a Gemini agent prepares each entry for one-tap confirmation.

---
live link:
https://awaaz-khata.web.app

## 1. The problem

Small neighbourhood shops in Pakistan track customer credit in paper notebooks.
Records get lost or smudged, totals drift, and disputes happen at the counter —
and many shopkeepers are not comfortable typing on a phone.

> **Survey results (fill in from your local shopkeeper interviews before judging):**
>
> | Question | Result |
> | --- | --- |
> | Shops still using paper notebooks | _e.g. 9 of 10_ |
> | Lost a debt because a page went missing | _e.g. 6 of 10_ |
> | Comfortable typing long entries on a phone | _e.g. 2 of 10_ |
> | Own a smartphone with WhatsApp | _e.g. 10 of 10_ |
> | Would speak an entry instead of typing it | _e.g. 9 of 10_ |
>
> Add your own numbers and 1–2 quotes here. Judges love real data.

## 2. The solution

One screen, one big microphone. The shopkeeper says:

> "Aslam bhai ne 2 kilo cheeni aur ek litre doodh liya, udhaar likh do"

The app records the audio, sends it to **Gemini through Firebase AI Logic**
(so no API key ever reaches the browser), shows a **confirmation card** with the
customer, nickname, masked phone, item lines, totals and the previous → new
balance, and saves **only** when the shopkeeper taps Save. Balance, stock and an
audit entry are written in a single Firestore transaction.

Customers install nothing. They only receive WhatsApp messages the shopkeeper
sends manually.

## 3. Key features

| Area | What works |
| --- | --- |
| Voice | Urdu / Roman Urdu / English free-form commands, 30 s cap, live status, spoken replies toggle, typed fallback |
| Safety | Confirmation card before every write, 10-second undo toast, soft deletes, audit log |
| Mix-up protection | Nicknames, masked phone on the card, `ask_clarification` whenever a name is ambiguous, unique phone per shop |
| Ledger | Credit & payment entries, transactional balance updates, advance (negative) balances, edited/deleted marks |
| Inventory | Aliases (`cheeni`, `chini`, `sugar`), prices, units, stock auto-deducted on credit, per-product low-stock thresholds |
| Dashboard | Total outstanding, today's credit/collections, 30-day credit-vs-payment chart, top balances, reminders, low stock, recent entries |
| Reports | Daily / weekly / monthly totals, best sellers, top debtors, CSV export |
| WhatsApp | Editable templates, `wa.me` receipts and reminders, one-by-one reminder walkthrough — always manual send |
| PWA | Install prompt (Android) + iOS instructions, offline app shell, offline banner, Firestore offline persistence |
| Access | Email/password + one-tap demo account, Urdu (RTL, default) & English (LTR), light/dark/system theme |

## 4. How the AI agent works

```mermaid
flowchart TD
    A[Shopkeeper taps the floating mic] --> B[MediaRecorder captures audio<br/>max 30 s, re-encoded to 16 kHz WAV]
    B --> C[Audio + system prompt + compact shop context<br/>sent to Gemini via Firebase AI Logic]
    C --> D{Gemini chooses tools}
    D -->|READ tools| E[App queries Firestore<br/>customers · products · reports]
    E --> C
    D -->|DRAFT tools| F[Draft built in memory — nothing saved]
    D -->|ask_clarification| G[Tappable options,<br/>also answerable by voice]
    F --> H[Confirmation card<br/>customer · items · old vs new balance]
    H -->|Save| I[Firestore transaction:<br/>entry + balance + stock + audit]
    H -->|Edit| J[Pre-filled form, saves as voice entry]
    H -->|Cancel| K[Draft discarded]
    I --> L[Undo toast 10 s · WhatsApp receipt]
    G --> C
```

- **Loop:** `src/agent/runAgent.ts` — `startChat()` → send audio/text → read
  `functionCalls()` → run tools → send `functionResponse` parts → stop as soon as
  a draft or clarification exists.
- **Tools:** `src/agent/tools.ts` (declarations) and `toolHandlers.ts`
  (implementations). Draft tools never touch Firestore.
- **Prompt:** `src/agent/systemPrompt.ts` — shop context as compact JSON (ids,
  names, nicknames, **last 4 phone digits**, prices) so nothing sensitive is sent.
- **Model:** one constant in `src/agent/config.ts`
  (`gemini-3.8-flash`, override with `VITE_GEMINI_MODEL`). Use whichever Flash
  model your Firebase project's AI Logic exposes. `runAgent.ts` sets
  `thinkingLevel: LOW` for Gemini 3.x (default thinking with a 30 s recording
  blows past the command budget); Gemini 2.5 models use `thinkingBudget`
  instead, so the option is skipped for them.
- **Audio:** browsers record webm/mp4, which Gemini does not accept, so
  `src/agent/audio.ts` decodes and re-encodes to mono 16-bit WAV in the browser.

## 5. Voice commands (test fixtures)

`src/agent/voiceExamples.ts` holds these as fixtures; `voiceExamples.test.ts`
keeps them complete. Use them as your demo script.

| Command | Expected behaviour |
| --- | --- |
| Aslam bhai ne 2 kilo cheeni aur ek litre doodh liya, udhaar likh do | `find_customer` → `find_product` → `draft_credit` with two lines |
| Bilal ne 1500 rupay jama karwaye | `draft_payment` for Rs 1,500 |
| Naya customer banao, Hamza, number 0300 1234567 | `draft_add_customer`, phone normalised to `+923001234567` |
| Cheeni ka rate 160 kar do | `draft_update_product` (price) |
| Anday 5 darjan stock mein add karo | `draft_update_product` (stock) |
| Aslam ka hisaab dikhao | `navigate` → customer detail |
| Kis kis par 15 din se udhaar hai? | `list_overdue_customers` |
| Aaj kitna wasool hua? | `get_report` (today) |
| Aslam ko reminder bhejo | `draft_whatsapp_message` (reminder) |
| Customers kholo / Report dikhao | `navigate` |
| Aslam ne 500 ka udhaar liya (two Aslams exist) | `ask_clarification` with both matches + "Create new customer" |
| Unknown item with no price | `ask_clarification` asking for the price |

## 6. Tech stack

React 18 · Vite · TypeScript (strict) · Tailwind CSS · vite-plugin-pwa ·
Firebase Auth (Email/Password) · Cloud Firestore (offline persistence) ·
Firebase AI Logic (`firebase/ai`, Gemini Developer API backend, function
calling) · Zustand · Recharts · date-fns · MediaRecorder + speechSynthesis ·
Firebase Hosting · Vitest for unit tests.

## 7. Folder structure

```
src/
  agent/       config · systemPrompt · tools · toolHandlers · runAgent
               draftSaver · audio · parseReply · errors · voiceExamples(+test)
  components/  MicButton · VoiceSheet · ConfirmCard · ClarifyOptions · BottomNav
               StatCard · TransactionItem · CustomerCard · InstallPrompt
               OfflineBanner · Toast · Sheet · Layout · Logo · Icons …
  pages/       Login · Onboarding · Home · Customers · CustomerDetail · Products
               Reports · Settings · RemindersDue
  services/    firebase · shop · auth · customers · products · transactions
               reports · whatsapp · audit · errors
  store/       useAppStore · useToastStore
  i18n/        ur.ts · en.ts · index.ts
  utils/       currency · phone · fuzzyMatch · dates · units · csv
  dev/         seed.ts
public/icons/  icon.svg · maskable.svg · generated PNGs
firestore.rules · firestore.indexes.json · firebase.json · .env.example
vitest.config.ts · vitest tests alongside their modules
```

## 8. Setup

### 8.1 Firebase console (manual, once)

1. **Create a project** at <https://console.firebase.google.com> and add a **Web app**.
2. **Authentication → Sign-in method → Email/Password → Enable.**
3. **Firestore Database → Create database** (production mode, `asia-south1` is
   closest to Pakistan).
4. **Build → AI Logic → Get started** and enable the **Gemini Developer API**
   backend. Do *not* paste an API key into this app.
5. **App Check** — Firebase enforced App Check for AI Logic in November 2026.
   **App Check → Apps → (your web app) → reCAPTCHA v3**, register the app and
   paste the site key from the [reCAPTCHA admin console](https://www.google.com/recaptcha/admin)
   into `VITE_APP_CHECK_SITE_KEY` (site key only, no secret key). Then, for
   local work, **App Check → Apps → (your web app) → ⋮ → Manage debug tokens →
   Add token**, paste the UUID printed in the browser console as
   `[App Check] localhost debug token: …` (or the value of
   `VITE_APP_CHECK_DEBUG_TOKEN`) and save. Without that token localhost gets
   `401 App Check token is invalid` — the app uses the debug token on any
   `localhost` / `127.0.0.1` origin, including `npm run preview`, because
   reCAPTCHA v3 only issues tokens for registered domains.
6. **Demo user** — Authentication → Users → *Add user*. Use the same email and
   password in `.env` (`VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD`). Sign in as that
   user once, finish onboarding, then press **Settings → Demo data → Load demo data**.
7. **Indexes** — deploy `firestore.indexes.json` (the dashboard, reports and agent
   history queries need composite indexes).

> **Troubleshooting — `401 App Check token is invalid`**
> The debug token of *this browser* is not registered on the project. Open the
> browser console, copy the UUID from `[App Check] localhost debug token: …` and
> add it under App Check → Apps → (web app) → **Manage debug tokens**. Keep
> `VITE_APP_CHECK_DEBUG_TOKEN` in `.env` so the token does not change between
> runs (a random token per run must be re-registered every time). Delete the
> debug token before shipping a public build.
>
> **Troubleshooting — `permission-denied` / “Firestore rules are not deployed”**
> Sign-in works (Auth is separate) but saving the shop or any entry fails. The
> default Firestore rules deny everything until you publish `firestore.rules`:
>
> **Console (fastest):** Firestore Database → **Rules** → replace the contents
> with `firestore.rules` from this repo → **Publish** → refresh the app.
>
> **CLI:** `npm i -g firebase-tools && firebase login && npm run deploy:rules`
> (`.firebaserc` already points at the `awaaz-khata` project).

### 8.2 Local

```bash
cp .env.example .env      # fill VITE_FIREBASE_* (+ demo + App Check)
npm install
npm run dev               # http://127.0.0.1:5173
```

Scripts: `npm run dev`, `npm run build`, `npm run preview`, `npm run typecheck`,
`npm test`, `npm run icons`.

### 8.3 AI provider: Groq (recommended) or Gemini

The voice agent can run on either provider — it uses the same 15 tools, system
prompt and confirmation flow. `VITE_GROQ_API_KEY` decides:

| | Groq (free, no card) | Firebase AI Logic (Gemini) |
| --- | --- | --- |
| Speech to text | Whisper `whisper-large-v3-turbo` | Audio sent inline to Gemini |
| Model | `openai/gpt-oss-120b` (tool calling) | `gemini-3.8-flash` |
| Free limit | 30 req/min, **1,000 req/day**, 200k tokens/day, 2,000 Whisper req/day | **20 requests/day** for the free tier |
| Key | [console.groq.com/keys](https://console.groq.com/keys) in `VITE_GROQ_API_KEY` | none in the app (App Check + AI Logic) |

Set the key and rebuild:

```bash
# .env
VITE_GROQ_API_KEY=gsk_...
npm run build && npm run preview   # dev server picks it up too
```

Settings → **AI ٹیسٹ کریں** shows which provider answered (and Groq's latency).
Without a key the app silently falls back to Gemini, so a 20/day quota error is
the likely cause of `AI کی حد پوری ہو گئی`.

> The Groq key is inlined into the browser bundle (it is a `VITE_*` value). That
> is acceptable for a local demo; behind a real deployment, proxy the call
> through a Cloud Function so the key stays on the server.

Either way, voice needs a live connection and the **first** AI request also
needs the App Check debug token registered (section 8.1, step 5).

## 9. Deployment

### 9.1 Live demo on free Firebase Hosting (same project, no new service)

The web app and the APK are both published by one `firebase deploy`, on the free
Spark plan of the project already in `.firebaserc` (`awaaz-khata`):

```bash
npm run build          # web bundle + service worker
npm run deploy:hosting # copies the APK into dist/ and deploys
```

Result:

| URL | What it is |
| --- | --- |
| `https://awaaz-khata.web.app` | The app itself — open it in any phone/desktop browser, sign in, test. Installable as a PWA. |
| `https://awaaz-khata.web.app/awaaz-khaata-apk.zip` | APK download (zipped — the free Spark plan refuses to serve a raw `.apk` as an executable). Unzip, then tap the `.apk` to install. |

Notes:

- Nothing new to sign up for: same Firebase project, same free plan, no card.
- `scripts/stage-apk.mjs` runs automatically in `deploy:hosting`: it drops any
  raw `.apk` from `dist/` (which would fail the deploy) and publishes
  `awaaz-khaata-apk.zip` instead.
- `awaaz-khata.web.app` is already an authorised Auth domain. If you later use a
  custom domain, add it under Authentication → Settings → Authorized domains.
- Every later change: `npm run build && npm run deploy:hosting` updates the
  website automatically for everyone (service worker `autoUpdate`). The APK is
  static, so for a new APK run `npm run apk` first — the download link stays the
  same and always serves the newest file.
- The Groq key ships inside the public bundle (see section 13); rotate it after
  the demo, or move the call behind a Cloud Function.

### 9.2 Full deploy (hosting + Firestore rules + indexes)

```bash
npm run build
npm i -g firebase-tools
firebase login
firebase use --add                 # choose your project
firebase deploy --only hosting
firebase deploy --only firestore:rules,firestore:indexes
```

`firebase.json` rewrites all routes to `index.html` and sets immutable caching for
hashed assets, no-cache for HTML and `sw.js`.

## 10. Install on a phone

- **Android/Chrome** — open the hosted URL → Settings → **Install app** (uses the
  captured `beforeinstallprompt` event). Chrome's ⋮ → *Install app* works too.
- **iPhone/Safari** — Settings → Install app shows **Share → Add to Home Screen**
  instructions (iOS has no install prompt API).
- The app opens standalone, caches its shell, and shows an offline banner when
  the connection drops.

### App icons

`public/icons/icon.svg` and `maskable.svg` are the sources; PNGs are generated:

```bash
npm i --no-save sharp && npm run icons && npm prune
```

### Android APK (testing build)

`android/` is a Capacitor project wrapping the same web build, so the app can be
tested as a real APK. `MainActivity` asks for the microphone permission at first
launch, which is what the in-app recorder needs inside a WebView.

```bash
npm run apk            # → apk/awaaz-khaata-debug.apk
```

The script builds the web bundle, copies it into `android/`, regenerates the
launcher icons and splash screen from the SVG logo, then runs
`gradlew assembleDebug`. It expects JDK 17 and an Android SDK with platform 35
and build-tools 35.0.0 (this machine keeps both in the git-ignored
`.android-tools/`); otherwise set `JAVA_HOME` and `ANDROID_HOME` first.

Install it with `adb install -r apk/awaaz-khaata-debug.apk`, or copy the file to
the phone and open it (allow "install unknown apps"). The APK is signed with the
Android debug key — fine for testing, but Play Store uploads need a signed
release build from Android Studio.

## 11. Demo login

```
Email:    demo@dukaan.app        ← placeholder, use the user you created
Password: (the value you set in VITE_DEMO_PASSWORD)
```

`Try Demo` signs in with those values. If they are missing, the button explains
what to configure. The demo seed (12 customers incl. **two Aslams**, 15 products,
60 back-dated entries) is visible only to that account and refuses to run on a
shop that already has customers.

## 12. Screenshots

_Add after the first hosted deploy:_ login · onboarding · dashboard · voice sheet
with confirmation card · customer ledger · reports · reminders · settings.

## 13. Security notes

- **No Gemini API key in the repo or the client.** All AI calls go through
  Firebase AI Logic; the key lives in the Firebase project.
- `.env` is git-ignored; `.env.example` documents variable names only.
- `firestore.rules` lets a signed-in user read/write **only** `shops/{their uid}`,
  validates field types on every write, blocks hard deletes (soft delete keeps
  the ledger auditable) and makes the audit log append-only.
- Every create/edit/delete/restore writes `shops/{uid}/auditLog`.
- Phone numbers are unique per shop and normalised to E.164.
- WhatsApp messages are never sent automatically; the shopkeeper presses Send.
- AI input carries only the compact context (names, nicknames, last 4 digits),
  never full phone numbers or the ledger itself.

## 14. Limitations

- Voice and AI need internet; manual entry works offline and syncs later.
- Accuracy depends on Gemini's understanding of Urdu audio and mic quality;
  the confirmation card exists precisely because it is not perfect.
- Unknown products need a price from the shopkeeper (by design — never invented).
- Multi-device conflicts use last-write-wins inside transactions (no merge UI).
- Stock can go negative; the app warns instead of blocking a real sale.
- No customer-facing app or self-service link (messages only).

## 15. Future work

- **WhatsApp Business API** for automatic receipts/reminders and delivery status.
- Punjabi, Saraiki, Sindhi and Pashto speech; on-device speech for offline voice.
- Customer self-view link ("apna hisaab dekhein") with OTP.
- Multiple staff/roles (owner, munshi) with per-user audit attribution.
- Bluetooth thermal printer for A5 receipts; barcode scanning for products.
- Smarter reminders (best time to message, payment history scoring).

## 16. Testing checklist

Automated:

```bash
npm run typecheck     # strict TS, 0 errors
npm test              # fuzzy match · phone · reply parsing · reports · fixtures
npm run build         # PWA build + service worker
```

Manual (needs a configured Firebase project):

1. Sign up → onboarding (3 slides) → dashboard loads with zeros.
2. Add a product and a customer manually; duplicate phone shows an error.
3. Add credit with 2 items → balance rises, stock drops, entry appears.
4. Delete the entry → balance and stock reverse; Undo restores it.
5. Add a payment larger than the balance → advance warning; negative balance shows "Advance".
6. Ambiguous name ("Aslam") in the voice sheet → clarification options, not a guess.
7. Full voice command → confirmation card → Save → undo toast → WhatsApp receipt.
8. Disconnect internet → banner appears, manual entry still saves, reconnects and syncs.
9. Quota/App Check error → friendly message + manual entry suggestion.
10. Reports CSV opens in Excel with Urdu readable; chart shows 30 days.
11. Install prompt on Android; iOS instructions on Safari; app opens offline.
12. Demo account → Settings → Load demo data → dashboard populated.

## 17. Project status

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Setup, PWA shell, Firebase, i18n, routing, auth, onboarding, rules | ✅ |
| 2 | Data services (transactions/audit/soft delete), customers, products | ✅ |
| 3 | Voice agent (Gemini + tools + confirmation flow) | ✅ |
| 4 | Dashboard, reports, reminders, WhatsApp, settings | ✅ |
| 5 | Install/offline, seed data, tests, README, deployment docs | ✅ |
