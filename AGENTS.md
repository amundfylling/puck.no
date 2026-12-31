# puck.no — NBHF website rebuild

Rebuild of https://www.puck.no/ (Wix) as a static Astro site for Norges
Bordhockeyforbund (NBHF, the Norwegian table hockey federation). Content is
bilingual: Norwegian (default, at `/...`) and English (at `/en/...`).

## Status

- **Phase 1 (done):** content & media migration from the live Wix site.
  Markdown content, structured data, and all media assets are in the repo.
- **Phase 2 (done):** Astro static site — layouts, routing, SEO, RSS,
  media pipeline. Redirects in `public/_redirects`.
- **Phase 3 (done):** tournament registration — Cloudflare Pages Functions
  in `functions/` + D1 (`migrations/`, seed via `scripts/seed-d1.mjs`),
  Turnstile-protected form on upcoming tournament pages, CSV admin export.
  Remaining launch steps (real `database_id`, real Turnstile keys,
  Cloudflare Access policy) are Phase 5 — see README.md.
- **Phase 4 (done):** Sveltia CMS at `/admin/cms/` (`public/admin/cms/index.html` +
  `config.yml`, GitHub backend, Norwegian UI). Board members edit news,
  tournaments, pages, timers and årsmøte PDFs in the browser — see
  `REDIGERING.md` (Norwegian guide). Auth runs through a sveltia-cms-auth
  Cloudflare Worker (GitHub OAuth) — deployment is Phase 5 (LAUNCH.md).
  CMS saves commit directly to `main` (publish_mode: simple); developers
  still use pull requests.
- **Phase 4b (done):** custom admin portal at `/admin/` — dashboard with
  live registration data (`AdminLayout.astro`, sidebar shell, dark mode,
  Norwegian UI). Sveltia CMS moved to `/admin/cms/`; the portal links there.
  Mobile: below `lg` a bottom tab bar (incl. CMS) replaces the sidebar for
  daily use; below `md` the dashboard and registration tables render as
  stacked cards (same DOM, CSS only) and the registration editor is a
  full-screen sheet. `/admin/manifest.webmanifest` gives a home-screen icon
  (`display: browser`, so Access and GitHub OAuth keep working).
- **Phase 5 (docs done, launch pending):** `LAUNCH.md` is the full
  Norwegian runbook — deploy to the free `puck-no.pages.dev` domain first,
  verify everything, then cut `puck.no` over. Repo niceties: MIT `LICENSE`,
  Dependabot, PR previews. The one-off Wix migration scripts (scraper,
  manifest, `restore-originals.mjs`) were removed after launch; recover them
  from git history if ever needed.

## Toolchain

- Astro 7 (static output) + TypeScript (strict) + Tailwind CSS 4 (via
  `@tailwindcss/vite`). zod schemas come from `astro/zod`.
- **Node ≥ 22.12 required** (Astro 7). On this machine Node 20 is the
  default — use the nvm Node 24:
  `export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"`.
- Commands:
  - `npm run dev` — dev server
  - `npm run build` — runs `prebuild` (image optimizer) then `astro build`
  - `npm run preview` — serve the production build
  - `npm run check` — `astro check` (must stay 0 errors / 0 warnings)
  - `npm run check-links` — crawls `dist/` and fails on any broken internal
    link (honours `public/_redirects` sources; run after a build)
  - `npm run search-console` — Google Search Console setup and reports via
    `GOOGLE_SERVICE_ACCOUNT_JSON` (LAUNCH.md B4); never commit the key or a report

## Repository structure

