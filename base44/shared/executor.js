// ─── EXECUTOR ──────────────────────────────────────────────────────
// Runs a multi-step plan against the capability manifest.
//
// Design: every step's evidence is persisted to the ExecutionJob BEFORE the
// next step runs. If the function hits its time budget, the job is marked
// "partial" and can be resumed from the last completed step — no work is lost
// and nothing is ever reported as done when it was not.
//
// A plan is a plain array. GPT writes it; this module guarantees the evidence.

import { FUNCTIONS, ENTITIES } from './capabilityManifest.js';

const MAX_WAIT_MS = 20000;
const MAX_STEPS = 50;

function nowIso() {
  return new Date().toISOString();
}

function riskOf(fnName) {
  const meta = FUNCTIONS[fnName];
  return meta ? meta.risk : null;
}

// One step. Never throws — returns ok/error so the plan can decide.
async function runStep(base44, step) {
  const op = step.op || 'invoke';
  const started = Date.now();

  try {
    if (op === 'invoke') {
      if (!FUNCTIONS[step.fn]) {
        return { ok: false, error: 'Unknown function "' + step.fn + '". Read the manifest first.' };
      }
      const res = await base44.functions.invoke(step.fn, step.params || {});
      return { ok: true, data: res && res.data !== undefined ? res.data : res, ms: Date.now() - started };
    }

    if (op === 'read') {
      if (!ENTITIES.includes(step.entity)) return { ok: false, error: 'Unknown entity "' + step.entity + '"' };
      const opts = {};
      if (step.sort) opts.sort = step.sort;
      if (step.limit) opts.limit = Math.min(step.limit, 200);
      if (step.fields) opts.fields = step.fields;
      const page = await base44.asServiceRole.entities[step.entity].filter(step.query || {}, opts);
      return { ok: true, data: { items: page.items || [], has_more: page.has_more, next_cursor: page.next_cursor }, ms: Date.now() - started };
    }

    if (op === 'count') {
      if (!ENTITIES.includes(step.entity)) return { ok: false, error: 'Unknown entity "' + step.entity + '"' };
      const n = await base44.asServiceRole.entities[step.entity].count(step.query || {});
      return { ok: true, data: { count: n }, ms: Date.now() - started };
    }

    if (op === 'create') {
      if (!ENTITIES.includes(step.entity)) return { ok: false, error: 'Unknown entity "' + step.entity + '"' };
      const rec = await base44.asServiceRole.entities[step.entity].create(step.data || {});
      return { ok: true, data: { record: rec }, ms: Date.now() - started };
    }

    if (op === 'update') {
      if (!ENTITIES.includes(step.entity)) return { ok: false, error: 'Unknown entity "' + step.entity + '"' };
      if (!step.id) return { ok: false, error: 'update requires an id' };
      const rec = await base44.asServiceRole.entities[step.entity].update(step.id, step.data || {});
      return { ok: true, data: { record: rec }, ms: Date.now() - started };
    }

    if (op === 'wait') {
      const ms = Math.min(Number(step.ms) || 1000, MAX_WAIT_MS);
      await new Promise((r) => setTimeout(r, ms));
      return { ok: true, data: { waited_ms: ms }, ms: Date.now() - started };
    }

    return { ok: false, error: 'Unknown op "' + op + '". Use invoke, read, count, create, update, or wait.' };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error), ms: Date.now() - started };
  }
}

// Run from `startAt` to the end. Persists after every step.
export async function runPlan(base44, { job, steps, startAt = 0, callerKind, budgetMs = 45000 }) {
  const startedAt = Date.now();
  const results = Array.isArray(job.results) ? job.results.slice() : [];
  const total = Math.min(steps.length, MAX_STEPS);

  for (let i = startAt; i < total; i++) {
    // Out of time: leave the job resumable rather than half-reporting success.
    if (Date.now() - startedAt > budgetMs) {
      await base44.asServiceRole.entities.ExecutionJob.update(job.id, {
        status: 'partial',
        steps_completed: i,
        results,
        error: 'Time budget reached at step ' + i + '. Call resume to continue.',
      });
      return { status: 'partial', steps_completed: i, results };
    }

    const step = steps[i];
    const fnName = step.fn || '';
    const risk = riskOf(fnName);

    // Protected steps are never runnable from an API key. Only a real human
    // session, where a person is present, can execute them.
    if (risk === 'protected' && callerKind !== 'session') {
      const blocked = {
        index: i,
        op: step.op || 'invoke',
        target: fnName || step.entity || '',
        ok: false,
        error: 'BLOCKED: "' + fnName + '" is protected. An API key may never run it. A signed-in admin must execute this step.',
      };
      results.push(blocked);
      await base44.asServiceRole.entities.ExecutionJob.update(job.id, {
        status: 'blocked',
        steps_completed: i,
        results,
        error: blocked.error,
      });
      return { status: 'blocked', steps_completed: i, results };
    }

    const res = await runStep(base44, step);
    results.push({
      index: i,
      op: step.op || 'invoke',
      target: fnName || step.entity || '',
      label: step.label || '',
      ok: res.ok,
      data: res.ok ? res.data : undefined,
      error: res.ok ? undefined : res.error,
      ms: res.ms,
    });

    // Persist before the next step so nothing is ever lost.
    await base44.asServiceRole.entities.ExecutionJob.update(job.id, {
      steps_completed: i + 1,
      results,
    });

    if (!res.ok) {
      await base44.asServiceRole.entities.ExecutionJob.update(job.id, {
        status: 'failed',
        results,
        error: 'Step ' + i + ' (' + (fnName || step.entity) + ') failed: ' + res.error,
        completed_at: nowIso(),
        duration_ms: Date.now() - startedAt,
      });
      return { status: 'failed', steps_completed: i + 1, results, error: res.error };
    }
  }

  await base44.asServiceRole.entities.ExecutionJob.update(job.id, {
    status: 'completed',
    steps_completed: total,
    results,
    completed_at: nowIso(),
    duration_ms: Date.now() - startedAt,
  });

  return { status: 'completed', steps_completed: total, results };
}

// Replace {{param}} tokens so a stored playbook can be re-run with new values.
export function bindParams(steps, params) {
  const json = JSON.stringify(steps || []);
  const bound = json.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, key) => {
    const value = params && params[key];
    if (value === undefined || value === null) return match;
    return typeof value === 'string' ? value : JSON.stringify(value);
  });
  return JSON.parse(bound);
}

export function validatePlan(steps) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return { valid: false, error: 'steps must be a non-empty array' };
  }
  if (steps.length > MAX_STEPS) {
    return { valid: false, error: 'A plan may have at most ' + MAX_STEPS + ' steps.' };
  }
  const unknown = steps
    .filter((s) => (s.op || 'invoke') === 'invoke' && !FUNCTIONS[s.fn])
    .map((s) => s.fn);
  if (unknown.length > 0) {
    return { valid: false, error: 'Unknown functions: ' + unknown.join(', ') + '. Call the manifest action first.' };
  }
  return { valid: true };
}