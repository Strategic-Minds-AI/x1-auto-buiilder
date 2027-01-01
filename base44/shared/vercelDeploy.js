// Shared Vercel deploy helper.
// One implementation used by batchDeploy and shipBacklog so both paths render
// and ship a site identically. Returns a result object; never throws for a
// normal API rejection so callers can record per-project outcomes.
import { renderSiteHtml, slugify } from './siteRenderer.js';

export function siteName(project) {
  return slugify(project.business_name || project.industry || 'site') + '-' + String(project.id).slice(0, 6);
}

export async function deployProjectToVercel(project, opts) {
  const token = opts.token;
  const teamId = opts.teamId;
  const timeoutMs = opts.timeoutMs || 60000;

  if (!project || !project.content) {
    return { projectId: project && project.id, status: 'error', error: 'Project has no generated content to deploy' };
  }

  try {
    const html = renderSiteHtml(project);
    const endpoint = 'https://api.vercel.com/v13/deployments' + (teamId ? '?teamId=' + encodeURIComponent(teamId) : '');

    const vercelRes = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: siteName(project),
        files: [{ file: 'index.html', data: html }],
        projectSettings: { framework: null },
        target: 'production',
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const data = await vercelRes.json();
    if (!vercelRes.ok) {
      const message = (data && data.error && data.error.message) || vercelRes.status;
      return { projectId: project.id, status: 'error', error: 'Vercel deploy failed: ' + message };
    }

    return {
      projectId: project.id,
      status: 'success',
      url: data.url ? 'https://' + data.url : '',
      deployId: data.id || '',
    };
  } catch (err) {
    return { projectId: project.id, status: 'error', error: String((err && err.message) || err) };
  }
}