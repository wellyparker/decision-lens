// src/twg.js
//
// OPTIONAL STRETCH — Teamwork Graph draft for Decision Lens.
//
// NOT wired into anything. Purpose: answer "what else is connected to
// this decision's work?" by traversing the Teamwork Graph (issues linked
// to the decision's issues, their assignees, related Confluence pages)
// so a revisit review sees the full context.
//
// Status: SKELETON, never executed — and deliberately so. What the
// official docs establish (verified 8 Dec 2026):
//   * Teamwork Graph is in Preview; Forge apps call it via
//     api.asUser().requestTeamworkGraph() (backend) or
//     requestTeamworkGraph() from @forge/bridge (frontend).
//   * Queries must be REGISTERED once via the Teamwork Graph query
//     builder (https://teamwork-graph.atlassian.com/query-builder) or
//     the query registration endpoint; the returned query key is stored
//     in app configuration. Raw Cypher sent at request time is refused,
//     and curated queries return at most 25 rows per page.
//   * The manifest must request granular per-object scopes for every
//     object type the query reads (e.g. read:graph:issue:jira,
//     read:graph:user:atlassian, read:graph:page:confluence). An
//     organization admin must grant them at install time, and missing
//     scopes fail SILENTLY (queries succeed but return empty data).
//   * Operation names must follow the `<company>_<operation>` shape.
//
// What is NOT established from the docs read so far: the exact GraphQL
// root fields / shape of a registered query for "issues related to an
// issue key". The query text below is therefore an ILLUSTRATIVE
// placeholder, not a verified query — it must be authored and tested in
// the Query Builder on a real site before this file is used. Do not
// present it as working code.
//
// The function fails SOFT: any problem returns
// { available: false, ... } instead of throwing, so a caller can fall
// back to the plain Jira data.

import api from '@forge/api';

// Replace with the query key returned by the query builder after the
// query is registered. Until then this module reports unavailable.
const REGISTERED_QUERY_KEY = 'TO_BE_REGISTERED_VIA_QUERY_BUILDER';

// ILLUSTRATIVE ONLY — author the real query in the Query Builder.
// Intended semantics: given one Jira issue key, return related issues,
// their status and assignees, plus related Confluence pages.
const RELATED_WORK_QUERY = `
  query decisionlens_relatedWork($issueKey: String!) {
    # PLACEHOLDER — replace with the registered query from the builder.
    # See STRETCH_NOTES.md.
    teamworkGraph {
      relatedWork(issueKey: $issueKey) {
        issueKey
        summary
        status
        assignee
      }
    }
  }
`;

/**
 * Fetch graph context for one Jira issue key.
 * Returns { available, issueKey, related, error? }.
 */
export async function getDecisionContextViaGraph(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase();
  if (!key) return { available: false, issueKey: key, related: [], error: 'issueKey is required.' };
  if (REGISTERED_QUERY_KEY.startsWith('TO_BE_')) {
    return {
      available: false,
      issueKey: key,
      related: [],
      error: 'Teamwork Graph query not registered yet. Register the query in the Teamwork Graph query builder and set REGISTERED_QUERY_KEY (see STRETCH_NOTES.md).',
    };
  }
  try {
    const response = await api.asUser().requestTeamworkGraph(RELATED_WORK_QUERY, { issueKey: key });
    const related = response?.data?.teamworkGraph?.relatedWork ?? [];
    return { available: true, issueKey: key, related };
  } catch (err) {
    console.error('Decision Lens: Teamwork Graph query failed', err);
    return { available: false, issueKey: key, related: [], error: err.message || 'Teamwork Graph query failed.' };
  }
}

export { REGISTERED_QUERY_KEY };