```
src/
  content.config.ts      # content collections (glob loader, zod schemas,
                         # path-based ids: "index", "en/index", ...)
  content/
    pages/               # static pages, Norwegian (index.md = front page)
      en/                # static pages, English
    posts/               # blog posts, Norwegian
      en/                # blog posts, English
    tournaments/         # tournament pages, Norwegian (Norwegian slugs; body
                         # text is intentionally verbatim, often English)
      en/                # tournament pages, English (`lang: "en"` frontmatter)
    tricks/              # bilingual JSON records for the combination catalogue;
                         # one validated file and shared slug per combination
  data/                  # structured JSON (unchanged from Phase 1, see below)
  layouts/BaseLayout.astro  # <head> (SEO/OG/hreflang/JSON-LD), header, footer
  layouts/AdminLayout.astro # admin portal shell: sidebar, dark-mode toggle,
                            # noindex (dark variant: @custom-variant in global.css)
  components/            # Header, Footer, HomePage, BlogIndex, PostCard,
                         # PostArticle, TournamentList, TournamentCard,
                         # AudioPlayer (vanilla-JS island), GalleryGrid
                         # (lightbox island), Arsmoter, RegistrationForm
                         # (live form -> /api/registrations), ParticipantList
                         # (hydrates from the API), CloudflareAnalytics,
                         # admin/StatCard
  lib/                   # i18n.ts (nav + UI strings + page/post mirrors),
                         # dates.ts (Norwegian date parsing), content.ts
                         # (collection helpers, tournament status), seo.ts
                         # (seo.json lookup), rss.ts, timere.ts, galleries.ts
  pages/                 # routes — see "Routing" below (+ the admin portal
                         # under /admin/: dashboard index.astro + pameldinger.astro)
  styles/global.css      # Tailwind import, @theme tokens (brand red/navy),
                         # font pairing (Bricolage Grotesque display + Geist
                         # body, self-hosted via @fontsource-variable/* imported
                         # in BaseLayout), .rich-text
                         # styles for rendered markdown, hub/board/card styles
functions/               # Cloudflare Pages Functions (TypeScript):
  _middleware.ts                    # serves /404.html (no) or /en/404/ (en)
                                    # with a real 404 status on misses
  api/registrations.ts            # POST register player/team (Turnstile)
  api/tournaments/[slug]/players.ts  # GET public participant list
  api/admin/registrations.ts      # POST/PATCH/DELETE admin-managed entries
  api/admin/registrations.csv.ts  # GET full CSV export (Access-protected)
  api/admin/overview.json.ts      # GET dashboard data: counts, flags, recent
  api/admin/registrations.json.ts # GET full rows for the protected portal
  api/admin/registration-open.ts  # POST open/close registration — commits
                                  # frontmatter via GitHub API (GITHUB_TOKEN)
  api/awards/status.ts            # GET Puck Awards open state + COUNT per
                                  # category (never names) + fill-time ticket
  api/awards/nominations.ts       # POST nomination (honeypot, ticket, per-IP limit)
  api/awards/admin/*              # password-protected (AWARDS_ADMIN_PASSWORD,
                                  # NOT Cloudflare Access): session, results,
                                  # nominations.csv, settings (open switch)
  api/unsubscribe.ts              # GET/POST opt-out of tournament reminder
                                  # emails (sent by mcp-remote's daily cron)
migrations/              # ordered D1 schema migrations (apply all pending)
wrangler.toml            # real production D1 binding (ID is public, not secret)
.dev.vars.example        # local env template (Cloudflare TEST keys are safe)
scripts/
  fetch-ranking.mjs      # prebuild step 1: ITHF ranking -> src/data/ranking.json
                         # (committed fallback) + public/ranking.json (served)
  optimize-media.mjs     # prebuild step 2: image pipeline (see "Media pipeline")
  check-links.mjs        # dist link checker
  search-console.mjs     # Google Search Console setup and reports
  seed-d1.mjs            # "participants export wix.csv" (git-ignored) -> seed SQL
                         # + regenerates registrations-snapshot.json (public fields)
media-originals/         # ORIGINAL images (git-ignored, local disk only)
  images/  galleries/
media-uploads/           # committed CMS/MCP image sources for cloud builds
  images/
public/
  media/images|galleries # web-optimized variants (generated by prebuild,
                         # committed; the om-oss board photos also get 400px
                         # .avif/.webp variants for the <picture> markup in
                         # om-oss.md — see EXTRA_VARIANTS in optimize-media.mjs)
  media/audio|pdf        # originals (small enough, kept as-is)
  _redirects             # Cloudflare Pages 301s
  _headers               # security headers (CSP/HSTS/...) + removes the Pages
                         # default ACAO:* 
  robots.txt  favicon.svg  favicon.png
src/assets/images/       # sources for Astro's <Image>/<Picture>/getImage
                         # pipeline (hero.png — front-page hero + og:image),
                         # committed so CI builds can resolve the imports
migration/raw/           # git-ignored local exports (registration CSVs from mcp/)
mcp/                     # puck-no-admin MCP server (local stdio admin tools
                         # for tournaments/registrations/content — see
                         # mcp/README.md; own package.json, `npm test` in mcp/)
mcp-remote/              # puck-no-mcp-remote Worker (same tools over HTTP +
                         # OAuth for phone access — see mcp-remote/README.md;
                         # D1 binding + GitHub PAT, `npm test` in mcp-remote/)
dist/                    # build output (git-ignored)
```

