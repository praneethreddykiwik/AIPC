# AIPC website

A working demo of the AIPC website: free help from professionals, chapters, verified membership and the team's own workspace.
It is one Node program with a PostgreSQL database.

## Start it

You need Node 24 or later.

    npm install
    npm start

Open http://localhost:4820. The first start adds sample people, guides and questions. `/demo` lets you sign in as any of them.

| Command | What it does |
| --- | --- |
| `npm start` | Runs the site |
| `npm test` | Runs every main flow against a temporary database |
| `npm run load` | Busy-day test on a throwaway copy with its own database. Takes about a minute |
| `npm run check` | Checks the TypeScript types |
| `npm run backup` | Saves every record and file to `backups/` |
| `npm run restore -- FILE` | Puts a backup into an empty database |
| `npm run first-admin -- EMAIL "NAME"` | Makes the first admin on the real site |
| `npm run email-test -- EMAIL` | Sends one test email |
| `npm run build:map` | Packs the 3D map after a change in `client/map3d.js` |
| `npm run build:art` | Paints the pictures in `public/art` again after a change in `scripts/paint.mjs`. Takes about a minute |
| `node scripts/map-data.mjs FILE` | Remakes the map shapes from a newer Survey of India district file |
| `npm run reset` | Clears the demo data. Stop the site first |

## Where things are

- `src/pages/` has the pages: public, ask, account, team, office (and the demo pages).
- `src/access.ts` is the one list of who may do what. Every private page and button checks it.
- `src/pages/admin.ts` is the control room, and `src/pages/people.ts` has accounts, profiles, team responses and the member list. `src/pages/members.ts` has the member discussions, and `src/pages/more.ts` has professions and schemes.
- `src/assist.ts` hides private details, finds similar questions and picks a starting guide. It runs on this server and sends nothing to an outside AI service.
- `src/pages/offers.ts` is where members offer time, guides and activities. The office team reads them at `/office/offers`.
- `src/questions.ts` has the rules for a question: routing, experts, parts from other experts, review, follow-ups and late questions.
- `src/membership.ts` has applications and payments.
- `src/media.ts` checks, shrinks and stores photos. `src/site.ts` has the first version of each editable page and the search ranking.
- `src/old-members.ts` reads the old member list. `src/scan.ts` checks uploaded documents. `src/watch.ts` checks the site once a minute and sends alerts. Their pages are in `src/pages/care.ts`.
- `src/config.ts` has the fees, time limits, subjects and roles.
- `public/` has the design, the scripts and the fonts.
- `src/files.ts` keeps photos and proof documents in the database. `src/te.ts`, `src/te-more.ts`, `src/te-office.ts` and `src/i18n.ts` hold the Telugu draft, and `src/seed-te.ts` the draft Telugu guides.
- `data/` holds the built-in demo database. Never share or commit it.

## Roles and the control room

| Role | What it does |
| --- | --- |
| Admin | Runs the control room, gives every role, changes settings, pauses subjects or accounts |
| Support team | Follows every thread, writes to visitors, moves stuck questions, helps with accounts and emails |
| Office team | Guides, photos, chapters, complaints, discussions and the everyday roles |
| Chapter head | Passes on the questions of one chapter |
| Expert, second reviewer | Write answers, and check them before they are sent |
| Verification team | Checks professionals. Nobody else can open a proof document |
| Finance team | Matches payments with the bank and asks for refunds. Never sees questions |
| Leader | Sees totals only |

People without a team role: a **visitor** can read and ask. A **signed-in person** can also follow questions, show one to members, join events and ask for a role. A **verified member** can also join discussions, answer shared questions, find a mentor and send evidence. Everyone sees their own stage in My account, My access.

`/office/access` shows the full list, made from `src/access.ts`. In the demo, sign in as Nisha (admin) or Dev (support) and open `/admin`.

**First admin on the real site:** run `npm run first-admin -- EMAIL "NAME"` once, then sign in at `/signin` with that email. Every other role is given at `/office/people`. If the person has never signed in, they get an emailed invitation that lasts 14 days, and the role starts when they accept it. People can also ask for an everyday role in My access, and the office team decides.

- **Private text stays closed.** The control room shows where every thread is, but not what people wrote. Opening one needs a reason, lasts one hour, and is checked later by another admin. Keep at least two admins.
- **Strong roles** (admin, support, office, finance) come only from an admin, never from oneself, and end within a year.
- **Second sign-in step.** On the real site, control room pages also ask for a code from an authenticator app. Set it up in My account, Sign-in safety. In the demo it is optional.
- **Settings and pauses** hold the time limits, the fee and temporary stops. They work without a restart.
- **People** (`/admin/accounts`): open anyone to see their work and how fast they respond, their membership, what they did on the site, and their roles. Give or remove a role there. `/admin/responses` compares the whole team, and `/admin/members` lists every member and applicant. Only admins see these parts. Sign-in times are kept for 180 days.
- **Health and costs** (`/admin/health`) shows page errors, stuck emails, late questions and the virus scanner. Admins get one email when something goes wrong. Write the monthly costs there and set a limit in Settings.
- **Old members** (`/admin/old-members`) takes a CSV file, shows which lines are wrong, and adds the rest after an admin agrees. Nobody gets an account or email. A person who signs in with the same email confirms the membership is theirs. To renew, they must have their profession checked once.

## What the office team can do without a developer

Sign in as Kiran in the demo.

