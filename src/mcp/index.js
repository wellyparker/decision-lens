// src/mcp/index.js
//
// OPTIONAL STRETCH — Rovo MCP action handlers for Decision Lens.
//
// NOT wired into manifest.yml. To use, merge `manifest-mcp-snippet.yml`
// into the manifest (see STRETCH_NOTES.md) and deploy. These handlers
// reuse the same storage layer as the UI Kit resolvers
// (src/resolvers/store.js), so MCP tools and the dashboard can never
// disagree about the data.
//
// Action-function contract (per the official Rovo MCP docs): the handler
// receives the action's inputs. The payload shape differs slightly
// between Rovo Studio and external MCP clients, so inputs are read
// defensively from `event.inputs ?? event`.
//
// WARNING — unverified: these handlers have never run against a live
// Rovo/MCP endpoint (no Atlassian account was available while writing
// them). Test in Rovo Studio with a real site before claiming the MCP
// bonus. Rovo itself requires a paid Jira plan.

import { listEnrichedDecisions, loadDecisions, requireProjectKey } from '../resolvers/store.js';

function readInputs(event) {
  if (!event) return {};
  if (event.inputs && typeof event.inputs === 'object') return event.inputs;
  return event;
}

function publicDecision(decision) {
  return {
    id: decision.id,
    title: decision.title,
    summary: decision.summary,
    owner: decision.owner,
    decidedOn: decision.decidedOn,
    status: decision.status,
    linkedIssues: decision.linkedIssues,
    tags: decision.tags,
    expiryDays: decision.expiryDays,
    ageDays: decision.ageDays,
    isStale: decision.isStale,
    daysOverdue: decision.daysOverdue,
    openLinkedIssues: decision.openLinkedIssues,
    revisitTaskKey: decision.revisitTaskKey,
  };
}

/**
 * Action: list-decisions — list decisions of a project, optionally
 * filtered by status, stalest first when requested.
 * Inputs: { projectKey (required), status? (Active|Revisited|Superseded|Expired), staleOnly? (boolean) }
 */
export async function listDecisionsTool(event) {
  const input = readInputs(event);
  const projectKey = requireProjectKey(input.projectKey);
  let decisions = await listEnrichedDecisions(projectKey);
  if (input.status) {
    decisions = decisions.filter((d) => d.status === String(input.status));
  }
  if (input.staleOnly) {
    decisions = decisions.filter((d) => d.isStale);
  }
  decisions.sort((a, b) => (b.isStale - a.isStale) || (b.daysOverdue - a.daysOverdue));
  return {
    projectKey,
    total: decisions.length,
    staleCount: decisions.filter((d) => d.isStale).length,
    decisions: decisions.map(publicDecision),
  };
}

/**
 * Action: get-decision — fetch one decision by id.
 * Inputs: { projectKey (required), decisionId (required) }
 */
export async function getDecisionTool(event) {
  const input = readInputs(event);
  const projectKey = requireProjectKey(input.projectKey);
  if (!input.decisionId) throw new Error('decisionId is required.');
  const decisions = await listEnrichedDecisions(projectKey);
  const decision = decisions.find((d) => d.id === String(input.decisionId));
  if (!decision) throw new Error(`Decision not found: ${input.decisionId}`);
  return { projectKey, decision: publicDecision(decision) };
}

// Referenced to keep the import used by bundlers that tree-shake
// aggressively; the UI resolvers remain the primary storage readers.
export { loadDecisions };
