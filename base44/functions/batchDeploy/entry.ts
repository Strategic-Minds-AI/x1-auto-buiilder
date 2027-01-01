import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import { deployProjectToVercel } from '../../shared/vercelDeploy.js';
import { resolveVercelAccount } from '../../shared/vercelAccounts.js';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { projectIds, account } = await req.json();
    if (!Array.isArray(projectIds) || projectIds.length === 0) {
      return Response.json({ error: 'projectIds array is required' }, { status: 400 });
    }

    const target = resolveVercelAccount(secrets, account || 'main');
    if (!target.configured) {
      return Response.json({ error: 'No token configured for Vercel account "' + target.key + '". Set ' + target.tokenKey + ' in dashboard -> Secrets.' }, { status: 500 });
    }
    const token = target.token;
    const teamId = target.teamId;

    // Load all projects in one query
    const page = await base44.entities.WebsiteProject.filter({ id: { $in: projectIds } }, { limit: projectIds.length });
    const projects = page.items || [];

    // Deploy in batches of 4 to respect connection limits
    const results = [];
    for (let i = 0; i < projects.length; i += 4) {
      const batch = projects.slice(i, i + 4);
      const batchResults = await Promise.allSettled(
        batch.map(function (p) { return deployProjectToVercel(p, { token: token, teamId: teamId }); })
      );
      for (let j = 0; j < batchResults.length; j++) {
        const r = batchResults[j];
        const res = r.status === 'fulfilled' ? r.value : { projectId: batch[j].id, status: 'error', error: String(r.reason && r.reason.message || r.reason) };
        results.push(res);
        // Update the project with deploy URL on success
        if (res.status === 'success' && res.url) {
          try {
            await base44.entities.WebsiteProject.update(res.projectId, { deploy_url: res.url, deploy_id: res.deployId, status: 'approved' });
          } catch (_) {}
        }
      }
    }

    const succeeded = results.filter(function (r) { return r.status === 'success'; });
    const failed = results.filter(function (r) { return r.status === 'error'; });

    return Response.json({
      total: results.length,
      succeeded: succeeded.length,
      failed: failed.length,
      results: results
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}