# Demo Video Storyboard — Decision Lens (< 5 minutes)

> TOTAL: **290 seconds (4 min 50 sec)** — under the 300-second limit.
> Record on a real Jira dev site after `forge install`. No fake footage:
> every shot shows the actual installed app. Narration is in English.
> Captions on. 1080p screen capture, cursor visible, no background music
> (or very low royalty-free music under narration only).

## Shot list

| # | Segment | Time | Dur. | On screen | Narration (read verbatim) |
|---|---------|------|------|-----------|---------------------------|
| 1 | Hook | 0:00–0:20 | 20s | Jira project open; presenter faces camera briefly, then screen | "Every team has decisions nobody can find anymore. They were made in a chat thread, a meeting, a hallway — and the work kept going long after the decision expired. This is Decision Lens." |
| 2 | The problem | 0:20–0:55 | 35s | Scroll a Jira backlog; show an old issue whose linked work contradicts an earlier choice (use a prepared demo project) | "Here is the problem. A team decided one thing in March, and by June the work quietly assumed the opposite. Nobody re-checked, because there was nowhere to check. Decisions rot silently — we call that decision debt." |
| 3 | Install + dashboard tour | 0:55–1:40 | 45s | Project navigation → click **Decision Lens**; dashboard loads with several prepared decisions, statuses, owners, tags | "Decision Lens lives inside Jira. It is a Forge app — no external service, no setup. The dashboard lists every decision in the project: what was decided, why, who decided it, and when." |
| 4 | Create a decision | 1:40–2:25 | 45s | Click **New decision**; fill title, rationale, owner, date, linked issue keys, tags; save; card appears | "Recording a decision takes seconds. Title, rationale, owner, date — and the Jira issues it covers. The review threshold defaults to ninety days: after that, the decision owes the team a second look." |
| 5 | Decision debt: the stale flag | 2:25–3:05 | 40s | Point at a decision with the red **Needs revisit** badge; show its age (over threshold) and its still-open linked issue | "This one is past its threshold, and its linked issue is still open. That combination is decision debt — and the app flags it automatically. A stale decision with no open work is not flagged, so the signal stays meaningful." |
| 6 | Create revisit task | 3:05–3:50 | 45s | Click **Create revisit task**; the success message shows the new task key; open the created Jira Task and show the description carrying the decision context | "One click turns it into real work: a Jira Task with the full context — the rationale, the owner, the threshold, the linked issues. The review lands on someone's backlog instead of in a forgotten document." |
| 7 | Issue panel | 3:50–4:25 | 35s | Open a linked issue; **Decisions** panel shows the decision; demonstrate **Unlink**, then **Link** it back, then **New decision for this issue** | "Decisions also meet you where you work. On any issue, the Decisions panel shows what was decided about it — link an existing decision, or record a new one right here." |
| 8 | How it works + close | 4:25–4:50 | 25s | Quick overlay of the architecture (UI Kit → resolver → Forge storage + Jira REST); back to dashboard; end card with repo link | "Under the hood it is all Forge: a UI Kit dashboard, a resolver backend, Forge storage, and the Jira API — deterministic, no external calls, no paid AI. Decision Lens: every decision, findable, and none of them silently expired." |

## Recording checklist

- [ ] Demo project seeded BEFORE recording: 4–5 decisions (mix of
      Active / Revisited / Superseded), one stale decision with an open
      linked issue, one old decision whose linked issues are all Done
      (shows "not flagged" contrast).
- [ ] The stale demo decision: decided date ~100 days ago, threshold 90.
- [ ] Browser zoom 100%, Jira in English, notifications silenced.
- [ ] Do a full dry run once; re-record any segment with a misclick
      rather than editing around it.
- [ ] Export ≤ 5:00, upload to YouTube as **Public**, paste the link
      into `SUBMISSION_DRAFT.md` and the Devpost form.
- [ ] Add 2–4 still screenshots from the same session to the Devpost
      submission.
