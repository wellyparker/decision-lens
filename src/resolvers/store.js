// src/resolvers/store.js
//
// Shared data layer for Decision Lens.
//
// Used by the UI Kit resolvers (src/resolvers/index.js) and by the optional
// Rovo MCP action handlers (src/mcp/index.js) so both surfaces read and
// write exactly the same data with exactly the same rules.
//
// Storage model
// ------------
// One Forge storage key per Jira project: `decisions:<PROJECTKEY>`.
// The value is a JSON array of decision objects (see `newDecision` below).
// Forge storage values are capped at 200 KB, so the per-project list is
// capped at MAX_DECISIONS_PER_PROJECT entries; the UI refuses to create
// more until old ones are deleted or superseded.
//
// A decision is "stale" (decision debt) when ALL of the following hold:
//   1. status is "Active"
//   2. age (today minus decidedOn) exceeds its expiryDays threshold
//      (default 90 days)
//   3. at least one linked Jira issue is still open (its status category
//      is not "done")
//
// All Jira REST calls run as the invoking user (api.asUser()), so results
// respect that user's Jira permissions. No external service is called and
// no Forge LLM is used anywhere in this app.

// NOTE (8 Dec 2026): `storage` is NO LONGER exported by `@forge/api` 8.x —
// the package's index (8.4.0 and 8.6.0, .d.ts and runtime .js both checked)
// has no `storage` export at all, so `import { storage } from '@forge/api'`
// yields `undefined` and `storage.get()` throws "Cannot read properties of
// undefined (reading 'get')" on EVERY resolver call. Storage moved to the
// dedicated `@forge/kvs` package (see the @forge/api 7.x deprecation note:
// 'Use "@forge/kvs" package instead'). `kvs` has the same get/set API and
// uses the same `storage:app` manifest scope and the same underlying keys.
import api, { route } from '@forge/api';
import { kvs as storage } from '@forge/kvs';

export const DEFAULT_EXPIRY_DAYS = 90;
export const STATUSES = ['Active', 'Revisited', 'Superseded', 'Expired'];
export const MAX_DECISIONS_PER_PROJECT = 500;
const MAX_LINKED_ISSUES = 50;
const MAX_TAGS = 20;

export function storageKey(projectKey) {
  return `decisions:${requireProjectKey(projectKey)}`;
}

export function requireProjectKey(projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  if (!key) throw new Error('projectKey is required.');
  if (!/^[A-Z0-9]+$/.test(key)) throw new Error(`Invalid project key: "${projectKey}".`);
  return key;
}

export function normalizeIssueKey(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase();
  if (!/^[A-Z0-9]+-\d+$/.test(key)) throw new Error(`Invalid Jira issue key: "${issueKey}". Expected format like ABC-123.`);
  return key;
}

/** Parse a comma-separated string (or array) into a clean string array. */
export function parseList(value) {
  const items = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(items.map((item) => String(item).trim()).filter(Boolean))];
}

