// src/index.js — Forge function entry point.
//
// The manifest wires two function modules to this file:
//   - `resolver`             -> index.projectHandler    (jira:projectPage)
//   - `issue-panel-resolver` -> index.issuePanelHandler (jira:issuePanel)
// Both expose the same resolver definitions (src/resolvers/index.js);
// the split exists so each UI module has its own resolver function.

export { issuePanelHandler, projectHandler } from './resolvers/index.js';
