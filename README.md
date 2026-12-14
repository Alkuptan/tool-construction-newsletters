# Construction Newsletters

El Gouna Real Estate's quarterly **construction-update newsletters**, in one
signed-in web tool: one page per unit with two site photos, the unit's and
the project's progress, a status line and a description of the current stage.

- **Planning (admin)** uploads the quarter's units Excel and sees where every unit stands.
- **Designers** upload their own PowerPoint templates. There is no design
  editor: the tool only fills in `{{Field Name}}` text and pictures named
  `Image 1`, `Image 2`, … and never changes the design.
- **Client relations** upload photos, generate, convert (real PowerPoint on a
  laptop), approve and make Outlook drafts.
- **Viewers** read everything and change nothing.

The contract is [`docs/SPEC.md`](docs/SPEC.md); choices are in
[`docs/DECISIONS.md`](docs/DECISIONS.md); the session log is
[`docs/PROGRESS.md`](docs/PROGRESS.md). The owner's brief and the offline
Newsletter Studio v1.0 this tool grew from are in `Kickoff pack/`.

Built on the org's `internal-tool-template` (Next.js + Supabase + Cloudflare
Workers) so the dev team can take it over. Separate from Extra Works Hub.

## What works today (batch one)

| Screen        | Who                              | What                                                                                      |
| ------------- | -------------------------------- | ----------------------------------------------------------------------------------------- |
| **Home**      | admin, client relations, viewer  | this cycle's units by project, things needing attention, storage use (admin)              |
| **Templates** | everyone (designer & admin edit) | drop a .pptx in → check report → saved as a new version; choose the version in use        |
| **Projects**  | admin                            | other names, unit-code pattern, template, this cycle's project figures; fix unknown names |
| **Import**    | admin                            | upload the Excel → preview new / changed / removed units → apply; close / re-open cycles  |
| **Users**     | admin                            | invite with a one-time sign-in link to copy and send; roles; deactivate                   |
| **Settings**  | everyone (tool settings: admin)  | your name; photo quality and the CC list                                                  |

Coming next: units list and unit page, photo intake, generating newsletters
(batch 2); converted files, approval, clients, Outlook drafts (batch 3); cycle
archive (batch 4). See `docs/plans/001-foundation.md`.

## Run it locally

Needs Node.js 22, pnpm and Docker (or Claude Code on the web, which has them).

```bash
pnpm install
pnpm exec supabase start      # in a cloud container add: -x edge-runtime,functions,analytics,vector,realtime,imgproxy,studio
```

Write `.env.local` from `.env.example` with the values from
`pnpm exec supabase status -o env` (`API_URL`, `PUBLISHABLE_KEY`,
`SECRET_KEY`), then:

```bash
pnpm db:reset          # database from migrations + the fake dev users
pnpm load-templates    # the 15 reference templates as version 1
pnpm dev               # http://localhost:3000
```

### Dev logins (local only, fake)

Password for all: `devpassword123`

| Email                 | Role             |
| --------------------- | ---------------- |
| `admin@dev.local`     | Admin (Planning) |
| `designer@dev.local`  | Designer         |
| `relations@dev.local` | Client relations |
| `member@dev.local`    | Viewer           |

### Checks

| Command               | What                                                                               |
| --------------------- | ---------------------------------------------------------------------------------- |
| `pnpm verify`         | lint + types + unit tests (the gate)                                               |
| `pnpm test:rls`       | the role matrix in the real local database, signed in as each role                 |
| `pnpm e2e`            | the screens in a browser, as each role (`PW_CHROMIUM_PATH=…` in a cloud container) |
| `pnpm migration-lint` | migrations are additive and every table has RLS                                    |

## Project structure

```
src/lib/merge/          the merge engine — pure TypeScript (template reader now; filling in batch 2)
src/lib/import/         the Excel adapter (replaceable by a live feed) + project matching
src/features/projects/  projects, other names, unit patterns
src/features/templates/ templates and versions (upload, check, active version, download)
src/features/cycles/    import (stage → preview → apply) and cycles
src/features/admin-users/ users and sign-in links
src/features/settings/  profile and tool settings
src/app/(app)/          the screens
supabase/migrations/    tables, RLS policies, the templates bucket, apply_import()
scripts/load-templates.ts  loads Kickoff pack/reference/Templates
tests/unit · tests/rls · tests/e2e
```

## Deliberately not in this tool (v1)

An in-browser design editor; unit owners reading newsletters online; Arabic;
the tool sending email itself (Outlook drafts only); server-side PDF/JPEG
conversion; a live iGouna/ERP feed; storage beyond the free plan; custom
domain, company single sign-on, custom email. The dev-team items are listed
under "Graduation triggers" in `docs/PROJECT.md`.

## Going live

`/go-live` in Claude Code puts it on the owner's own free Supabase and
Cloudflare accounts. After the first deploy, run `pnpm load-templates:cloud`
once to load the reference templates.
