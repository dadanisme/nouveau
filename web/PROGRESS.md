# Progress

Tick items as they land. Note the PR number next to each milestone when merged.

## M1 — Scaffold, auth, shell (branch `web/m1-scaffold`)

- [x] Vite + React + TS scaffold, Tailwind, shadcn/ui, TanStack Router/Query, ESLint, Prettier, Vitest
- [x] Theme tokens (CSS variables) from `constants/colors.ts`
- [x] Supabase client + typed `Database`, API client (`authenticatedFetch`)
- [x] Auth hooks, login, signup, Google OAuth, auth guard
- [x] App shell: sidebar, workspace switcher, routes (transactions, categories, profile placeholders)
- [x] Test account created (by the owner, by hand; display name "testaccount", workspace "Personal"). Credentials are NOT stored in the repo or in `web/.env.local`; verification uses the session already signed in in the owner's Chrome
- [x] Verified in Chrome, PR merged (PR #12)

## M2 — Transactions table

- [x] Query hooks (transactions by range, categories), month nav, range filter, search, type/category filters
- [x] TanStack Table with inline cell editing
- [x] Quick-add row (`N`, Tab, Enter)
- [x] Multi-select, bulk delete, bulk change category
- [x] Undo toast for deletes
- [x] Vitest: amount parsing, totals, date ranges
- [ ] Verified in Chrome, PR merged

## M3 — Side panel, currency, proofs, AI

- [x] Side panel with full record
- [x] Multi-currency parity (exchange rates, home amount) + tests
- [x] Proofs view/download
- [x] AI classify on description
- [ ] Verified in Chrome, PR merged

## M4 — Categories, summary, profile, deploy

- [x] Category management
- [x] Summary strip with category breakdown filter
- [x] Profile + sign out
- [x] Deferred delete (Undo cancels the DELETE instead of re-inserting)
- [x] `vercel.json`, `DEPLOY.md` checklist, `README.md`
- [x] Vercel project, `app.nouveau.my.id` DNS (see `DEPLOY.md`)
- [x] Supabase redirect URLs + Google OAuth origins (done by the owner)
- [ ] Production verified, PR merged, final report

## Dark mode (branch `web/dark-mode`)

- [x] Dark palette as a `.dark` block over the existing tokens, `color-scheme` per theme
- [x] System / Light / Dark preference (`theme_preference` in localStorage), live OS follow, Vitest for the resolve logic
- [x] Inline script in `index.html` so the wrong theme never paints first
- [x] Appearance section on the Profile page (segmented control)
- [x] Sweep for colours that bypass tokens; category colours kept legible on dark
- [x] Verified in Chrome on the test account (gaps listed in `SPEC.md`)
- [ ] PR merged

## Insights page (branch `feat/web-wave2`)

- [x] `/insights`: month/year period in the URL, headline, summary, monthly spending chart (year only, inline SVG, no chart library), spending and income by category
- [x] `utils/insights.ts` (ported mobile logic) with Vitest; `insights` copy in English and Indonesian; sidebar entry
- [x] Differences from mobile and the missing drill-down recorded in `SPEC.md` (Post-v1: insights)
- [ ] Verified in a browser on a real account, PR merged

## Shared workspaces (branch `feat/web-wave2`)

- [x] Create workspace dialog (switcher), `/workspaces` (details, members, invites, sent invites, leave, delete), incoming invitations with accept/decline, `/invite?token=` route, safe `redirect` on `/login`
- [x] Pure helpers with Vitest (`utils/redirect.ts`, `invite.ts`, `workspace-errors.ts`, `workspace-member.ts`, `workspace.ts`); English and Indonesian copy; decisions in `SPEC.md` (Post-v1: shared workspaces)
- [ ] Verified in a browser against the real backend (RPC error texts, RLS, OAuth redirect allow-list), PR merged

## External changes log

- 2026-10-01 Vercel: created project `nouveau-web` (account `dadanisme`), linked from `web/`.
- 2026-10-01 Vercel: added production env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (publishable key, type config).
- 2026-10-01 Vercel: first production deploy (prebuilt from local), live at https://nouveau-web-nine.vercel.app.
- 2026-10-01 Vercel: attached domain `app.nouveau.my.id` to the project (needs DNS: `A app 76.76.21.21`).
- 2026-10-01 Cloudflare (zone `nouveau.my.id`): added `A app 76.76.21.21`, DNS only, TTL Auto. https://app.nouveau.my.id serves the app over HTTPS.
- 2026-10-01 Supabase (by the owner): added redirect URLs `https://app.nouveau.my.id` and `http://localhost:5173`. Owner confirmed Google sign-in works on production.
- Deploys are manual for now: from `web/`, `vercel build --yes --target production && vercel deploy --prebuilt --prod`. Git auto-deploy is not connected (it needs the project root directory set to `web` with files outside the root included, because the build type-imports `../types/supabase.ts`).
