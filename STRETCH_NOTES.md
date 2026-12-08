# Stretch Notes — Rovo MCP + Teamwork Graph (Codegeist 2026)

> Verdict first: **both stretches are feasible on paper, neither is
> merged into the core app, and neither bonus is claimed in
> `SUBMISSION_DRAFT.md`.** Both need a live Atlassian site to test, which
> did not exist while this repo was written. Merging untested Preview
> modules into the submission manifest would risk the core app for a
> bonus; the stretch code is therefore shipped as separate, clearly
> optional files.

## (a) Rovo MCP — `rovo:mcp` exposing listDecisions / getDecision

**Verdict: FEASIBLE, low code risk, medium process risk. Code provided,
not merged.**

What was verified from the official docs (8 Dec 2026,
`developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/`
and the "Build a Rovo MCP hello world app" tutorial):

- `rovo:mcp` is in **Preview** (supported, shorter deprecation windows).
  One module per app; it lists `action` keys as `tools`; each action is a
  Forge `action` entry with `function`, `actionVerb` (GET/UPDATE/…),
  `description` and typed `inputs`, backed by a `function` module.
- Requires Forge CLI **13.3.0+**.
- Tools are usable by custom agents in Rovo Studio and, once a site/org
  admin enables exposure per installation, by third-party MCP clients at
  `https://mcp.atlassian.com/forge/<appId>`.
- No new scopes needed for read-only tools: the two actions reuse the
  existing `read:jira-work` + `storage:app`.

Files provided:

- `src/mcp/index.js` — `listDecisionsTool` and `getDecisionTool`
  action handlers. They reuse `src/resolvers/store.js`, so MCP tools and
  the dashboard read the same data with the same staleness rules.
- `manifest-mcp-snippet.yml` — the exact YAML blocks to merge
  (`rovo:mcp` + two `action` entries + two `function` entries).

Blockers / risks before merging:

1. **`app.rovo` metadata (hard deadline).** From **5 Jan 2027**, apps
   that define `rovo:mcp` must also define `app.rovo` metadata or
   deployments are blocked. The exact `app.rovo` shape was not confirmed
   from the docs during this build — look it up in the manifest
   reference and add it before merging. Judging runs 5 Jan–3 Feb 2027,
   so this lands exactly in the judging window.
2. **Rovo needs a paid plan.** A free dev site may not have Rovo; a
   Standard/Premium trial (which includes Rovo) is likely needed to test.
3. **Unverified handler payload shape.** The action-input payload shape
   (`event.inputs` vs flattened `event`) is handled defensively in the
   code, but has never run against a live endpoint. Test in Rovo Studio
   first: ask "which decisions need a revisit in project DEMO?" and
   confirm the tool is called with the right inputs.
4. External MCP exposure is off by default and needs an admin to enable
   it per site — judges testing via Rovo Studio do not need this, but
   third-party-client testing does.

Merge steps (only after a live test passes): copy the three blocks from
`manifest-mcp-snippet.yml` into `manifest.yml`, add `app.rovo`
metadata, `forge deploy`, verify in Rovo Studio, then update
`SUBMISSION_DRAFT.md` to claim the "Best app with Atlassian MCP" bonus.

## (b) Teamwork Graph — reading related work for a decision

**Verdict: FEASIBLE IN PRINCIPLE, higher risk, NOT implemented beyond a
skeleton. Code provided as a draft only.**

What was verified from the official docs (8 Dec 2026, "Call the
Teamwork Graph API" tutorial + `requestTeamworkGraph` reference +
Teamwork Graph changelog):

- Teamwork Graph API is in **Preview** (since 15 Oct 2026). Forge apps
  call it via `api.asUser().requestTeamworkGraph()` (backend) or
  `requestTeamworkGraph()` from `@forge/bridge` (frontend, as-user only).
- Access uses **granular per-object scopes** (`read:graph:<object>:<product>`,
  e.g. `read:graph:issue:jira`, `read:graph:user:atlassian`,
  `read:graph:page:confluence`). The old broad scopes are being retired.
  An **organization admin must grant** them at install; missing scopes
  fail silently with empty data.
- Queries are **curated**: register once via the Query Builder
  (`https://teamwork-graph.atlassian.com/query-builder`) or the query
  registration endpoint and store the returned query key; raw Cypher at
  request time is refused; at most 25 rows per page; operation names must
  look like `<company>_<operation>`.

File provided:

- `src/twg.js` — `getDecisionContextViaGraph(issueKey)` skeleton with a
  fail-soft contract (`{ available, related, error }`). The GraphQL text
  inside is an **illustrative placeholder, not a verified query** — the
  real query must be authored and tested in the Query Builder on a live
  site, because the exact root fields for "issues related to an issue
  key" were not established from the docs read.

Why it is not merged:

1. No live site existed to register a query, so there is no verified
   query to ship — merging a guessed query would be fake integration.
2. The extra graph scopes need org-admin grant, which complicates the
   judges' install (admin consent + possible silent empty results if a
   scope is missed).
3. The value-add over the core app is real but secondary (related-work
   context for a revisit review); the core decision-debt story does not
   need it.

Merge steps (only after live verification): author + register the query
in the Query Builder; set `REGISTERED_QUERY_KEY` in `src/twg.js`; add the
granular `read:graph:*` scopes to `manifest.yml`; wire a
`getDecisionContext` resolver into `src/resolvers/index.js` and surface
it in the project page; re-test install as a non-admin to confirm the
scopes are granted; then claim the "Best Teamwork Graph integration"
bonus.

## Bottom line for the submission

Submit the **core app only, bonus: none**. The MCP stretch is the
better next step (well-documented, read-only, no new scopes) once a dev
site exists; Teamwork Graph follows only if the query can be registered
and verified before the deadline (22 Dec 2026 12:00 PT).
