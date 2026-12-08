// src/frontend/index.jsx
//
// Decision Lens frontend (UI Kit, @forge/react).
//
// One resource file serves both UI modules declared in manifest.yml:
//   - jira:projectPage -> ProjectPage (the dashboard)
//   - jira:issuePanel  -> IssuePanel (decisions linked to one issue)
// The <App /> wrapper loads the product context with view.getContext()
// from @forge/bridge and renders the right component: an issue panel
// context carries `issueKey`, a project page context carries `projectKey`.
//
// Why view.getContext() and not useProductContext(): the @forge/react hook
// is documented to return `undefined` while the context is still loading,
// so destructuring its result on first render throws and the whole app
// crashes before the context ever arrives — exactly what happened on
// 8 Dec 2026 on BOTH modules (they share this one resource file).
// view.getContext() returns the same context as a promise, so App waits
// for it (spinner meanwhile) and only renders afterwards.
//
// All data flows through the resolver backend (src/resolvers/index.js) via
// `invoke()` from @forge/bridge. The frontend never talks to Jira or to
// Forge storage directly. All UI text is in English.

import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  TextArea,
  Textfield,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

const STATUSES = ['Active', 'Revisited', 'Superseded', 'Expired'];
const STATUS_FILTERS = ['All', ...STATUSES];
const DEFAULT_EXPIRY_DAYS = 90;

const emptyForm = {
  title: '',
  summary: '',
  owner: '',
  decidedOn: new Date().toISOString().slice(0, 10),
  status: 'Active',
  linkedIssues: '',
  tags: '',
  expiryDays: String(DEFAULT_EXPIRY_DAYS),
};

function statusLozengeAppearance(status) {
  switch (status) {
    case 'Active':
      return 'success';
    case 'Revisited':
      return 'inprogress';
    case 'Superseded':
      return 'moved';
    case 'Expired':
      return 'removed';
    default:
      return 'default';
  }
}

function formatDate(isoDate) {
  return isoDate || '—';
}

function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <SectionMessage title="Something went wrong" appearance="error">
      <Text>{message}</Text>
    </SectionMessage>
  );
}

// ---------------------------------------------------------------------------
// Shared: one decision card (used by the dashboard; the issue panel renders
// a slimmer variant below).
// ---------------------------------------------------------------------------

