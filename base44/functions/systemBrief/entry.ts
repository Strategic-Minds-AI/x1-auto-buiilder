import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  BRIEF_VERSION,
  CONTRACT,
  SYSTEM_BRIEF_JSON,
  renderBriefMarkdown,
  renderCompactBrief,
} from '../../shared/systemBrief.js';

// ─── System Brief ───────────────────────────────────────────────────
// The top of the tool surface. Any model operating this system reads this
// first and needs nothing else to start.
//
// GET  /systemBrief                       → markdown (default)
// GET  /systemBrief?format=json           → structured brief
// GET  /systemBrief?format=compact        → operator card for an instructions box
// POST /systemBrief { format }            → same, body-driven
//
// Auth: Bearer GPT_SYNC_API_KEY, or a signed-in app user session.

export default async function (req) {
  try {
    const auth = req.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const expected = secrets.get('GPT_SYNC_API_KEY');

    let authorized = !!(expected && token && token === expected);

    if (!authorized) {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
      authorized = !!user;
    }

    if (!authorized) {
      return Response.json(
        { error: 'Unauthorized', hint: 'Send Authorization: Bearer <GPT_SYNC_API_KEY> or sign in.' },
        { status: 401 }
      );
    }

    // Format may arrive in the query string (GET) or the body (POST).
    const url = new URL(req.url);
    let format = url.searchParams.get('format') || '';

    if (!format && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      format = body.format || '';
    }

    if (format === 'json') {
      return Response.json({
        format: 'json',
        contract: CONTRACT,
        version: BRIEF_VERSION,
        brief: SYSTEM_BRIEF_JSON,
      });
    }

    if (format === 'compact') {
      return Response.json({
        format: 'compact',
        contract: CONTRACT,
        version: BRIEF_VERSION,
        brief: renderCompactBrief(),
        note: 'Paste this into a Custom GPT instructions box.',
      });
    }

    return Response.json({
      format: 'markdown',
      contract: CONTRACT,
      version: BRIEF_VERSION,
      brief: renderBriefMarkdown(),
    });
  } catch (error) {
    return Response.json({ error: String(error.message || error) }, { status: 500 });
  }
}