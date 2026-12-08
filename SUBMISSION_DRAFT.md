# Devpost Submission Draft — Decision Lens (Codegeist 2026)

> DRAFT — do not paste into Devpost until the bracketed placeholders are
> filled in after `forge register` / deploy / install and the demo video
> is recorded. All copy is in English, as the hackathon requires.

## Title

**Decision Lens — stop working on expired decisions**

## Tagline

A structured decision log inside Jira that flags decision debt: choices
gone stale while the work they cover is still unfinished.

## Category

**Apps for Business Teams**

## Bonus prizes

None claimed at submission time. (An optional Rovo MCP integration was
prepared as a separate, unmerged stretch — see `STRETCH_NOTES.md` — and
was not live-tested before the deadline, so it is not claimed here.)

## Description

### The problem

Teams decide things everywhere — chat threads, meeting notes, hallway
conversations — and then forget them. Weeks later, work keeps moving on
assumptions that are months old, or that a later decision already
contradicted. When someone asks "why are we doing it this way?", nobody
can point to the decision, who made it, or whether it is still valid.
The cost is rework, re-litigation, and features built on expired
reasoning.

### The solution

Decision Lens is a decision log that lives where the work already lives:
inside Jira. Every decision is recorded with a title, rationale, owner,
date, status, linked Jira issues, tags, and a review threshold
(default 90 days).

Its core idea is **decision debt**: a decision is flagged "Needs
revisit" when it is still Active, its age has passed its review
threshold, **and** at least one linked issue is still unfinished. A
stale decision with no open work attached is not flagged — the signal
stays meaningful instead of noisy. One click turns a stale decision into
a real Jira Task carrying the full context, so the review lands on
someone's backlog instead of in a forgotten document.

### Features

- **Project dashboard** (`jira:projectPage`): all decisions in the
  project with status, owner, age, linked-issue states, tags, search,
  and filters by status and owner.
- **Decision-debt detection**: automatic "Needs revisit" badges computed
  from age vs. threshold plus live linked-issue status (one JQL call per
  project load).
- **Create revisit task**: generates a Jira Task with the decision
  summary, rationale, owner, threshold and linked keys, and records the
  task key on the decision.
- **Issue panel** (`jira:issuePanel`): on any issue, see the decisions
  that reference it, link an existing decision, unlink one, or record a
  new decision already linked to that issue.
- **Full CRUD**: create, edit and delete decisions; statuses Active /
  Revisited / Superseded / Expired.
- **Zero external dependencies**: deterministic logic only, data in
  Forge storage, no paid APIs, no Forge LLMs.

## Installation instructions (for judges)

Installation link: [PASTE THE FORGE INSTALLATION LINK HERE — produced
by `forge install` after deploy; format:
`https://<site>.atlassian.net/plugins/servlet/...` — replace with the
actual link from the CLI output.]

1. Open the installation link above and install Decision Lens on a Jira
   Cloud site (a free developer site works).
2. Open any Jira project and click **Decision Lens** in the project
   navigation.
3. Click **New decision** and create one: title, rationale, owner, date,
   and at least one linked issue key (for example an open issue in the
   project). Leave the review threshold at 90 days — or set it to 0–1
   days on a test decision to see the "Needs revisit" flag immediately
   (set the decided date a few days in the past).
4. A decision past its threshold with an open linked issue shows the
   **Needs revisit** badge and a **Create revisit task** button. Click
   it: a Jira Task named "Revisit decision: …" is created and its key
   appears on the decision card.
5. Open any linked issue: the **Decisions** panel lists the decision.
   Use **Link** / **Unlink** or **New decision for this issue** to try
   the panel.

No configuration, no API keys, no external accounts are needed. The app
requests only `read:jira-work`, `write:jira-work` and `storage:app`.

## How the app meets the technology requirements

- Built with **Atlassian Forge** (UI Kit via `@forge/react`, resolver
  backend via `@forge/resolver`, Node.js `nodejs24.x` runtime).
- Integrates with **Jira Cloud** through two native modules —
  `jira:projectPage` and `jira:issuePanel` — and the **Jira REST API**
  (issue search via JQL and issue creation) called as the invoking user
  (`api.asUser().requestJira`).
- Persists all data in **Forge storage** (`storage:app` scope, one key
  per project: `decisions:<PROJECTKEY>`).
- Runs entirely on Atlassian infrastructure: no external egress, no
  third-party services, no Forge LLM calls (the app is fully
  deterministic, so there is nothing to be charged per call).

## Demo video

[PASTE PUBLIC YOUTUBE LINK HERE — under 5 minutes; script in
`VIDEO_STORYBOARD.md`.]

## Repository

[PASTE GITHUB REPO LINK HERE]

## Built with

Forge, Jira, UI Kit, Jira REST API, Forge Storage, React, Node.js.

## Try it out / screenshots

[ADD 2–4 SCREENSHOTS AFTER THE LIVE TEST: dashboard with a "Needs
revisit" badge; the created revisit task; the issue panel.]
