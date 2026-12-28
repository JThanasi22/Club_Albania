# Club Albania Manager

Club Albania Manager is an admin web application for the Club Albania volleyball club. Staff sign in, choose a season (1 September to 30 June), and manage players, practice attendance, contract payments, Google Form registrations, team formations, and match results from one portal. The interface is in Albanian.

<!--
## Screenshots

Add screenshots of the login screen, season picker, dashboard, players, attendance, teams, and registrations views here.
-->

## Features

### Access and seasons

- Admin login with username and password. Passwords are stored with bcrypt. A successful login sets an HTTP-only `admin-session` cookie.
- After login, the admin picks a season. Season options are built from attendance dates, match dates, registration dates, invoice months, and payment-history dates, plus the current season.
- The selected season is stored in an HTTP-only `admin-season` cookie and scopes dashboard figures, payments, attendance, registrations, and matches.
- `POST /api/auth/seed` creates the first admin account when the `Admin` collection is empty.

### Players

- Create, view, edit, and delete players with name, email, phone, optional personal ID number, jersey number, photo, join date, date of birth, contract end date, active flag, age-group team, and practice schedule group (`orari`).
- Age groups are U20, U18, U16, U14, U12, and U10. When a team is left automatic, the app assigns the group from date of birth and updates it as the season changes. A team set by hand stays in place.
- Schedule groups are Orari 1, 2A, and 2B. Players without a schedule group stay off attendance rosters.
- Personal ID numbers are unique when set, using a MongoDB partial unique index.
- Player photos upload to Cloudinary (JPEG, PNG, GIF, or WebP, up to 5 MB) and are stored as Cloudinary URLs.
- The player list supports search by name, plus filters for status, team, and payment balance.

### Practice attendance

- Attendance sessions are recorded per schedule group (Orari 1, 2A, or 2B) and calendar date in the Europe/Tirane time zone.
- A session stores present/absent records for the active players in that group. Existing sessions can be opened, updated, or deleted.
- Each session can be downloaded as a PDF with the club logo, stamp, and attendance table.
- Each player profile shows a season summary of practices attended and missed, including a chart of missed-practice share.

### Payments

- Each player has a contract total (`totalPayment`) and a dated payment history. The portal adds, edits, and deletes history entries and shows amount paid and remaining balance for the selected season.
- A separate invoice API stores monthly and installment `Payment` rows with due dates, status (`paid`, `pending`, `overdue`), and plan metadata. `POST /api/payments/generate-due` creates the next monthly invoice for an active plan when the due day has arrived and that month is still missing.
- Player payment summary PDFs include profile details, photo, payment history for the selected season, club logo, and stamp.
- After the contract end date, a final report PDF adds the same payment summary plus the player's practice attendance for the season.
- WhatsApp actions open `wa.me` links with a prepared message. Payment reminders include the remaining balance. A broadcast flow opens WhatsApp for each player who has a usable phone number, one recipient at a time.

### Registrations

- A Google Apps Script in `scripts/google-form-registrations.gs` forwards Google Form responses to `POST /api/registrations/webhook`.
- The webhook checks `REGISTRATIONS_WEBHOOK_SECRET` (Bearer token or `x-webhook-secret`), ignores duplicate Google response IDs, and can upload a submitted photo to Cloudinary.
- The registrations tab lists submissions for the selected season, refreshes on an interval, and lets an admin search, delete, or convert a registration into a player.

### Teams and matches

- The teams tab groups players by age-group team and opens formation and match views for each team.
- A formation stores each player's position and whether the player is in the squad.
- Matches store date, opponent, venue, home or away, set scores (up to five sets), and notes. Set points must have a winner in each set.
- A match result graphic is rendered with Cloudinary overlays on 3-set or 5-set templates.
- The dashboard includes a season calendar of matches, with a team filter.

### Dashboard, export, and assistant

- Dashboard cards show active and inactive player counts, expected contract totals, collected amounts, collection rate, recent payments, players with a remaining balance, and the match calendar.
- `GET /api/export/players-csv` returns a CSV of players with profile fields, season payment totals, remaining balance, and invoice row counts. The request requires an admin session.
- An admin assistant chat uses Google Gemini with server-side tools. It can read dashboard stats, list players, load one player, query invoices, and attach download links for a payment PDF or the players CSV. Replies are instructed to stay in Albanian and to use the selected season. If the configured model returns 429, 404, or 503, the server tries the next model in a fallback list.

### Other portal details

- Light and dark theme toggle.
- Albanian copy lives in `src/lang/*`. The running UI loads the `sq` locale.

## Tech stack

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4 and shadcn/ui (Radix UI)
- Prisma 6 with MongoDB
- bcryptjs for password hashing
- Cloudinary and next-cloudinary for player photos and match graphics
- pdf-lib, `@pdf-lib/fontkit`, DejaVu fonts, and Sharp for PDF generation
- Google Generative AI (`@google/generative-ai`) for the admin assistant
- Zod for request validation on selected routes
- date-fns, Recharts, Framer Motion, Lucide icons, Sonner toasts

## Architecture