- **Guides and updates:** write guides, events and updates. A guide needs a checker's name and a next check date, and a second person must approve it before it goes live. After that date it leaves search until someone checks it.
- **Guides in another language:** choose the first guide under “Is this a translation of another guide?”. Readers can then switch between them.
- **Offers from members:** accept or refuse. An accepted guide or activity becomes a draft and still goes through the usual checks. Nobody decides about their own offer.
- **Photos and videos:** add photos to the gallery, and link to videos on other websites.
- **Site pages:** change About, the chairman's message and photo, social media links, Privacy, Terms and Accessibility. Older versions can be brought back.
- **Chapters:** add a chapter, open it or close it. It gets questions once it has a head.
- **Activity log:** see who did what and why, and whether any emails failed.
- **Events, mentors, lessons, policy topics, outside help and companies:** each has its own page under Events and network, Content or People. Lessons, outside help and policy summaries need a second person.
- **Expert approvals:** record what was checked and until when, renew, or suspend. Open questions go back to the chapter head.

## Settings

The site reads `.env` when it starts. `.env.example` explains each setting. By default the database runs inside the program.

To use Supabase:

1. In the Supabase dashboard, choose **Connect**, then **Session pooler**. Paste that string into `DATABASE_URL`.
2. Put the database password in `DATABASE_PASSWORD`.
3. Download the certificate from **Database Settings**, **SSL Configuration**. Save it as `certs/prod-ca-2021.crt`.
4. Restart the site. It makes its tables in a private schema called `aipc`.

Do not add `aipc` to the exposed schemas in Supabase's Data API settings. Demo data in the built-in database is not copied across.

## Put the real site online

1. Get a server or container host with HTTPS, a web address, and a mail service. Prefer an India region.
2. Use a new, empty schema such as `DATABASE_SCHEMA=aipc_live`. The site refuses to go live on a database with demo people.
3. Set `DEMO=off`, an `https://` `BASE_URL`, `SMTP_URL`, `EMAIL_FROM` and a new `APP_SECRET`. If a load balancer stands in front, set `TRUST_PROXY=1`.
4. Run `npm run email-test -- you@example.com`.
5. Build and run the container: `docker build -t aipc .`, then `docker run --env-file live.env -v ./certs:/app/certs:ro -p 4820:4820 aipc`. Docker keeps quotes in an env file, so write the password there without them. For a backup, run `docker run --rm --env-file live.env -v ./certs:/app/certs:ro -v ./backups:/backups aipc node src/backup.ts`.
6. Run `npm run first-admin -- name@example.com "Full Name"` once. That person sets up the second sign-in step, then gives everyone else their roles on the site.

`/health` answers 200 when the site and its database work. Point an outside monitoring service there, because a stopped site cannot send its own alert. For a second way to send alerts, set `ALERT_URL`.

For virus checks, run ClamAV next to the site and set `CLAMAV=host:3310`. While it is set but not answering, new documents are refused.

## Share the demo on Render

Only for showing the demo. Anyone with the link can sign in as any sample person, so never enter real details.

`render.yaml` in the main folder holds the settings. The free plan has 512 MB of memory. The built-in database needs more, so use Supabase with its own schema, such as `DATABASE_SCHEMA=aipc_render`. Put the text of the Supabase certificate in `DATABASE_CA`. Render sets the web address and port by itself. The free plan sleeps after 15 quiet minutes and blocks the usual email ports, so do not use it for the real site.

## Speed

Public pages remember what they read from the database for up to a minute, and signed-in details for 30 seconds. After a quiet spell, a page may show what it remembered (up to 10 minutes old) once while it fetches the latest. Every change made on the site clears this at once. A change made straight in the Supabase dashboard can take that long to show. This is one more reason to run one copy of the site.

## Keep it running

- **Every day:** run `npm run backup` and move the file to a locked, encrypted place. It holds private details. Sign-in sessions are left out.
- **Every month:** practise a restore. Set `DATABASE_SCHEMA` to a new name, run `npm run restore -- FILE`, and compare the counts it prints.
- **Every month:** run `npm audit` and `npm test`, then update. Write the cost of the database, hosting and email in Health and costs.
- **Emails failing:** the Activity log shows it. Check the mail account, then run the email test.
- **If private data may be exposed:** put the site offline, make a backup, change the database password and `APP_SECRET`, read the Activity log, and tell the person responsible for privacy at once. Changing `APP_SECRET` stops old private links and backup codes.

## Before real people use it

1. Payments are only simulated. With demo off they stay closed until a provider is connected in `src/membership.ts`.
2. Ask AIPC to approve the guides, the privacy and terms pages, the chairman's message and photo, contact details, social media links, and the logo file.
3. Ask a Telugu speaker to check `src/te.ts`, `src/te-more.ts` and `src/i18n.ts`. `src/te-office.ts` and `src/te-phase3.ts` too. Guides, news and emails show in the language they were written in. Five Telugu guides wait as drafts.
4. WhatsApp notices and DigiLocker are test versions. Connect real services before you offer them.
5. AIPC must decide how long to keep closed questions. Nothing is deleted by itself yet.
6. Connect a real ClamAV scanner. It has been tested only with a stand-in. Until then the site refuses PDFs that hold programs and redraws pictures, but it does not look for viruses.
7. The request limits are kept in memory, so run one copy of the site. The busy-day test used the built-in database on a laptop. Repeat it on the real host.
8. AIPC must approve the phase 3 rules (mentors, policy topics, outside help, company support), and replace every `[Sample]` lesson, topic and listing.
9. Ask independent experts to test security and accessibility.
