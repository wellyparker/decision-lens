// src/resolvers/index.js
//
// Resolver backend for Decision Lens (UI Kit).
//
// The frontend calls these by name via `invoke()` from @forge/bridge.
// Both UI modules (project page + issue panel) share this one definition
// set; the manifest exposes it through two function entries
// (`index.projectHandler` and `index.issuePanelHandler`) so each module
// has its own resolver function, as the Forge manifest requires.
//
// All functions take a single payload object. Every function that touches
// a project requires `projectKey`.

import Resolver from '@forge/resolver';
import {
  DEFAULT_EXPIRY_DAYS,
  MAX_DECISIONS_PER_PROJECT,
  STATUSES,
  buildDecision,
  createRevisitTaskCore,
  enrichDecisions,
  fetchIssueStatuses,
  listEnrichedDecisions,
  loadDecisions,
  normalizeIssueKey,
  parseList,
  requireProjectKey,
  saveDecisions,
  validateDecisionInput,
} from './store.js';

const resolver = new Resolver();

function fail(message) {
  throw new Error(`Decision Lens: ${message}`);
}

function findDecision(decisions, decisionId) {
  const decision = decisions.find((d) => d.id === decisionId);
  if (!decision) fail(`decision not found: ${decisionId}`);
  return decision;
}

/** List all decisions of a project, enriched with staleness info. */
resolver.define('listDecisions', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const decisions = await listEnrichedDecisions(projectKey);
  decisions.sort((a, b) => new Date(b.decidedOn) - new Date(a.decidedOn));
  return {
    projectKey,
    decisions,
    total: decisions.length,
    staleCount: decisions.filter((d) => d.isStale).length,
  };
});

/** Fetch one decision by id (enriched). */
resolver.define('getDecision', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const decisions = await listEnrichedDecisions(projectKey);
  const decision = decisions.find((d) => d.id === payload?.decisionId);
  if (!decision) fail(`decision not found: ${payload?.decisionId}`);
  return { decision };
});

/** Create a decision. `linkedIssues`/`tags` accept arrays or comma-separated strings. */
resolver.define('createDecision', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const { value, errors } = validateDecisionInput(payload || {});
  if (errors.length > 0) fail(errors.join(' '));
  const decisions = await loadDecisions(projectKey);
  if (decisions.length >= MAX_DECISIONS_PER_PROJECT) {
    fail(`this project already has ${MAX_DECISIONS_PER_PROJECT} decisions. Delete or supersede old ones first (Forge storage values are capped at 200 KB).`);
  }
  const decision = buildDecision(value);
  decisions.push(decision);
  await saveDecisions(projectKey, decisions);
  return { decision };
});

/** Update a decision (partial: only the fields present in the payload change). */
resolver.define('updateDecision', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  if (!payload?.decisionId) fail('decisionId is required.');
  const { value, errors } = validateDecisionInput(payload, true);
  if (errors.length > 0) fail(errors.join(' '));
  const decisions = await loadDecisions(projectKey);
  const decision = findDecision(decisions, payload.decisionId);
  Object.assign(decision, value, { updatedAt: new Date().toISOString() });
  await saveDecisions(projectKey, decisions);
  return { decision };
});

/** Delete a decision permanently. */
resolver.define('deleteDecision', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  if (!payload?.decisionId) fail('decisionId is required.');
  const decisions = await loadDecisions(projectKey);
  findDecision(decisions, payload.decisionId);
  await saveDecisions(projectKey, decisions.filter((d) => d.id !== payload.decisionId));
  return { deleted: true, decisionId: payload.decisionId };
});

/** Attach an existing decision to a Jira issue (adds the key to linkedIssues). */
resolver.define('linkDecisionToIssue', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const issueKey = normalizeIssueKey(payload?.issueKey);
  const decisions = await loadDecisions(projectKey);
  const decision = findDecision(decisions, payload?.decisionId);
  if (!decision.linkedIssues.includes(issueKey)) {
    decision.linkedIssues.push(issueKey);
    decision.updatedAt = new Date().toISOString();
    await saveDecisions(projectKey, decisions);
  }
  return { decision };
});

/** Remove a Jira issue link from a decision. */
resolver.define('unlinkDecisionFromIssue', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const issueKey = normalizeIssueKey(payload?.issueKey);
  const decisions = await loadDecisions(projectKey);
  const decision = findDecision(decisions, payload?.decisionId);
  decision.linkedIssues = (decision.linkedIssues || []).filter((k) => k !== issueKey);
  decision.updatedAt = new Date().toISOString();
  await saveDecisions(projectKey, decisions);
  return { decision };
});

/**
 * Decisions for one issue: `linked` (decisions that mention this issue key)
 * and `unlinked` (the rest of the project's decisions, offered for linking).
 */
resolver.define('getIssueDecisions', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const issueKey = normalizeIssueKey(payload?.issueKey);
  const decisions = await listEnrichedDecisions(projectKey);
  const linked = decisions.filter((d) => (d.linkedIssues || []).includes(issueKey));
  const unlinked = decisions.filter((d) => !(d.linkedIssues || []).includes(issueKey));
  return { issueKey, projectKey, linked, unlinked };
});

/**
 * Create a Jira Task asking the team to revisit a decision.
 * Intended for stale decisions, but allowed for any decision: the task
 * description always states the decision's age and threshold.
 */
resolver.define('createRevisitTask', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  if (!payload?.decisionId) fail('decisionId is required.');
  const result = await createRevisitTaskCore(projectKey, payload.decisionId);
  return result;
});

/**
 * Decision debt only: Active decisions past their review threshold that
 * still have at least one open linked issue.
 */
resolver.define('getStaleDecisions', async ({ payload }) => {
  const projectKey = requireProjectKey(payload?.projectKey);
  const decisions = await listEnrichedDecisions(projectKey);
  const stale = decisions.filter((d) => d.isStale);
  stale.sort((a, b) => b.daysOverdue - a.daysOverdue);
  return { projectKey, decisions: stale, total: stale.length };
});

// --- Helpers re-exported for the optional MCP handlers (src/mcp/index.js) ---
export { DEFAULT_EXPIRY_DAYS, STATUSES, enrichDecisions, fetchIssueStatuses, listEnrichedDecisions, loadDecisions, parseList };

// One definition set, two handler exports — the manifest wires one per UI
// module (project page -> projectHandler, issue panel -> issuePanelHandler).
export const projectHandler = resolver.getDefinitions();
export const issuePanelHandler = resolver.getDefinitions();