function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function newId() {
  return `dec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Validate and normalize decision fields.
 * `partial` = true allows a subset (update flow); otherwise all required
 * fields must be present. Returns { value, errors }.
 */
export function validateDecisionInput(input = {}, partial = false) {
  const errors = [];
  const value = {};

  if (!partial || input.title !== undefined) {
    value.title = String(input.title || '').trim();
    if (!value.title) errors.push('title is required.');
    if (value.title.length > 200) errors.push('title must be 200 characters or fewer.');
  }
  if (!partial || input.summary !== undefined) {
    value.summary = String(input.summary || '').trim();
    if (value.summary.length > 4000) errors.push('summary must be 4000 characters or fewer.');
  }
  if (!partial || input.owner !== undefined) {
    value.owner = String(input.owner || '').trim();
    if (!value.owner) errors.push('owner is required.');
    if (value.owner.length > 100) errors.push('owner must be 100 characters or fewer.');
  }
  if (!partial || input.decidedOn !== undefined) {
    value.decidedOn = String(input.decidedOn || '').trim();
    if (!isValidDateString(value.decidedOn)) {
      errors.push('decidedOn must be a real date in YYYY-MM-DD format.');
    }
  }
  if (!partial || input.status !== undefined) {
    value.status = String(input.status || '').trim();
    if (!STATUSES.includes(value.status)) {
      errors.push(`status must be one of: ${STATUSES.join(', ')}.`);
    }
  }
  if (!partial || input.linkedIssues !== undefined) {
    try {
      value.linkedIssues = parseList(input.linkedIssues).map(normalizeIssueKey);
    } catch (err) {
      errors.push(err.message);
      value.linkedIssues = [];
    }
    if (value.linkedIssues.length > MAX_LINKED_ISSUES) {
      errors.push(`at most ${MAX_LINKED_ISSUES} linked issues per decision.`);
    }
  }
  if (!partial || input.tags !== undefined) {
    value.tags = parseList(input.tags).map((tag) => tag.slice(0, 50));
    if (value.tags.length > MAX_TAGS) errors.push(`at most ${MAX_TAGS} tags per decision.`);
  }
  if (!partial || input.expiryDays !== undefined) {
    const days = Number(input.expiryDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      errors.push('expiryDays must be a whole number of days between 1 and 3650.');
    } else {
      value.expiryDays = days;
    }
  }
  return { value, errors };
}

export async function loadDecisions(projectKey) {
  const stored = await storage.get(storageKey(projectKey));
  return Array.isArray(stored) ? stored : [];
}

export async function saveDecisions(projectKey, decisions) {
  await storage.set(storageKey(projectKey), decisions);
}

export function buildDecision(fields) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title: fields.title,
    summary: fields.summary || '',
    owner: fields.owner,
    decidedOn: fields.decidedOn,
    status: fields.status || 'Active',
    linkedIssues: fields.linkedIssues || [],
    tags: fields.tags || [],
    expiryDays: fields.expiryDays ?? DEFAULT_EXPIRY_DAYS,
    revisitTaskKey: null,
    revisitTaskCreatedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Fetch the status of a set of Jira issue keys in one JQL call.
 * Returns { byKey: { KEY: { status, statusCategory, isDone } }, failed: boolean }.
 * On failure it fails SOFT (failed: true, empty map) so a Jira hiccup never
 * blocks reading the decision list; staleness is then reported as unknown
 * instead of wrong.
 */
export async function fetchIssueStatuses(issueKeys) {
  const keys = [...new Set((issueKeys || []).map((k) => String(k).trim().toUpperCase()).filter(Boolean))];
  if (keys.length === 0) return { byKey: {}, failed: false };
  try {
    const jql = `key in (${keys.join(', ')})`;
    const response = await api.asUser().requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&fields=status&maxResults=100`,
      { headers: { Accept: 'application/json' } },
    );
    if (!response.ok) return { byKey: {}, failed: true };
    const data = await response.json();
    const byKey = {};
    for (const issue of data.issues || []) {
      const status = issue.fields?.status;
      if (!status) continue;
      byKey[issue.key] = {
        status: status.name || 'Unknown',
        statusCategory: status.statusCategory?.key || 'unknown',
        isDone: status.statusCategory?.key === 'done',
      };
    }
    return { byKey, failed: false };
  } catch (err) {
    console.error('Decision Lens: failed to fetch linked issue statuses', err);
    return { byKey: {}, failed: true };
  }
}

export function ageInDays(decidedOn) {
  const decided = new Date(`${decidedOn}T00:00:00Z`).getTime();
  if (Number.isNaN(decided)) return 0;
  const now = Date.now();
  return Math.max(0, Math.floor((now - decided) / 86400000));
}

/**
 * Attach computed fields to each decision: ageDays, open/closed linked
 * issues, isStale ("Needs revisit"), and statusUnknown when Jira could not
 * confirm the linked-issue statuses.
 */