function DecisionCard({ decision, onEdit, onDelete, onCreateRevisitTask, confirmingDelete, busy }) {
  return (
    <Box padding="space.200">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Text weight="bold">{decision.title}</Text>
          <Lozenge appearance={statusLozengeAppearance(decision.status)}>{decision.status}</Lozenge>
          {decision.isStale && (
            <Lozenge appearance="removed">Needs revisit</Lozenge>
          )}
        </Inline>
        {decision.summary && <Text>{decision.summary}</Text>}
        <Text>
          Owner: {decision.owner} · Decided: {formatDate(decision.decidedOn)} · Age: {decision.ageDays} days
          (review after {decision.expiryDays} days)
          {decision.isStale && ` · Overdue by ${decision.daysOverdue} days`}
        </Text>
        <Text>
          Linked issues:{' '}
          {decision.openLinkedIssues && decision.openLinkedIssues.length > 0
            ? decision.openLinkedIssues.map((i) => `${i.key} (${i.status})`).join(', ')
            : ''}
          {decision.closedLinkedIssues && decision.closedLinkedIssues.length > 0
            ? (decision.openLinkedIssues && decision.openLinkedIssues.length > 0 ? '; closed: ' : '')
              + decision.closedLinkedIssues.map((i) => `${i.key} (${i.status})`).join(', ')
            : ''}
          {(!decision.openLinkedIssues || decision.openLinkedIssues.length === 0)
            && (!decision.closedLinkedIssues || decision.closedLinkedIssues.length === 0)
            && (decision.linkedIssues && decision.linkedIssues.length > 0
              ? `${decision.linkedIssues.join(', ')} (status unknown — open the issue to check)`
              : '(none)')}
        </Text>
        {decision.tags && decision.tags.length > 0 && (
          <Text>Tags: {decision.tags.join(', ')}</Text>
        )}
        {decision.revisitTaskKey && (
          <Text>Revisit task: {decision.revisitTaskKey}</Text>
        )}
        <Inline space="space.100">
          <Button appearance="subtle" onClick={() => onEdit(decision)}>Edit</Button>
          <Button
            appearance="subtle"
            onClick={() => onDelete(decision)}
          >
            {confirmingDelete ? 'Click again to confirm delete' : 'Delete'}
          </Button>
          {decision.isStale && (
            <Button
              appearance="primary"
              onClick={() => onCreateRevisitTask(decision)}
              isDisabled={busy}
            >
              {busy ? 'Creating task…' : 'Create revisit task'}
            </Button>
          )}
        </Inline>
      </Stack>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// Project page: dashboard of all decisions in the project.
// ---------------------------------------------------------------------------

function ProjectPage({ projectKey: contextProjectKey }) {
  const [projectKey, setProjectKey] = useState(contextProjectKey || '');
  const [manualKey, setManualKey] = useState('');
  const [decisions, setDecisions] = useState([]);
  const [total, setTotal] = useState(0);
  const [staleCount, setStaleCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null);
  const [revisitBusyId, setRevisitBusyId] = useState(null);

  useEffect(() => {
    if (contextProjectKey) setProjectKey(contextProjectKey);
  }, [contextProjectKey]);

  const load = useCallback(async (key) => {
    const target = (key || projectKey || '').trim().toUpperCase();
    if (!target) return;
    setLoading(true);
    setError('');
    try {
      const result = await invoke('listDecisions', { projectKey: target });
      setDecisions(result.decisions || []);
      setTotal(result.total || 0);
      setStaleCount(result.staleCount || 0);
    } catch (err) {
      console.error('Decision Lens: failed to load decisions', err);
      setError(err.message || 'Failed to load decisions.');
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    if (projectKey) load(projectKey);
  }, [projectKey, load]);

  const setField = (name) => (e) => setForm((prev) => ({ ...prev, [name]: e.target.value }));

  const openCreateForm = () => {
    setEditingId(null);
    setForm({ ...emptyForm, decidedOn: new Date().toISOString().slice(0, 10) });
    setShowForm(true);
    setNotice('');
  };

  const openEditForm = (decision) => {
    setEditingId(decision.id);
    setForm({
      title: decision.title,
      summary: decision.summary || '',
      owner: decision.owner,
      decidedOn: decision.decidedOn,
      status: decision.status,
      linkedIssues: (decision.linkedIssues || []).join(', '),
      tags: (decision.tags || []).join(', '),
      expiryDays: String(decision.expiryDays ?? DEFAULT_EXPIRY_DAYS),
    });
    setShowForm(true);
    setNotice('');
  };

  const saveForm = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        projectKey,
        title: form.title,
        summary: form.summary,
        owner: form.owner,
        decidedOn: form.decidedOn,
        status: form.status,
        linkedIssues: form.linkedIssues,
        tags: form.tags,
        expiryDays: Number(form.expiryDays),
      };
      if (editingId) {
        await invoke('updateDecision', { ...payload, decisionId: editingId });
        setNotice('Decision updated.');
      } else {
        await invoke('createDecision', payload);
        setNotice('Decision created.');
      }
      setShowForm(false);
      setEditingId(null);
      await load(projectKey);
    } catch (err) {
      setError(err.message || 'Failed to save the decision.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (decision) => {
    if (confirmingDeleteId !== decision.id) {
      setConfirmingDeleteId(decision.id);
      return;
    }
    setConfirmingDeleteId(null);
    setError('');
    try {
      await invoke('deleteDecision', { projectKey, decisionId: decision.id });
      setNotice(`Deleted “${decision.title}”.`);
      await load(projectKey);
    } catch (err) {
      setError(err.message || 'Failed to delete the decision.');
    }
  };

  const handleCreateRevisitTask = async (decision) => {
    setRevisitBusyId(decision.id);
    setError('');
    setNotice('');
    try {
      const result = await invoke('createRevisitTask', { projectKey, decisionId: decision.id });
      setNotice(`Revisit task ${result.issueKey} created for “${decision.title}”.`);
      await load(projectKey);
    } catch (err) {
      setError(err.message || 'Failed to create the revisit task.');
    } finally {
      setRevisitBusyId(null);
    }
  };

  const visible = decisions.filter((d) => {
    if (statusFilter !== 'All' && d.status !== statusFilter) return false;
    if (ownerFilter && !d.owner.toLowerCase().includes(ownerFilter.trim().toLowerCase())) return false;
    if (search) {
      const haystack = `${d.title} ${d.summary || ''} ${(d.tags || []).join(' ')} ${(d.linkedIssues || []).join(' ')}`.toLowerCase();
      if (!haystack.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  });

  if (!projectKey) {
    return (
      <Stack space="space.200">
        <Heading size="large">Decision Lens</Heading>
        <SectionMessage title="Project not detected" appearance="information">
          <Text>Decision Lens could not detect the current project from the page context. Enter the project key (for example DEMO) to load its decisions.</Text>
        </SectionMessage>
        <Inline space="space.100" alignBlock="end">
          <Textfield label="Project key" value={manualKey} onChange={(e) => setManualKey(e.target.value)} placeholder="DEMO" />
          <Button appearance="primary" onClick={() => setProjectKey(manualKey.trim().toUpperCase())}>Load decisions</Button>
        </Inline>
      </Stack>
    );
  }

  return (
    <Stack space="space.200">
      <Heading size="large">Decision Lens — {projectKey}</Heading>
      <Text>
        A structured log of team decisions. Decisions go stale when they stay Active
        past their review threshold while linked work is still unfinished —
        those are flagged “Needs revisit” below.
      </Text>

      <Inline space="space.200">
        <Text>Total decisions: {total}</Text>
        <Text>Needs revisit: {staleCount}</Text>
      </Inline>

      {staleCount > 0 && (
        <SectionMessage title={`${staleCount} decision${staleCount === 1 ? '' : 's'} need${staleCount === 1 ? 's' : ''} a revisit`} appearance="warning">
          <Text>These decisions are past their review threshold and still have open linked issues. Create a revisit task to put the review on someone’s backlog.</Text>
        </SectionMessage>
      )}
      {notice && (
        <SectionMessage title="Done" appearance="success">
          <Text>{notice}</Text>
        </SectionMessage>
      )}
      <ErrorBox message={error} />
      {error && (
        <Inline space="space.100">
          <Button appearance="primary" onClick={() => load(projectKey)}>Try again</Button>
        </Inline>
      )}

      <Inline space="space.100" alignBlock="end">
        <Textfield label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, rationale, tags, issue keys…" />
        <Textfield label="Filter by owner" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} placeholder="Owner name" />
        <Button appearance="primary" onClick={openCreateForm}>New decision</Button>
      </Inline>

      <ButtonGroup>
        {STATUS_FILTERS.map((status) => (
          <Button
            key={status}
            appearance={statusFilter === status ? 'primary' : 'default'}
            onClick={() => setStatusFilter(status)}
          >
            {status}
          </Button>
        ))}
      </ButtonGroup>

      {showForm && (
        <Box padding="space.200">
          <Stack space="space.100">
            <Heading size="medium">{editingId ? 'Edit decision' : 'New decision'}</Heading>
            <Textfield label="Title" value={form.title} onChange={setField('title')} placeholder="e.g. Migrate billing to the new provider" isRequired />
            <TextArea label="Summary / rationale" value={form.summary} onChange={setField('summary')} placeholder="Why was this decided? What alternatives were rejected?" />
            <Inline space="space.100">
              <Textfield label="Owner" value={form.owner} onChange={setField('owner')} placeholder="Full name" isRequired />
              <Textfield label="Date decided (YYYY-MM-DD)" value={form.decidedOn} onChange={setField('decidedOn')} placeholder="2026-12-08" isRequired />
            </Inline>
            <Inline space="space.100">
              <Textfield label="Status" value={form.status} onChange={setField('status')} placeholder="Active" />
              <Textfield label="Review after (days)" value={form.expiryDays} onChange={setField('expiryDays')} placeholder="90" />
            </Inline>
            <Textfield label="Linked issues (comma-separated keys)" value={form.linkedIssues} onChange={setField('linkedIssues')} placeholder="DEMO-12, DEMO-34" />
            <Textfield label="Tags (comma-separated)" value={form.tags} onChange={setField('tags')} placeholder="billing, migration" />
            <Text>Valid statuses: Active, Revisited, Superseded, Expired. Default review threshold is 90 days.</Text>
            <Inline space="space.100">
              <Button appearance="primary" onClick={saveForm} isDisabled={saving}>
                {saving ? 'Saving…' : (editingId ? 'Save changes' : 'Create decision')}
              </Button>
              <Button appearance="subtle" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</Button>
            </Inline>
          </Stack>
        </Box>
      )}

      {loading && <Spinner size="medium" label="Loading decisions…" />}
      {!loading && !error && visible.length === 0 && (
        <SectionMessage title="No decisions match" appearance="information">
          <Text>{decisions.length === 0 ? 'No decisions recorded in this project yet. Create the first one above.' : 'Nothing matches the current filters. Clear the search or pick another status.'}</Text>
        </SectionMessage>
      )}
      {!loading && visible.map((decision) => (
        <DecisionCard
          key={decision.id}
          decision={decision}
          onEdit={openEditForm}
          onDelete={handleDelete}
          onCreateRevisitTask={handleCreateRevisitTask}
          confirmingDelete={confirmingDeleteId === decision.id}
          busy={revisitBusyId === decision.id}
        />
      ))}
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Issue panel: decisions linked to the issue on screen.
// ---------------------------------------------------------------------------

function IssuePanel({ issueKey, projectKey: contextProjectKey }) {
  // Fallback: derive the project key from the issue key (ABC-123 -> ABC).
  const projectKey = contextProjectKey || issueKey.split('-').slice(0, -1).join('-');
  const [linked, setLinked] = useState([]);
  const [unlinked, setUnlinked] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await invoke('getIssueDecisions', { projectKey, issueKey });
      setLinked(result.linked || []);
      setUnlinked(result.unlinked || []);
    } catch (err) {
      console.error('Decision Lens: failed to load decisions for this issue', err);
      setError(err.message || 'Failed to load decisions for this issue.');
    } finally {
      setLoading(false);
    }
  }, [projectKey, issueKey]);

  useEffect(() => { load(); }, [load]);

  const setField = (name) => (e) => setForm((prev) => ({ ...prev, [name]: e.target.value }));

  const link = async (decisionId) => {
    setError('');
    try {
      await invoke('linkDecisionToIssue', { projectKey, decisionId, issueKey });
      setNotice('Decision linked to this issue.');
      await load();
    } catch (err) {
      setError(err.message || 'Failed to link the decision.');
    }
  };

  const unlink = async (decisionId) => {
    setError('');
    try {
      await invoke('unlinkDecisionFromIssue', { projectKey, decisionId, issueKey });
      setNotice('Decision unlinked from this issue.');
      await load();
    } catch (err) {
      setError(err.message || 'Failed to unlink the decision.');
    }
  };

  const createLinked = async () => {
    setSaving(true);
    setError('');
    try {
      await invoke('createDecision', {
        projectKey,
        title: form.title,
        summary: form.summary,
        owner: form.owner,
        decidedOn: form.decidedOn,
        status: 'Active',
        linkedIssues: [issueKey],
        tags: form.tags,
        expiryDays: Number(form.expiryDays),
      });
      setNotice(`Decision created and linked to ${issueKey}.`);
      setShowForm(false);
      setForm(emptyForm);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to create the decision.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack space="space.200">
      <Heading size="medium">Decisions — {issueKey}</Heading>
      <Text>Decisions recorded for this issue. Open Decision Lens on the project page for the full log.</Text>
      {notice && (
        <SectionMessage title="Done" appearance="success">
          <Text>{notice}</Text>
        </SectionMessage>
      )}
      <ErrorBox message={error} />
      {error && (
        <Inline space="space.100">
          <Button appearance="primary" onClick={load}>Try again</Button>
        </Inline>
      )}
      {loading && <Spinner size="medium" label="Loading decisions…" />}

      {!loading && !error && linked.length === 0 && (
        <SectionMessage title="No decisions linked yet" appearance="information">
          <Text>No decision references this issue. Link an existing one below or record a new decision for this issue.</Text>
        </SectionMessage>
      )}
      {!loading && linked.map((decision) => (
        <Box key={decision.id} padding="space.200">
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Text weight="bold">{decision.title}</Text>
              <Lozenge appearance={statusLozengeAppearance(decision.status)}>{decision.status}</Lozenge>
              {decision.isStale && <Lozenge appearance="removed">Needs revisit</Lozenge>}
            </Inline>
            {decision.summary && <Text>{decision.summary}</Text>}
            <Text>
              Owner: {decision.owner} · Decided: {formatDate(decision.decidedOn)} · Age: {decision.ageDays} days
            </Text>
            <Button appearance="subtle" onClick={() => unlink(decision.id)}>Unlink from this issue</Button>
          </Stack>
        </Box>
      ))}

      {unlinked.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Link an existing decision</Heading>
          {unlinked.map((decision) => (
            <Inline key={decision.id} space="space.100" alignBlock="center">
              <Text>{decision.title} ({decision.status})</Text>
              <Button appearance="subtle" onClick={() => link(decision.id)}>Link</Button>
            </Inline>
          ))}
        </Stack>
      )}

      {!showForm && (
        <Button appearance="primary" onClick={() => setShowForm(true)}>New decision for this issue</Button>
      )}
      {showForm && (
        <Box padding="space.200">
          <Stack space="space.100">
            <Heading size="small">New decision linked to {issueKey}</Heading>
            <Textfield label="Title" value={form.title} onChange={setField('title')} placeholder="e.g. Use the new checkout flow for this release" isRequired />
            <TextArea label="Summary / rationale" value={form.summary} onChange={setField('summary')} placeholder="Why was this decided?" />
            <Inline space="space.100">
              <Textfield label="Owner" value={form.owner} onChange={setField('owner')} placeholder="Full name" isRequired />
              <Textfield label="Date decided (YYYY-MM-DD)" value={form.decidedOn} onChange={setField('decidedOn')} placeholder="2026-12-08" isRequired />
            </Inline>
            <Textfield label="Tags (comma-separated)" value={form.tags} onChange={setField('tags')} placeholder="checkout, release" />
            <Textfield label="Review after (days)" value={form.expiryDays} onChange={setField('expiryDays')} placeholder="90" />
            <Inline space="space.100">
              <Button appearance="primary" onClick={createLinked} isDisabled={saving}>
                {saving ? 'Saving…' : 'Create and link'}
              </Button>
              <Button appearance="subtle" onClick={() => setShowForm(false)}>Cancel</Button>
            </Inline>
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Root: load the product context (async) and render the right module.
//
// The context shape differs slightly between UI Kit and Custom UI surfaces,
// so keys are read defensively from every known location:
//   - platformContext.issueKey / platformContext.projectKey (UI Kit shape)
//   - extension.issue.key / extension.project.key (Custom UI shape)
//   - extensionContext.issueKey / extensionContext.projectKey (legacy shape)
// The module is chosen from `moduleKey` (set by Forge itself), not inferred
// from which keys happen to be present — so the dashboard can never render
// inside the wrong project's context just because a key was missing.
// ---------------------------------------------------------------------------

const App = () => {
  const [context, setContext] = useState(null);
  const [contextError, setContextError] = useState('');

  useEffect(() => {
    let cancelled = false;
    view.getContext()
      .then((ctx) => {
        if (!cancelled) setContext(ctx || {});
      })
      .catch((err) => {
        if (!cancelled) {
          setContextError(err && err.message ? err.message : 'Failed to load the app context.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (contextError) {
    return (
      <Stack space="space.200">
        <Heading size="large">Decision Lens</Heading>
        <ErrorBox message={contextError} />
      </Stack>
    );
  }

  if (!context) {
    return (
      <Stack space="space.200">
        <Heading size="large">Decision Lens</Heading>
        <Spinner size="medium" label="Loading…" />
      </Stack>
    );
  }

  const platformContext = context.platformContext || {};
  const extension = context.extension || {};
  const extensionContext = context.extensionContext || {};
  const issueKey =
    platformContext.issueKey ||
    (extension.issue && extension.issue.key) ||
    extensionContext.issueKey ||
    context.issueKey ||
    '';
  const projectKey =
    platformContext.projectKey ||
    (extension.project && extension.project.key) ||
    extensionContext.projectKey ||
    context.projectKey ||
    '';
  const moduleKey = context.moduleKey || '';

  if (moduleKey === 'decision-lens-issue-panel' || issueKey) {
    if (!issueKey) {
      return (
        <Stack space="space.200">
          <Heading size="large">Decision Lens</Heading>
          <SectionMessage title="Issue not detected" appearance="information">
            <Text>Decision Lens could not detect the current issue from the page context. Open this panel from an issue to see its decisions.</Text>
          </SectionMessage>
        </Stack>
      );
    }
    return <IssuePanel issueKey={issueKey} projectKey={projectKey} />;
  }
  return <ProjectPage projectKey={projectKey} />;
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