`src/data/` (unchanged from Phase 1): `timers.json`, `galleries.json`,
`documents.json`, `registrations-snapshot.json`, `seo.json`,
`kvalifisering-vm27.json`.

## Routing

- Norwegian at root, English mirror under `/en/` (gallery detail pages
  exist only in Norwegian).
- `/services-1` was renamed to `/spill-bordhockey` (301 in `_redirects`,
  `renamedPages` in `src/lib/i18n.ts` maps the slug).
- Blog: `/blog` + `/blog/<n>` (10 posts/page), `/blog/categories/<cat>`.
- Tournaments: `/turneringer` index + `/turneringer/<slug>`. Status
  (upcoming/past) is **computed from the date vs build date** in
  `lib/content.ts` (strict: only today-or-later dates are upcoming).
- Combinations: `/lær-bordhockey-kombinasjoner` and its English mirror are
  searchable indexes backed by `content/tricks/`; detail pages are generated
  at `/kombinasjoner/<slug>` and `/en/combinations/<slug>`.
- RSS: `/blog-feed.xml` and `/en/blog-feed.xml` (exact old paths).
- Nordic characters in slugs stay decoded (`/lær-bordhockey`,
  `/turneringer/jæren-open-2025`).
- All page URLs use the trailing-slash form (`trailingSlash: 'always'`) —
  Cloudflare Pages 308s the slash-less form. Canonicals, hreflang, sitemap,
  nav, cards and markdown links (via the `trailingSlashLinks` hast plugin in
  `astro.config.mjs`) are all normalized; old-URL prefixes that are
  `_redirects` sources (`/members-area`, `/event-details`) keep their form.
- Security headers live in `public/_headers` (HSTS, CSP, nosniff,
  frame-ancestors, and removal of the Pages-default
  `Access-Control-Allow-Origin: *`). Pages _headers rules COMBINE across
  matching paths (two `Content-Security-Policy` values would both be
  enforced), so per-path exceptions must first unset the pervasive header
  with `! Header-Name` — see the `/admin/*` block (portal: strict CSP plus
  'unsafe-inline' script-src for the inline theme script) and the
  `/admin/cms/*` block (most specific, replaces it with the relaxed CSP for
  Sveltia CMS: unpkg bundle, api.github.com,
  githubstatus.com, the OAuth worker, Fontsource fonts via cdn.jsdelivr.net). If you enable Web Analytics
  (`CloudflareAnalytics.astro`), extend the CSP with
  `https://static.cloudflareinsights.com` in script-src/connect-src.
- SEO: per-page `<title>`/meta description from `src/data/seo.json`
  (fallback: frontmatter), canonical, OG, hreflang no/en pairs
  (x-default → no), `@astrojs/sitemap`, JSON-LD SportsEvent on tournament
  pages, BlogPosting on news posts and WebSite + SportsOrganization on the
  front page (`lib/structured-data.ts`). Tournament titles and descriptions
  are generated from the frontmatter in `lib/tournament-seo.ts`. On
  `/turneringer/` and `/bilder/` the page `description` is also the visible
  lead.
- Redirects: `public/_redirects` also maps the old Joomla, Puckwiki and
  guestbook addresses to their current pages. Keep exact rules above the `*`
  rules; Pages allows only 100 rules after the first `*` rule.
- Analytics: `CloudflareAnalytics.astro` renders only when
  `PUBLIC_CLOUDFLARE_ANALYTICS_TOKEN` is set.

## Media pipeline

Originals live in `media-originals/` — GIT-IGNORED, kept only on local disk
(3.9 GB is too large for GitHub; purged from git history before the first
push). They are the safety master copies; `public/media/` (committed, web
variants) is what the site actually serves. `npm run prebuild`
(`scripts/optimize-media.mjs`, sharp) generates web variants into
`public/media/` at the **same relative paths** the markdown references:
max 1600 px wide, jpeg/webp q80, png palette q80; galleries additionally
get 600 px `thumbs/` for the grid. Idempotent (skips up-to-date outputs;
`FORCE=1` regenerates). Never move originals back into `public/`, and never
commit `media-originals/`. On a fresh clone without originals, prebuild
keeps the committed web variants and also optimizes committed CMS/MCP sources
from `media-uploads/images/`. New editor uploads must go there so Cloudflare
can see them; duplicate relative paths across the two source roots fail builds.