export function enrichDecisions(decisions, statusInfo) {
  const { byKey, failed } = statusInfo || { byKey: {}, failed: false };
  return decisions.map((decision) => {
    const ageDays = ageInDays(decision.decidedOn);
    const openLinkedIssues = [];
    const closedLinkedIssues = [];
    let statusUnknown = false;
    for (const key of decision.linkedIssues || []) {
      const info = byKey[key];
      if (!info) {
        // No status returned: either the issue does not exist / is not
        // visible to this user, or the status lookup failed.
        statusUnknown = true;
        continue;
      }
      if (info.isDone) closedLinkedIssues.push({ key, status: info.status });
      else openLinkedIssues.push({ key, status: info.status });
    }
    const overdue = decision.status === 'Active' && ageDays > (decision.expiryDays ?? DEFAULT_EXPIRY_DAYS);
    return {
      ...decision,
      ageDays,
      daysOverdue: overdue ? ageDays - (decision.expiryDays ?? DEFAULT_EXPIRY_DAYS) : 0,
      openLinkedIssues,
      closedLinkedIssues,
      statusUnknown: failed || statusUnknown,
      // Decision debt: old + still active + still has unfinished work attached.
      isStale: overdue && openLinkedIssues.length > 0,
    };
  });
}

/** Load + enrich all decisions of a project (one JQL call for all links). */
export async function listEnrichedDecisions(projectKey) {
  const decisions = await loadDecisions(projectKey);
  const allLinked = decisions.flatMap((d) => d.linkedIssues || []);
  const statusInfo = await fetchIssueStatuses(allLinked);
  return enrichDecisions(decisions, statusInfo);
}

function toAdfText(text) {
  return { type: 'text', text: String(text || '') };
}

function adfParagraph(text) {
  return { type: 'paragraph', content: [toAdfText(text)] };
}

/** Look up the "Task" issue-type id for a project (falls back to by-name). */
async function resolveTaskIssueType(projectKey) {
  try {
    const response = await api.asUser().requestJira(
      route`/rest/api/3/issue/createmeta?projectKeys=${projectKey}&issuetypeNames=Task&expand=projects.issuetypes.fields`,
      { headers: { Accept: 'application/json' } },
    );
    if (!response.ok) return { name: 'Task' };
    const data = await response.json();
    const issueType = data.projects?.[0]?.issuetypes?.[0];
    if (issueType?.id) return { id: issueType.id };
    return { name: 'Task' };
  } catch (err) {
    console.error('Decision Lens: createmeta lookup failed, falling back to issue type name "Task"', err);
    return { name: 'Task' };
  }
}

/**
 * Create a Jira Task asking the team to revisit a stale decision.
 * The description carries the decision title, rationale, owner, decided
 * date and linked issue keys, so the task is self-contained.
 * Records the created task key on the decision and returns it.
 */
export async function createRevisitTaskCore(projectKey, decisionId) {
  const key = requireProjectKey(projectKey);
  const decisions = await loadDecisions(key);
  const decision = decisions.find((d) => d.id === decisionId);
  if (!decision) throw new Error(`Decision not found: ${decisionId}`);

  const issueType = await resolveTaskIssueType(key);
  const description = {
    type: 'doc',
    version: 1,
    content: [
      adfParagraph('This task was created by Decision Lens: a recorded decision has passed its review threshold and still has unfinished work attached. Please revisit it and either re-confirm it or record a new decision.'),
      adfParagraph(`Decision: ${decision.title}`),
      adfParagraph(`Rationale: ${decision.summary || '(no rationale recorded)'}`),
      adfParagraph(`Decided on ${decision.decidedOn} by ${decision.owner}. Review threshold: ${decision.expiryDays} days. Status: ${decision.status}.`),
      adfParagraph(`Linked issues: ${(decision.linkedIssues || []).join(', ') || '(none)'}`),
      adfParagraph(`Tags: ${(decision.tags || []).join(', ') || '(none)'}`),
    ],
  };

  const response = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key },
        issuetype: issueType,
        summary: `Revisit decision: ${decision.title}`.slice(0, 255),
        description,
      },
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Failed to create the revisit task (Jira answered ${response.status}). ${detail}`.trim());
  }
  const created = await response.json();
  decision.revisitTaskKey = created.key;
  decision.revisitTaskCreatedAt = new Date().toISOString();
  decision.updatedAt = new Date().toISOString();
  await saveDecisions(key, decisions);
  return { issueKey: created.key, issueId: created.id, decision };
}
