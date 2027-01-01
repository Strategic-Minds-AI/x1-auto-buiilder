import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import { renderManifest, FUNCTIONS } from '../../shared/capabilityManifest.js';
import { runPlan, validatePlan, bindParams } from '../../shared/executor.js';

// ─── Executor ──────────────────────────────────────────────────────
// One endpoint that can do anything, safely.
//
// POST { action: 'manifest' }                                  → the capability inventory
// POST { action: 'start', steps, playbook_name? }              → run a plan
// POST { action: 'resume', job_id }                            → continue a partial job
// POST { action: 'get_job', job_id }                           → poll for evidence
// POST { action: 'list_playbooks' }                            → proven paths
// POST { action: 'save_playbook', job_id, name, description }  → capture a proven path
// POST { action: 'run_playbook', name, params }                → re-run a proven path
//
// Auth: Bearer GPT_SYNC_API_KEY (kind "key") or a signed-in admin session
// (kind "session"). Protected functions run only for a session — an API key
// can never execute an irreversible or customer-facing action.

export default async function (req) {
  try {
    // ── Auth ───────────────────────────────────────────────────────
    const auth = req.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const expected = secrets.get('GPT_SYNC_API_KEY');

    let callerKind = null;
    const base44 = createClientFromRequest(req);

    if (expected && token && token === expected) {
      callerKind = 'key';
    } else {
      const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
      if (user && user.role === 'admin') callerKind = 'session';
    }

    if (!callerKind) {
      return Response.json(
        { error: 'Unauthorized', hint: 'Send Authorization: Bearer <GPT_SYNC_API_KEY> or sign in as an admin.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'manifest';

    // ── Manifest ───────────────────────────────────────────────────
    if (action === 'manifest') {
      return Response.json({ ...renderManifest(), caller_kind: callerKind });
    }

    // ── Start a plan ───────────────────────────────────────────────
    if (action === 'start') {
      const check = validatePlan(body.steps);
      if (!check.valid) return Response.json({ error: check.error }, { status: 400 });

      const steps = body.steps;
      const jobId = 'job_' + crypto.randomUUID().slice(0, 8);

      const job = await base44.asServiceRole.entities.ExecutionJob.create({
        job_id: jobId,
        playbook_name: body.playbook_name || '',
        status: 'running',
        plan: { steps },
        steps_total: steps.length,
        steps_completed: 0,
        results: [],
        caller_kind: callerKind,
        started_at: new Date().toISOString(),
      });

      const outcome = await runPlan(base44, { job, steps, startAt: 0, callerKind, budgetMs: 40000 });
      const fresh = await base44.asServiceRole.entities.ExecutionJob.get(job.id);

      return Response.json({
        job_id: jobId,
        status: outcome.status,
        steps_total: steps.length,
        steps_completed: outcome.steps_completed,
        results: outcome.results,
        error: outcome.error,
        resumable: outcome.status === 'partial',
        job_record_id: job.id,
        note: outcome.status === 'partial'
          ? 'Ran out of time. Call resume with this job_id to continue from step ' + outcome.steps_completed + '.'
          : undefined,
      });
    }

    // ── Resume ─────────────────────────────────────────────────────
    if (action === 'resume') {
      if (!body.job_id) return Response.json({ error: 'job_id required' }, { status: 400 });

      const found = await base44.asServiceRole.entities.ExecutionJob.filter({ job_id: body.job_id }, { limit: 1 });
      const job = (found.items || [])[0];
      if (!job) return Response.json({ error: 'Job not found: ' + body.job_id }, { status: 404 });
      if (job.status === 'completed') return Response.json({ job_id: job.job_id, status: 'completed', results: job.results, note: 'Already finished.' });

      const steps = (job.plan && job.plan.steps) || [];
      const startAt = job.steps_completed || 0;

      await base44.asServiceRole.entities.ExecutionJob.update(job.id, { status: 'running', error: '' });

      const outcome = await runPlan(base44, {
        job: { ...job, results: job.results || [] },
        steps,
        startAt,
        callerKind: job.caller_kind || callerKind,
        budgetMs: 40000,
      });

      return Response.json({
        job_id: job.job_id,
        status: outcome.status,
        steps_total: steps.length,
        steps_completed: outcome.steps_completed,
        results: outcome.results,
        error: outcome.error,
        resumable: outcome.status === 'partial',
      });
    }

    // ── Poll ───────────────────────────────────────────────────────
    if (action === 'get_job') {
      if (!body.job_id) return Response.json({ error: 'job_id required' }, { status: 400 });
      const found = await base44.asServiceRole.entities.ExecutionJob.filter({ job_id: body.job_id }, { limit: 1 });
      const job = (found.items || [])[0];
      if (!job) return Response.json({ error: 'Job not found: ' + body.job_id }, { status: 404 });

      return Response.json({
        job_id: job.job_id,
        status: job.status,
        steps_total: job.steps_total,
        steps_completed: job.steps_completed,
        results: job.results || [],
        error: job.error,
        duration_ms: job.duration_ms,
        resumable: job.status === 'partial',
      });
    }

    // ── Playbooks ──────────────────────────────────────────────────
    if (action === 'list_playbooks') {
      const page = await base44.asServiceRole.entities.Playbook.filter(
        { status: 'active' },
        { sort: '-success_count', limit: 50 }
      );
      return Response.json({
        playbooks: (page.items || []).map((p) => ({
          name: p.name,
          description: p.description,
          parameters: p.parameters || [],
          steps: (p.steps || []).length,
          success_count: p.success_count || 0,
          failure_count: p.failure_count || 0,
          avg_duration_ms: p.avg_duration_ms,
        })),
      });
    }

    if (action === 'save_playbook') {
      if (!body.job_id || !body.name) return Response.json({ error: 'job_id and name required' }, { status: 400 });

      const found = await base44.asServiceRole.entities.ExecutionJob.filter({ job_id: body.job_id }, { limit: 1 });
      const job = (found.items || [])[0];
      if (!job) return Response.json({ error: 'Job not found: ' + body.job_id }, { status: 404 });
      if (job.status !== 'completed') {
        return Response.json({ error: 'Only a completed job can become a playbook. Status: ' + job.status }, { status: 400 });
      }

      const steps = (job.plan && job.plan.steps) || [];
      const parameters = body.parameters || [];

      const existing = await base44.asServiceRole.entities.Playbook.filter({ name: body.name }, { limit: 1 });
      const prior = (existing.items || [])[0];

      if (prior) {
        await base44.asServiceRole.entities.Playbook.update(prior.id, {
          steps,
          description: body.description || prior.description,
          parameters,
          status: 'active',
        });
        return Response.json({ saved: true, updated: true, name: body.name, steps: steps.length });
      }

      const created = await base44.asServiceRole.entities.Playbook.create({
        name: body.name,
        description: body.description || 'Captured from job ' + job.job_id,
        steps,
        parameters,
        created_from_job: job.job_id,
        status: 'active',
      });

      return Response.json({ saved: true, updated: false, name: created.name, steps: steps.length });
    }

    if (action === 'run_playbook') {
      if (!body.name) return Response.json({ error: 'name required' }, { status: 400 });

      const found = await base44.asServiceRole.entities.Playbook.filter({ name: body.name, status: 'active' }, { limit: 1 });
      const playbook = (found.items || [])[0];
      if (!playbook) {
        const all = await base44.asServiceRole.entities.Playbook.filter({ status: 'active' }, { limit: 50 });
        return Response.json(
          { error: 'Playbook not found: ' + body.name, available: (all.items || []).map((p) => p.name) },
          { status: 404 }
        );
      }

      const steps = bindParams(playbook.steps, body.params || {});
      const check = validatePlan(steps);
      if (!check.valid) return Response.json({ error: 'Playbook is invalid: ' + check.error }, { status: 400 });

      const jobId = 'job_' + crypto.randomUUID().slice(0, 8);
      const job = await base44.asServiceRole.entities.ExecutionJob.create({
        job_id: jobId,
        playbook_name: playbook.name,
        status: 'running',
        plan: { steps },
        steps_total: steps.length,
        steps_completed: 0,
        results: [],
        caller_kind: callerKind,
        started_at: new Date().toISOString(),
      });

      const outcome = await runPlan(base44, { job, steps, startAt: 0, callerKind, budgetMs: 40000 });

      // Track the playbook's track record.
      const succeeded = outcome.status === 'completed';
      const fresh = await base44.asServiceRole.entities.ExecutionJob.get(job.id);
      await base44.asServiceRole.entities.Playbook.update(playbook.id, {
        success_count: (playbook.success_count || 0) + (succeeded ? 1 : 0),
        failure_count: (playbook.failure_count || 0) + (succeeded ? 0 : 1),
        last_run_at: new Date().toISOString(),
        avg_duration_ms: fresh.duration_ms || playbook.avg_duration_ms,
      });

      return Response.json({
        job_id: jobId,
        playbook: playbook.name,
        status: outcome.status,
        steps_total: steps.length,
        steps_completed: outcome.steps_completed,
        results: outcome.results,
        error: outcome.error,
        resumable: outcome.status === 'partial',
        job_record_id: job.id,
      });
    }

    return Response.json(
      { error: 'Unknown action', allowed: ['manifest', 'start', 'resume', 'get_job', 'list_playbooks', 'save_playbook', 'run_playbook'] },
      { status: 400 }
    );
  } catch (error) {
    return Response.json({ error: String(error.message || error) }, { status: 500 });
  }
}