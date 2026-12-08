# Decision Lens — a structured decision log inside Jira

> Codegeist 2026 submission (category: **Apps for Business Teams**).
> Decision Lens records team decisions where the work already lives — in
> Jira — and flags **decision debt**: decisions that went stale while the
> work they cover is still unfinished.

## The problem

Teams make decisions in chat threads, meeting notes and hallway
conversations, then forget them. Work keeps moving on assumptions that are
months old — or that a later decision already contradicted. There is no
single place to ask: *what did we decide, who decided it, and is it still
valid?*

## What it does

- **Decision log (`jira:projectPage` "Decision Lens")** — a dashboard of
  every decision in the project: title, rationale, owner, date decided,
  status (Active / Revisited / Superseded / Expired), linked Jira issues,
  tags, and a review threshold in days (default 90).
- **Decision-debt detection** — an Active decision is flagged
  **"Needs revisit"** when its age passes its review threshold **and** at
  least one linked issue is still open. Stale decisions with no open work
  attached are not flagged.
- **Create revisit task** — one click creates a real Jira Task containing
  the decision summary, owner, date, threshold and linked issue keys, and
  records the task key on the decision.
- **Issue panel (`jira:issuePanel` "Decisions")** — on any issue, see the
  decisions that reference it, link an existing decision, unlink one, or
  record a new decision already linked to that issue.
- **Search & filter** — filter by status and owner, full-text search over
  title, rationale, tags and linked issue keys.

No AI, no external service, no paid API: all logic is deterministic and
all data lives in Forge storage.

## Architecture

```
Jira UI (UI Kit, @forge/react)
  src/frontend/index.jsx      ProjectPage + IssuePanel, picked by product context
        │  invoke() via @forge/bridge
        ▼
Resolver backend (@forge/resolver)
  src/index.js                entry point (two handler exports, one per module)
  src/resolvers/index.js      resolver definitions
  src/resolvers/store.js      storage + Jira helpers (shared with MCP actions)
        │  api.asUser().requestJira()  /  storage.get/set
        ▼
Jira REST API + Forge storage (key per project: decisions:<PROJECTKEY>)
```

- **Frontend** never calls Jira or storage directly; it only invokes
  resolver functions.
- **Backend** runs as the invoking user (`api.asUser()`), so Jira reads
  and the created revisit task respect that user's permissions.
- **Storage**: one key per project, value = JSON array of decisions.
  Forge storage values are capped at 200 KB, so a project is capped at
  500 decisions (the UI refuses more until old ones are deleted or
  superseded).
- **Staleness check**: one JQL call (`key in (...)`, `fields=status`)
  for all linked issues of a project; an issue counts as open when its
  status category is not `done`. If Jira cannot confirm a status, the
  decision is reported as "status unknown" rather than wrongly flagged.
- **Scopes** (minimal): `read:jira-work`, `write:jira-work`,
  `storage:app`. `read:jira-user` is deliberately *not* requested — the
  owner is a plain display-name string, never a Jira user lookup.

## Prerequisites

- Node.js 22.23.4+ or 24.22.1+ (the Forge CLI requirement; this repo was
  authored against Node 24.22.1)
- An Atlassian account + an API token with Forge scopes
  (create at <https://id.atlassian.com/manage-profile/security/api-tokens>)
- A free Atlassian cloud developer site, or a demo site
  (`forge install --demo-site` provisions one for 90 days)
- The Forge CLI: `npm install -g @forge/cli`

## Install & run

```bash
npm install          # install dependencies (see version note below)
forge login          # email + API token
forge register       # replaces the placeholder app id in manifest.yml
forge deploy         # deploy to Forge
forge install        # pick Jira and your site
forge tunnel         # local dev: hot reload + log stream
```

Then open any Jira project → **Decision Lens** in the project navigation,
or open any issue → **Decisions** panel.

> **Dependency versions.** The npm registry was unreachable from the
> authoring machine (VM egress returned HTTP 000 for
> `registry.npmjs.org`), so `npm install` could not be run here and the
> versions in `package.json` could not be verified against the registry.
> They follow the current official templates/docs as of 8 Dec 2026
> (`@forge/api ^8.4.0` appears in Atlassian's own Teamwork Graph tutorial;
> runtime `nodejs24.x` is what the current blank-app template emits).
> **Run `npm install` and let npm resolve the newest compatible minors,
> and run `forge lint` / `forge deploy` to confirm before submitting.**
> If a version fails to resolve, prefer the version the current
> `forge create --template jira-issue-panel-ui-kit` template pins.

## Usage

1. Project page → **New decision**: fill in title, rationale, owner,
   date, linked issue keys, tags, review threshold. Save.
2. Decisions age automatically. When one passes its threshold with open
   linked work, it shows **Needs revisit** and a **Create revisit task**
   button.
3. Clicking it creates a Jira Task ("Revisit decision: …") and shows the
   task key on the decision card.
4. On any issue, the **Decisions** panel shows linked decisions; use
   **Link** to attach an existing one, **Unlink** to detach it, or
   **New decision for this issue** to record one in place.
5. Change a decision's status to Revisited / Superseded / Expired once
   the team has re-decided — it drops out of the stale set.

## Files

| File | Purpose |
| --- | --- |
| `manifest.yml` | Modules (project page + issue panel), scopes, runtime `nodejs24.x` |
| `package.json` | Dependencies |
| `src/index.js` | Forge function entry point |
| `src/resolvers/index.js` | Resolver definitions (CRUD, link/unlink, stale, revisit task) |
| `src/resolvers/store.js` | Storage + Jira helpers shared by resolvers and MCP actions |
| `src/frontend/index.jsx` | ProjectPage + IssuePanel (UI Kit) |
| `src/mcp/index.js` | **Optional stretch:** Rovo MCP action handlers (not wired into the manifest — see `STRETCH_NOTES.md`) |
| `src/twg.js` | **Optional stretch:** Teamwork Graph draft (not wired in — see `STRETCH_NOTES.md`) |
| `manifest-mcp-snippet.yml` | **Optional stretch:** YAML fragment to merge for the MCP bonus |
| `SUBMISSION_DRAFT.md` | Devpost submission draft (English) |
| `VIDEO_STORYBOARD.md` | Demo video script (< 5 min) |
| `STRETCH_NOTES.md` | Stretch verdicts: MCP + Teamwork Graph feasibility |

## What is still blocked (needs tomi)

This repo was written **without an Atlassian account** — no account was
created and nothing was deployed, installed or submitted from here.

- [ ] Atlassian account + API token (tomi) → `forge login`
- [ ] `forge register` → real app id in `manifest.yml`
- [ ] Free dev site or `forge install --demo-site`
- [ ] `npm install` on a machine with npm registry access + `forge deploy`
- [ ] `forge install` on the dev site + live smoke test (create / stale /
      revisit task / issue panel)
- [ ] Record the < 5 min demo video (see `VIDEO_STORYBOARD.md`)
- [ ] Push to GitHub + submit on Devpost (see `SUBMISSION_DRAFT.md`)
- [ ] Decide on the MCP stretch only after a live test (see `STRETCH_NOTES.md`)

## License

MIT — see `LICENSE`.