The browser talks to a single Next.js app. Route handlers use Prisma to read and write MongoDB. Cloudinary stores photos and composes match graphics. Gemini runs only on the server.

```mermaid
flowchart LR
  Admin[Admin browser] --> UI[Next.js UI]
  UI --> API[App Router API]
  Form[Google Form Apps Script] -->|webhook secret| API
  API --> DB[(MongoDB via Prisma)]
  API --> Cloudinary[Cloudinary]
  API --> Gemini[Google Gemini]
  API --> PDF[PDF routes]
```

Request protection:

- Middleware requires a parseable `admin-session` cookie for `/api/players`, `/api/payments`, `/api/stats`, `/api/upload`, `/api/attendance`, and `/api/registrations`.
- `/api/registrations/webhook` authenticates with the shared webhook secret.
- `/api/auth/season`, `/api/admin-chat`, and `/api/export/players-csv` check the admin session in the route handler.
- `/api/teams/*` serves formation and match data for the portal.

## Data model

Prisma models in `prisma/schema.prisma` (MongoDB):

| Model | Role |
| --- | --- |
| `Player` | Profile, team, schedule group, photo URL, contract total, payment history JSON, payments relation |
| `Payment` | Invoice rows for a player: month, year, amount, status, plan and installment fields |
| `Admin` | Username, password hash, optional display name |
| `TeamFormation` | One formation document per team name, with slot JSON |
| `TeamMatch` | Match date, opponent, venue, home flag, set scores, notes |
| `PracticeAttendance` | One session per team key and date key, with attendance records JSON |
| `Registration` | Google Form inbox row, optional link to the player created from it |

`Player` deletes cascade to related `Payment` rows.

## Getting started

Requirements: Node.js, a MongoDB deployment, and the environment variables below. Bun is used by the deployment scripts in `.zscripts/`. npm also works with the same `package.json` scripts.

1. Install dependencies.

```bash
bun install
```

2. Copy `.env.example` to `.env` and set values. Names only:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Prisma connection string. The schema provider is MongoDB, so this value must be a MongoDB URI. |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for server-side uploads. |
| `CLOUDINARY_API_KEY` | Cloudinary API key for server-side uploads. |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret for server-side uploads. |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name used in the browser for match result graphics. |
| `GOOGLE_API_KEY` | Google Gemini API key for the admin assistant. Server-side only. |
| `REGISTRATIONS_WEBHOOK_SECRET` | Shared secret that the Google Apps Script sends to the registrations webhook. |
| `GEMINI_MODEL` | Optional Gemini model name. The default is `gemini-2.5-flash`. |

`src/lib/db.ts` uses `DATABASE_URL` when it starts with `mongo`. Otherwise it uses `MONGODB_URL`.

3. Generate the Prisma client and push the schema.

```bash
bun run db:generate
bun run db:push
```

4. Start the development server. The `dev` script listens on port 4000.

```bash
bun run dev
```

5. Create the first admin if needed by sending `POST /api/auth/seed`, then sign in on the home page.

Other scripts in `package.json`:

| Script | Command |
| --- | --- |
| `build` | `prisma generate && next build` |
| `start` | Runs the Next.js standalone server |
| `lint` | ESLint |
| `db:generate` | `prisma generate` |
| `db:push` | `prisma db push` |
| `db:migrate` | `prisma migrate dev` |
| `db:reset` | `prisma migrate reset` |

Schema sync for this repository uses `db:push` against `prisma/schema.prisma`.

### Google Form webhook

1. Set `REGISTRATIONS_WEBHOOK_SECRET` in the app environment.
2. In the Apps Script project, set Script Properties `WEBHOOK_URL` and `WEBHOOK_SECRET`.
3. Install an `onFormSubmit` trigger for `onFormSubmit`. `backfillAllResponses` sends existing responses.

## Deployment notes

- `next.config.ts` sets `output: "standalone"` and traces DejaVu fonts for the payment and attendance PDF routes.
- `Caddyfile` listens on port 81. Requests with an `XTransformPort` query value are proxied to that local port. Other requests are proxied to `localhost:3000`.
- `.zscripts/build.sh` installs dependencies with Bun, runs `bun run build`, copies the standalone output, public assets, and `Caddyfile`, and can run `db:push` when a `db/` directory is present.
- `.zscripts/start.sh` starts the Next.js server, optional mini-services, and Caddy.
- The `dev` script uses port 4000. The Caddyfile default upstream is port 3000, which matches a production process that sets `PORT` accordingly.

## Project structure

```
prisma/schema.prisma          MongoDB data model
scripts/google-form-registrations.gs
src/app/page.tsx              Admin portal UI
src/app/api/                  Route handlers
src/components/               Portal components and shadcn/ui
src/lang/                     Albanian and English UI strings
src/lib/                      Database, auth cookies, PDFs, seasons, assistant tools
src/middleware.ts             Session cookie checks for selected APIs
public/                       Club logo and stamp used by the UI and PDFs
Caddyfile                     Reverse proxy for the packaged deployment
.zscripts/                    Build and start scripts for that deployment
```

## Language

The portal UI, API error messages, PDFs, WhatsApp reminder text, and assistant replies are in Albanian. This README is in English for readers who review the repository.
