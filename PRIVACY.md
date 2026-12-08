# Privacy Policy — Decision Lens

**Effective date:** 8 December 2026
**App:** Decision Lens (a Forge app for Jira)
**Developer / contact:** Dead Mile — deadmile97@gmail.com

Decision Lens is a structured decision log that lives inside Jira. This policy
describes, plainly and completely, what the app stores, what it sends, and
what it does not do.

## What the app stores

When you record a decision, the app stores exactly the fields you enter, and
nothing else:

- Decision title, rationale (summary), owner name, date decided, status
  (Active / Revisited / Superseded / Expired), review threshold in days,
  linked Jira issue keys, and tags.
- The key of a "revisit task" Jira issue, if you create one from a decision.

The owner is a plain display name that you type in. The app never looks up
Jira user accounts and never reads your Jira user directory (it does not
request the `read:jira-user` scope).

## Where your data lives

Decisions are stored in **Atlassian Forge storage** (`storage:app` scope),
inside your own Atlassian cloud site — one storage key per Jira project
(`decisions:<PROJECTKEY>`). A project holds at most 500 decisions, and a
single storage value is capped at 200 KB by the Forge platform.

Your data is **not** sent to any server outside Atlassian. The app calls
only the Jira REST API of the site it is installed on, acting as the
invoking user, to:

- read the status of the Jira issues linked to a decision (so it can tell
  whether linked work is still open), and
- create a Jira Task when you click "Create revisit task".

## What the app does NOT do

- **No external services.** No data leaves Atlassian's platform.
- **No AI.** No large-language-model calls, no Forge LLM, no automated
  decision-making.
- **No tracking, analytics, or advertising.** The app sets no cookies, runs
  no analytics, and shows no ads.
- **No accounts or payments.** There is no sign-up, no login beyond your
  Atlassian account, and nothing to buy.
- **No data selling or sharing.** Your decisions are never sold, shared
  with third parties, or used for any purpose other than displaying them
  back to you inside Jira.

## Deleting your data

Deleting a decision inside the app removes it permanently from Forge
storage. Uninstalling the app removes the app's access to its stored data;
retention after uninstall follows Atlassian's platform rules.

## Changes to this policy

If this policy changes, the updated version will be published here, in this
repository. For questions about it, contact deadmile97@gmail.com.
