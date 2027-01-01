import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import { deployProjectToVercel } from '../../shared/vercelDeploy.js';
import { resolveVercelAccount, isSuspendedError } from '../../shared/vercelAccounts.js';

// ─── Ship Backlog ────────────────────────────────────────────────────
// The missing link in the factory: projects reach status "generated" and
// then nothing ever deploys them. This function selects unshipped projects,
// deploys each to Vercel, and records the live URL on the record.
//
// Safe to call repeatedly: projects that already have a deploy_url are never
// picked up again, and failures stay at "generated" so the next run retries.
//
// POST { limit?: 1-25, dryRun?: boolean, account?: 'main' | 'xps' }
//   dryRun  → reports what would ship, touches nothing
//   limit   → how many to ship in this call (default 5, capped at 25)
//   account → which Vercel account to ship to (default 'main')
//
// If the chosen account is unavailable (suspended billing) and the other
// account is configured, the deploy falls over to it and reports which
// account actually served the ship.

const MAX_PER_CALL = 25;
const CONCURRENCY = 3;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const requested = Number(body.limit);
    const take = Math.min(Math.max(Number.isFinite(requested) ? requested : 5, 1), MAX_PER_CALL);
    const dryRun = !!body.dryRun;

    // Pull a candidate window; unshipped projects are filtered in code because
    // deploy_url is null on legacy records rather than absent.
    const page = await base44.entities.WebsiteProject.filter(
      { status: 'generated' },
      { sort: 'created_date', limit: Math.min(take * 4, 100) }
    );
    const candidates = (page.items || page || []).filter((p) => !p.deploy_url);

    const ready = candidates.filter((p) => p.content);
    const notReady = candidates.filter((p) => !p.content);
    const selected = ready.slice(0, take);

    if (dryRun) {
      return Response.json({
        dryRun: true,
        eligible: ready.length,
        selected: selected.length,
        skippedNoContent: notReady.length,
        projectIds: selected.map((p) => p.id),
        message: 'Nothing was deployed. Call again without dryRun to ship these.',
      });
    }

    if (selected.length === 0) {
      return Response.json({
        total: 0,
        succeeded: 0,
        failed: 0,
        skippedNoContent: notReady.length,
        message: 'No shippable projects found in this window.',
      });
    }

    const primary = resolveVercelAccount(secrets, body.account || 'main');
    const alternate = resolveVercelAccount(secrets, primary.key === 'main' ? 'xps' : 'main');

    if (!primary.configured && !alternate.configured) {
      return Response.json(
        { error: 'No Vercel token configured. Set VERCEL_TOKEN or XPS_VERCEL_TOKEN in dashboard -> Secrets.' },
        { status: 500 }
      );
    }

    // Start on the requested account when it is configured, otherwise use whichever is.
    let active = primary.configured ? primary : alternate;
    let switchedAccount = false;

    const deployWithFallback = async (project) => {
      let res = await deployProjectToVercel(project, { token: active.token, teamId: active.teamId });

      // Billing suspension is account-wide: fail over once, then stay there.
      if (res.status === 'error' && isSuspendedError(res.error) && alternate.configured && active.key !== alternate.key) {
        const alt = await deployProjectToVercel(project, { token: alternate.token, teamId: alternate.teamId });
        if (alt.status === 'success') {
          active = alternate;
          switchedAccount = true;
          alt.account_used = alternate.key;
        }
        return alt;
      }

      if (res.status === 'success') res.account_used = active.key;
      return res;
    };

    const results = [];
    for (let i = 0; i < selected.length; i += CONCURRENCY) {
      const batch = selected.slice(i, i + CONCURRENCY);
      const settled = await Promise.allSettled(batch.map((p) => deployWithFallback(p)));

      for (let j = 0; j < settled.length; j++) {
        const project = batch[j];
        const raw = settled[j];
        const res = raw.status === 'fulfilled'
          ? raw.value
          : { projectId: project.id, status: 'error', error: String((raw.reason && raw.reason.message) || raw.reason) };

        results.push(res);

        if (res.status === 'success' && res.url) {
          try {
            await base44.entities.WebsiteProject.update(res.projectId, {
              deploy_url: res.url,
              deploy_id: res.deployId,
              status: 'approved',
            });
          } catch (updateErr) {
            res.status = 'error';
            res.error = 'Deployed but could not record URL: ' + updateErr.message;
          }
        }
      }
    }

    const succeeded = results.filter((r) => r.status === 'success');
    const failed = results.filter((r) => r.status === 'error');

    return Response.json({
      total: results.length,
      succeeded: succeeded.length,
      failed: failed.length,
      skippedNoContent: notReady.length,
      account_used: active.key,
      account_label: active.label,
      switched_account: switchedAccount,
      urls: succeeded.map((r) => r.url),
      errors: failed.map((r) => ({ projectId: r.projectId, error: r.error })),
      remainingHint: 'Call again to continue shipping the backlog.',
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}