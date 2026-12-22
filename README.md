# ZoroxGojo

A two-person daily fitness tracker and weekly head-to-head competition built with Next.js App Router, Tailwind CSS v4, Framer Motion, and Supabase.

- **Public read-only arena**: Anyone with the link can view `/`, `/challenges`, `/progress`, and `/weeks` with zero sign-in.
- **PIN-gated logging**: Only the two friends (`a` and `b`) can log or edit metrics and workouts using a secret PIN (`crypto.timingSafeEqual` + 30-day `httpOnly` HS256 JWT cookie + 5-attempt / 15-min IP lockout).
- **Workout challenges**: One player challenges the other to a timed workout prescription. Both race to complete every set; the server decides the winner. Winner gets **+10 challenge bonus points** in that Karachi week.
- **Realtime + push**: In-app realtime updates via Supabase Realtime, plus optional Web Push (VAPID) for background notifications.
- **Timezone & weekly rules**: All dates and weekly rollovers use `Asia/Karachi` (UTC+5, no DST). Weeks run **Monday 00:00** to **Sunday 23:59** Karachi time.

App shell: bottom tab bar on mobile (Home, Challenges, Progress, Weeks), segmented top nav on desktop (max width 720px). Settings open as a sheet from the avatar on Home.

---

## Scoring Rules

Daily points per person (max **29 pts/day**):
- **Workout**: 1 pt per 10 minutes (sum of that day's workouts), max **10 pts**
- **Steps**: 1 pt per 1,000 steps, max **10 pts**
- **Water**: 1 pt per 0.5 L, max **6 pts**
- **Sleep**: **3 pts** if between `7` and `9` hours inclusive, otherwise `0`

Weekly total = sum of daily points + **5 bonus points** if logged on all 7 days of that week + **10 challenge bonus points** per challenge won that week (see `CHALLENGE_WIN_POINTS` in `lib/scoring-config.ts`). Ties are broken by more logged days, otherwise **Draw**.

---

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and click **New project**.
2. Choose a project name, database password, and region (e.g., `ap-south-1` Mumbai or `ap-southeast-1` Singapore for low latency to Karachi).
3. Wait for the database to finish provisioning.

## 2. Run the migrations in order

1. Open [supabase/schema.sql](supabase/schema.sql) and edit your friend's name on the second `INSERT` row (`'b', 'Friend', ...`).
2. In your Supabase dashboard, go to **SQL Editor → New query**.
3. Paste the entire contents of `supabase/schema.sql` and click **Run**.
   - This creates `profiles`, `daily_logs`, `workouts`, `pin_attempts`, indexes, `updated_at` triggers, read-only RLS policies, and adds `daily_logs` + `workouts` to the `supabase_realtime` publication.
4. **Then** run [supabase/002_challenges.sql](supabase/002_challenges.sql) in a new query. It is idempotent and safe to re-run.
   - This creates `challenges`, `challenge_exercises`, `challenge_progress`, `notifications`, `push_subscriptions`, the plpgsql RPC functions (`create_challenge`, `respond_to_challenge`, `cancel_challenge`, `complete_set`, `undo_set`, `resolve_expired_challenges`), RLS policies, realtime publication entries, and the `profiles.notify_activity` column plus updated player colors.

## 3. Copy Your Supabase Keys

In Supabase: go to **Project Settings → API** (or **API Keys**):
- Copy **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
- Copy **anon / public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Copy **service_role** secret key → `SUPABASE_SERVICE_ROLE_KEY` (keep this server-only; never expose it in `NEXT_PUBLIC_*`)

## 4. Set Environment Variables Locally (Windows 11)

1. Copy `.env.example` to `.env.local`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Generate a random 32+ character `SESSION_SECRET`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Fill in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` (at least 32 chars)
   - `PIN_A` (at least 6 numeric digits, e.g. `482910`)
   - `PIN_B` (at least 6 numeric digits, different from `PIN_A`)

### Optional: Web Push (VAPID)

Background push notifications are optional. If the VAPID variables are missing the app still works — in-app realtime notifications keep functioning and push controls are hidden.

```powershell
npx web-push generate-vapid-keys
```

Then set in `.env.local` (and Vercel):
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — the public key
- `VAPID_PRIVATE_KEY` — the private key (server-only)
- `VAPID_SUBJECT` — a `mailto:` address, e.g. `mailto:you@example.com`

### iPhone install steps (for push notifications)

Web Push on iPhone requires the app to be installed to the Home Screen:

1. Open the site in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Open ZoroxGojo from the Home Screen icon.
4. Sign in, open **Settings**, and tap **Enable notifications**.

The app detects standalone mode automatically and shows these instructions when needed.

## 5. Run Locally & Seed Demo Data

```powershell
npm install
npm run seed:demo   # Optional: inserts 3 weeks of demo data (refuses to run if NODE_ENV=production)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Verification commands (all Windows-compatible):
```powershell
npm run lint
npx tsc --noEmit
npm run test
npm run build
```

## 6. Deploy to Vercel

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. In **Environment Variables**, add all variables from `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `PIN_A`, `PIN_B`, plus the optional `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
4. Click **Deploy**.

## 7. QA the challenge flow against a live database

`scripts/qa-challenges.mjs` exercises the full challenge lifecycle through the real API routes (create, accept, reject, cancel, complete sets, early-tap rejection, undo, simultaneous completion, expiry, nudge rate limit, and auth checks). It reads credentials from environment variables and exits with a clear message if they are missing — it never mocks Supabase.

```powershell
$env:QA_BASE_URL="http://localhost:3000"   # or your deployed URL
$env:PIN_A="..."; $env:PIN_B="..."
npm run qa:challenges
```

## 8. Changing the Friend's Name

You can update `display_name` anytime in Supabase **Table Editor → `profiles`** (row `id = 'b'`), or via SQL Editor:
```sql
update public.profiles
set display_name = 'Hamza'
where id = 'b';
```

## 9. Changing PINs

1. Locally: update `PIN_A` or `PIN_B` in `.env.local` and restart the dev server.
2. On Vercel: go to **Project → Settings → Environment Variables**, edit `PIN_A` or `PIN_B`, and trigger a **Redeploy** so the new PIN takes effect.
   - Note: PINs must be at least 6 numeric digits and `PIN_A` must differ from `PIN_B`, otherwise startup validation will fail with a clear error.

## 10. Adding a Custom Domain on Vercel

1. In your Vercel project, open **Settings → Domains**.
2. Enter your domain (e.g., `fitness.yourdomain.com`) and click **Add**.
3. Follow the DNS instructions shown by Vercel (typically a `CNAME` record pointing to `cname.vercel-dns.com` or an `A` record for an apex domain).
4. Once DNS propagates, Vercel automatically provisions HTTPS certificates. Set `NEXT_PUBLIC_SITE_URL` to your custom domain so `metadataBase` in `app/layout.tsx` resolves Open Graph URLs correctly (it defaults to `https://zoroxgojo.vercel.app`).