## Rules

- No secrets in git. `.dev.vars`, `.env` and `migration/raw/` are git-ignored
  (`.dev.vars.example` holds only Cloudflare's public TEST keys).
- All changes to `main` go through pull requests. Never push directly.
- Backend (`functions/`): parameterised D1 queries only, strict server-side
  validation, Norwegian error messages, never expose email/phone publicly.
  Player identity comes from the ITHF world ranking (`playerId`); client-sent
  club/country/world_ranking/ranking_points/ranking_value are ignored. The
  separate ITHF `Player_Value` is the input to the WR 2020 placement-points
  calculator; it is not the player's total ranking points. Duplicates are
  rejected per tournament:
  ranked players on `player_id` and unranked individuals on `lower(email)`
  (partial unique indexes, `migrations/0002_player_id.sql` +
  `0003_team_player_ids.sql`); teams are deduplicated atomically inside the
  INSERT itself (`WHERE NOT EXISTS`) — ranked teams on any of their ranking
  ids, structured unranked roster names and the lowercased team display name.
  Duplicate contact emails ARE allowed for teams (contact info is stored per
  team). Tournament slugs + team rules:
  `functions/lib/tournament-config.json` (GENERATED by
  `scripts/gen-tournament-config.mjs` in prebuild from tournament
  frontmatter — never edit by hand).
- PII: `participants export wix.csv` (real Wix emails/phones) is git-ignored
  and must NEVER be committed. Derived files with emails/phones stay local;
  `src/data/registrations-snapshot.json` holds public fields only.
- Content lives in `src/content/` as Markdown with YAML frontmatter.
  Body text was migrated **verbatim** from the live site — do not rewrite,
  summarise, or translate it when editing structure. Norwegian stays
  Norwegian, English stays English.
- Media files are referenced from content as absolute paths (`/media/...`).
- Slugs keep decoded Nordic characters (e.g. `jæren-open-2025`,
  `lær-bordhockey`). Wix percent-encodes them in URLs; we decode for paths.

## Frontmatter conventions

- Pages: `title`, `slug`, `lang` (`no`|`en`), `description` (meta
  description), `seoTitle` (original `<title>`), `menuOrder` (from the old
  site nav; front page is `0`; `null` = not in nav).
- Posts: `title`, `slug`, `lang`, `author`, `pubDate` (ISO), `categories` (array),
  `cover` (local path), `description` (excerpt).
- Tournaments: `name`, `slug`, `date`, `location`, `prices`,
  `playingSystem`, `status` (`upcoming`|`past` — display status is computed
  at build time, see Routing), `registrationOpen` (default `true`; `false`
  hides the form and makes the API reject new registrations — carried to
  the API via `tournament-config.json`), `playersPerTeam` (null = individual;
  otherwise the number of highest-rated roster members included in team
  seeding), `maxSubstitutes` (default `0`), and `registrationQuestions`
  (bilingual single-choice questions with bilingual options and a required
  flag; answers are admin-only). `rankingLevel` is optional and accepts
  `1-world`, `1-continental`, `2`–`6` or `10`. It enables the bilingual public
  WR 2020 placement-points table, calculated from the current entrant count
  and live ITHF `Player_Value` values. Fewer than four entrants and level 10
  receive zero points; at levels 1–6 the winner gets a 10-point bonus. Team
  rosters may mix ranked and unranked players; unranked players count as zero,
  and contact info is stored once per team. The participant list is rendered from
  `src/data/registrations-snapshot.json` — do NOT re-add it to the Markdown
  body (the Wix duplicate table + registration widget markup was removed in
  Phase 2).

## Puck Awards

`/puck-awards/` (+ `/en/puck-awards/`) replaces the old Google Form. Year,
deadline (`nominationsClose`, inclusive, Oslo time), the default open flag and
the category texts (verbatim from the form) live in `src/data/puck-awards.json`;
past winners (from Puckwiki) in `src/data/puck-awards-hall-of-fame.json`.
Nominations go to D1 (`migrations/0009_award_nominations.sql`) and are never
shown publicly: the public page only gets a count per category. The results
page `/puck-awards/resultater/` (noindex, not in the sitemap) logs in with the
`AWARDS_ADMIN_PASSWORD` secret, shows tallies, exports CSV and flips the
open/closed switch (stored in `award_settings`, effective immediately; the
deadline still closes it). Spam protection is deliberately light: honeypot
field, an HMAC-signed ticket enforcing a 4 s minimum fill time, and generous
per-IP limits (`RATE_LIMITS` in `functions/lib/puck-awards.ts`) so a whole
banquet hall on one wifi gets through. For a new year: bump `year`,
`nominationsClose` and `eventSlug`, and add last year's winners to the
hall-of-fame file.

## How to add a news post

Create `src/content/posts/<slug>.md` (and optionally
`src/content/posts/en/<slug>.md` for the English version) with the post
frontmatter above. Put a new committed cover source in `media-uploads/images/` and
reference it as `/media/images/<file>` — the prebuild optimizer produces
the web variant automatically. If the post is a translation of another
post, add the slug pair to `postMirrorsNoToEn` in `src/lib/i18n.ts` (used
for hreflang + the language switcher).

## How to add a tournament

Create `src/content/tournaments/<slug>.md` with the tournament frontmatter
above; status is computed from `date` at build time. Body: description,
playing system, prices, `# Tidsskjema` schedule. Also create the English
mirror `src/content/tournaments/en/<slug>.md` (`lang: "en"`, same `slug` and
`date`; translated body with a `# Schedule` heading) — it renders at
`/en/turneringer/<slug>` and supplies the English name on `/en/turneringer`
and the English home page. For a team tournament set `playersPerTeam` and
`maxSubstitutes` (e.g. `2`/`0` for Duo-NM); leave `playersPerTeam` null for an
individual tournament. Configure custom questions on the Norwegian source;
the English route reads its bilingual question data. Set `rankingLevel` when
the tournament should publish calculated ITHF points for every placement; the
CMS exposes the valid levels as a select field. Participant lists flow from
registrations (Wix export / live D1): `scripts/seed-d1.mjs` regenerates
`src/data/registrations-snapshot.json` (public fields only) for the static
build; the page hydrates live from the API. The slug + team rules reach the
API automatically via `scripts/gen-tournament-config.mjs` (prebuild — reads
only the top-level Norwegian files);
add the tournament's Wix name to `TOURNAMENT_MAP` in
`scripts/seed-d1.mjs` when seeding from an export. Upcoming tournaments get
the live registration form (`RegistrationForm.astro`).

## How to add an image / gallery photo

Put a new committed image source in `media-uploads/images/` (or, for the
local historical archive, `media-originals/images/`) and reference it as
`/media/images/<file>`. Gallery masters remain in
`media-originals/galleries/<slug>/`; register each file in
`src/data/galleries.json` and reference it as
`/media/galleries/<slug>/<file>`. Then run `npm run build` — the optimizer
emits the web variants.

## How to add a combination illustration

Use the repo-local `create-table-hockey-illustration` skill in
`.agents/skills/create-table-hockey-illustration/`. Editable combination
illustrations live in `src/content/illustrations/<slug>.json` and reference the
shared rink and player assets; do not add new raster diagrams or embed images
inside scene JSON. Place players with `kind`, optional `role`, `position`,
`rotation` and `scale`; the renderer owns their asset, pivot geometry, default
six-player layout and role-based rod guides. Keep a role on players that should
remain attached to a physical rod path; use a null role only for free placement.
The admin editor is at `/admin/illustrasjoner/`. Set the trick record's
`illustration` field to the same slug, keep its legacy `diagram` as a fallback
until visual verification, and leave the scene's `published` flag `false`.
Only set `published: true` after an editor explicitly approves the replacement
in the admin portal. Run `npm run check:illustrations` before the normal
checks/build.

## Design rules (tournament redesign 2026-07)

1. No shadowed rounded cards as content containers. Structure with whitespace,
   thin dividers (border-slate-200) and typography instead.
2. Never overlap a card on top of an image with negative margins (the -mt-8
   pattern is banned).
3. No gradient overlays, no text or buttons on top of photos. Photos stand
   alone, full width, quiet.
4. Every fact appears exactly once per page. The same date must not show up
   in three places.
5. No uppercase gray micro-labels inside shadowed boxes. Structured facts
   live in ONE fact table.
6. One accent color (brand red) = links and ONE primary action per page.
   Status is a small colored dot + text, never a pill.
7. Use existing button classes (btn-primary / btn-outline). Max one
   btn-primary per page.
8. Filters, category links and tabs all use `.filter-chip`. Selected means
   navy, never red.
9. Lists and tables must show their key number at 390 px without sideways
   scrolling. Right-align numbers and use `tabular-nums` with a thousands
   separator.
