// Vercel account resolution.
// The factory can ship to more than one Vercel account. The primary account is
// used by default; a second account is available so shipping keeps working when
// one account is unavailable (for example suspended billing).
export const VERCEL_ACCOUNTS = {
  main: {
    tokenKey: 'VERCEL_TOKEN',
    teamKey: 'VERCEL_TEAM_ID',
    label: 'Primary Vercel',
  },
  xps: {
    tokenKey: 'XPS_VERCEL_TOKEN',
    teamKey: 'XPS_VERCEL_TEAM_ID',
    label: 'Xtreme i Systems Vercel',
  },
};

export function resolveVercelAccount(secrets, which) {
  const key = VERCEL_ACCOUNTS[which] ? which : 'main';
  const cfg = VERCEL_ACCOUNTS[key];
  const token = secrets.get(cfg.tokenKey);
  const teamId = secrets.get(cfg.teamKey);
  return {
    key,
    label: cfg.label,
    tokenKey: cfg.tokenKey,
    token: token || '',
    teamId: teamId || '',
    configured: !!token,
  };
}

// Vercel reports a billing suspension as a normal API error message.
export function isSuspendedError(message) {
  return /suspended|payment method|billing/i.test(String(message || ''));
}