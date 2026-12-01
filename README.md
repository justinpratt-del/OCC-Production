# OCC Production board

A free stand-in for the monday.com **OCC Production** board: groups (Up next → In production → Out at supplier → On hold → Done, plus Templates), one row per style run, steps inside each style, updates, an activity log, spec PDFs, a notification bell and the same automations.

It runs on **Vercel** (free) with **Supabase** (free) for the data, logins and PDFs.

Without Supabase keys it runs in **demo mode**: it uses the real styles copied from monday, saves only in that browser, and shows a yellow DEMO badge. Demo mode is handy for trying things out, but nothing is shared between people.

---

## Set it up (about 20 minutes, all free)

### 1. Supabase: database, logins and PDFs
1. Go to **supabase.com** and sign up, then click **New project**.
   - Name it `occ-production`.
   - Pick a strong database password and save it somewhere.
   - Choose a region close to you (e.g. *South Africa* if it's listed, otherwise *West EU*).
2. When the project is ready, open **SQL Editor → New query**. Paste in all of `supabase/schema.sql` and click **Run**.
3. Open `supabase/seed.sql` and **replace the placeholder emails** (`curtis@change.me`, `clifton@change.me`, `tt@change.me`, and Justin's if needed) with each person's real email. Then paste the file into a new query and click **Run**. This loads the team, the groups, the current styles and the two templates.
4. Create the logins: go to **Authentication → Users → Add user → Create new user**.
   - Enter each person's email and a password, and tick **Auto Confirm User**.
   - Do this 4 times. The emails must match the ones in step 3.
5. Go to **Project Settings → API** and copy three values:
   - the **Project URL**,
   - the **anon public** key,
   - the **service_role** key. This one is secret; never paste it anywhere except Vercel.

### 2. GitHub
1. Create a new **private** repository called `occ-production` (leave it empty).
2. Upload this folder's contents. The easiest way is **Add file → Upload files**: drag everything in except `node_modules` and `.next`, then click Commit.

### 3. Vercel: the website
1. Go to **vercel.com** and sign up with GitHub.
2. Click **Add New → Project** and import `occ-production`.
3. Before deploying, open **Environment Variables** and add these four:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
   | `CRON_SECRET` | any long random text (e.g. mash the keyboard for 40 characters) |

4. Click **Deploy**. You'll get a link like `occ-production.vercel.app`. Share it with the team, and they sign in with the email and password you made in step 1.4.

Any later change pushed to GitHub redeploys automatically.

---

## How it works

| What | How |
|---|---|
| **Groups** | Up next, In production, Out at supplier, On hold, Done, Templates (collapsed by default). Drag a style by its ⋮⋮ handle, or use the ⋯ menu → Move to. |
| **Style columns** | Owner, Current step, On track? (Not started / Green / Amber / Red / Done), Qty, Size range, Size curve, Date to be completed, Current completion date (turns red when overdue), Blocked by, Spec sheet (PDF). |
| **Steps** | Click the ▸ arrow on a style. Each step has Owner, Status, Location, Due, Sent out, Due back and Notes. The 3/12 bubble shows steps done. |
| **Updates** | Click the speech-bubble icon on a style. The Updates tab is for meeting notes, the Steps tab is a phone-friendly list, and the Activity log records every change and who made it. |
| **New style** | Click **New style**, pick the Denim/woven or Knit template (steps and owners are copied), give it a name, and it goes into Up next. |
| **Bell** | Alerts from the automations appear here. |
| **Person filter** | Click a face to see only that person's styles and steps. |
| **Live** | Changes show up for everyone within a second or so, without refreshing. |

### Automations (same as monday)
1. **Current step** set to Pattern, Sample & fit, Cut, Sew, Finishing or Final QC → moves to **In production**.
2. **Current step** set to Out – wash, Out – buttonholes or Out – print → moves to **Out at supplier**.
3. **On track?** set to Done → moves to **Done**.
4. **On track?** set to Red → notifies Justin and Curtis.
5. **Daily:** Current completion date has passed and the style isn't Done → notifies Justin and the style's owners.
6. **Daily:** a step's Due back date has arrived and the step isn't Done → notifies TT and the step's owners to collect.
7. **Mon, Wed, Fri:** reminds Clifton to update his styles before the meeting.

Templates never move. The daily checks run at about **06:00** (Vercel cron), and the run also keeps the free Supabase project from pausing. To run them by hand, use **⚡ Automations → Run daily check now**.

### Changing things
- **Labels, colours, dropdown options and the automation step lists** live in `lib/config.ts`.
- **Automation rules** live in `lib/automations.ts`, written as plain rules.
- **The team:** edit the `members` table in Supabase (Table Editor). The `role` column decides who each automation notifies:
  - `systems`: Justin
  - `owner`: Curtis
  - `production`: Clifton
  - `driver`: TT
- **Adding someone:** add a row to `members` and create their login (Authentication → Add user).
- **Spec sheets** from monday don't carry over (they were behind monday's login). Re-upload each PDF in the Spec sheet column.

### Free plan limits (Supabase)
- **Data:** 500 MB database. This board uses a few MB.
- **Files:** 1 GB of files, max 50 MB each. That's roughly 500–2,000 spec PDFs.
- **Pausing:** a free project pauses after a week with no activity. The daily check prevents this.

### Running it on a computer (optional)
```bash
npm install
cp .env.example .env.local   # fill in the keys, or leave them empty for demo mode
npm run dev                  # open http://localhost:3000
```
