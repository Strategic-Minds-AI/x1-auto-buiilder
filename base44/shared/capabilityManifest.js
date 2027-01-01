// ─── CAPABILITY MANIFEST ───────────────────────────────────────────
// The machine-readable edge of the system: every function the Executor may
// call, with its risk class and speed. This is the list a model reads to know
// what it can actually do — the brief tells it how, this tells it what.
//
// risk:
//   read      — no side effects, safe to call freely
//   draft     — creates or changes drafts/previews, reversible
//   commit    — changes real records or launches campaigns
//   protected — irreversible or customer-facing; a key caller may never run it
//
// speed:
//   fast — under ~5s
//   slow — may take 20s+, can exceed a ChatGPT Action's 45s ceiling

export const FUNCTIONS = {
  // ── Research ──────────────────────────────────────────────────────
  researchBusiness: { risk: 'draft', speed: 'slow', group: 'research', desc: 'Skip-trace a business from its URL: services, area, tone, competitors.' },
  researchIndustryTemplates: { risk: 'draft', speed: 'slow', group: 'research', desc: 'Benchmark the top sites in an industry and store design guidance.' },
  webScraper: { risk: 'read', speed: 'slow', group: 'research', desc: 'Fetch and extract content from a live page.' },
  scanWebsiteFaults: { risk: 'read', speed: 'slow', group: 'research', desc: 'Diagnose what is wrong with an existing site.' },
  discoverPricing: { risk: 'read', speed: 'slow', group: 'research', desc: 'Market pricing intelligence for an industry.' },
  scrapeGitHubTrending: { risk: 'read', speed: 'slow', group: 'research', desc: 'Trending repositories for signal.' },

  // ── Ideation ──────────────────────────────────────────────────────
  generateVision: { risk: 'read', speed: 'slow', group: 'ideation', desc: 'Positioning statement and alternatives from a seed.' },
  generateStrategies: { risk: 'read', speed: 'slow', group: 'ideation', desc: 'Strategic directions from an approved vision.' },
  generateBusinessNames: { risk: 'read', speed: 'slow', group: 'ideation', desc: 'Naming options.' },
  suggestTemplates: { risk: 'read', speed: 'slow', group: 'ideation', desc: 'Which template fits a business.' },
  listBuildBlueprints: { risk: 'read', speed: 'fast', group: 'ideation', desc: 'Available blueprints for reuse.' },

  // ── Build ─────────────────────────────────────────────────────────
  generateWebsite: { risk: 'draft', speed: 'slow', group: 'build', desc: 'THE MAIN CALL. businessWebsiteUrl + industry in, content blueprint out.' },
  generateContent: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Copy for a section or page.' },
  generateAssets: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Logo and hero image from prompts.' },
  generateAssetBatch: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Multiple assets in one pass.' },
  generateDesignTemplates: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Design template set for an industry.' },
  generateIndustryPrompts: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Industry-specific prompt packs.' },
  generatePricingStrategy: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Pricing structure for an offer.' },
  universalGenerate: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Anything-to-site from a free-form description.' },
  universalGenerator: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Generator with full studio options.' },
  enhanceWebsite: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Improve an existing project.' },
  compileProject: { risk: 'draft', speed: 'slow', group: 'build', desc: 'Compile a project into deployable output.' },

  // ── Reuse ─────────────────────────────────────────────────────────
  instantiateTemplate: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Template + variables in, finished site out.' },
  universalizeTemplate: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Turn a finished site into a reusable template.' },
  cloneGenerator: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Clone an existing site structure.' },
  ingestMockup: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Turn a mockup into a usable pattern.' },
  ingestTemplate: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Import a template into the library.' },
  installMockup: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Install a mockup from the library.' },
  installFreeAsset: { risk: 'draft', speed: 'slow', group: 'reuse', desc: 'Install a free asset.' },
  saveHighPerformerBlueprint: { risk: 'commit', speed: 'fast', group: 'reuse', desc: 'Preserve a high-scoring build as a blueprint.' },

  // ── Validate ──────────────────────────────────────────────────────
  runValidation: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Standard gate. Pass/fail with reasons.' },
  faangQaGate: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Strict 4-pass gate, scores 0-100.' },
  validatorGatedPipeline: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Full pipeline with per-gate verdicts.' },
  visualParityCheck: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Compare a build against its source.' },
  qaAgent: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Agent-driven quality review.' },
  playwrightQaAgent: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Browser-driven interaction testing.' },
  promptValidationAgent: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Validate prompt quality before a build.' },
  crossModelJuryValidator: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Multiple models judge the same output.' },
  runComplianceCheck: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Policy and claims compliance.' },
  runMarketingCompliance: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Marketing claim compliance.' },
  runSystemTests: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Platform-wide self test.' },
  systemAudit: { risk: 'draft', speed: 'slow', group: 'validate', desc: 'Full system audit.' },
  autoFixCompliance: { risk: 'commit', speed: 'slow', group: 'validate', desc: 'Repair compliance findings.' },

  // ── Ship ──────────────────────────────────────────────────────────
  provisionPreview: { risk: 'draft', speed: 'slow', group: 'ship', desc: 'Noindex preview URL. Safe.' },
  provisionSandbox: { risk: 'draft', speed: 'slow', group: 'ship', desc: 'Disposable environment. Safe.' },
  checkDomainAvailability: { risk: 'read', speed: 'fast', group: 'ship', desc: 'Before promising a custom domain.' },
  deploySite: { risk: 'protected', speed: 'slow', group: 'ship', desc: 'One project to Vercel. Returns the live URL.' },
  batchDeploy: { risk: 'protected', speed: 'slow', group: 'ship', desc: 'Named projects to Vercel in one pass.' },
  shipBacklog: { risk: 'protected', speed: 'slow', group: 'ship', desc: 'Ship unshipped generated projects. limit 1-25.' },
  provisionSite: { risk: 'protected', speed: 'slow', group: 'ship', desc: 'Provision a production site.' },
  provisionDomain: { risk: 'protected', speed: 'slow', group: 'ship', desc: 'Attach a custom domain.' },
  authorizeRelease: { risk: 'protected', speed: 'fast', group: 'ship', desc: 'Authorize a release gate.' },

  // ── Campaigns and pipelines ───────────────────────────────────────
  massLaunch: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'One business, many locations. Cap locations per call.' },
  massLaunchFromMaster: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Mass launch from a master project.' },
  buildProjectPipeline: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Run the full project pipeline.' },
  websiteProjectPipeline: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Pipeline for an existing project.' },
  processBuildQueue: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Drain the build queue.' },
  autoRepairFailedBuilds: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Repair failed builds.' },
  autonomousFactoryCycle: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'One autonomous factory cycle.' },
  autoConvergeSite: { risk: 'commit', speed: 'slow', group: 'campaign', desc: 'Converge a site to target quality.' },
  reconciler: { risk: 'draft', speed: 'fast', group: 'campaign', desc: 'Reconcile state across systems.' },

  // ── Communicate (customer-facing = protected) ─────────────────────
  generateSocialCreative: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Social creative assets.' },
  generateSocialSchedule: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Social posting schedule.' },
  generateSocialScheduleV2: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Schedule with richer targeting.' },
  generateCardFlyerContent: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Print collateral copy.' },
  generateVideo: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Generate a video.' },
  generateVideoPipeline: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Full video pipeline.' },
  generateSystemDocument: { risk: 'draft', speed: 'slow', group: 'comms', desc: 'Generate documentation.' },
  createBrandManifest: { risk: 'commit', speed: 'fast', group: 'comms', desc: 'Lock a brand manifest.' },
  sendGmailEmail: { risk: 'protected', speed: 'slow', group: 'comms', desc: 'Email a real person.' },
  sendTwilioSMS: { risk: 'protected', speed: 'slow', group: 'comms', desc: 'Text a real person.' },
  processFollowUps: { risk: 'protected', speed: 'slow', group: 'comms', desc: 'Send due follow-ups.' },

  // ── Data and analytics ────────────────────────────────────────────
  syncGoogleAnalytics: { risk: 'draft', speed: 'slow', group: 'data', desc: 'Pull GA metrics.' },
  syncSearchConsole: { risk: 'draft', speed: 'slow', group: 'data', desc: 'Pull Search Console metrics.' },
  syncAllAnalytics: { risk: 'draft', speed: 'slow', group: 'data', desc: 'Pull all analytics sources.' },
  syncGoogleSheet: { risk: 'commit', speed: 'slow', group: 'data', desc: 'Write to the tracking sheet.' },
  syncOnboardingToSheet: { risk: 'commit', speed: 'slow', group: 'data', desc: 'Write onboarding data to the sheet.' },
  apexOrchestrator: { risk: 'draft', speed: 'slow', group: 'data', desc: 'Plan a command across agents.' },
  apexDecomposeCommand: { risk: 'draft', speed: 'slow', group: 'data', desc: 'Break a command into steps.' },
};

// Entities the Executor may read or write directly.
export const ENTITIES = [
  'WebsiteProject', 'SiteTemplate', 'DesignTemplate', 'Template', 'GenerationItem',
  'CloneProject', 'LaunchCampaign', 'BuildProject', 'Sandbox', 'MockupLibrary',
  'MockupProject', 'IndustryFamily', 'PlatformPack', 'IndustryUseCase',
  'AgentProfile', 'AgentInstruction', 'AgentTask', 'ApexMission', 'ApexOpportunity',
  'Client', 'CrmContact', 'Lead', 'SocialPost', 'SocialCampaign',
  'ValidationReceipt', 'ApprovalRequest', 'SystemTestReport', 'SyncReceipt',
  'ExecutionJob', 'Playbook', 'PipelineRun', 'WorkPacket', 'SystemDocument',
  'MetricDefinition', 'MeasurementBinding', 'IntelligenceWorkbook', 'KeywordCandidate',
  'GitHubRepo', 'FreeAsset', 'AITool', 'AISkill', 'MediaAsset', 'VideoAsset',
];

export const RISK_ORDER = ['read', 'draft', 'commit', 'protected'];

export function describeFunction(name) {
  return FUNCTIONS[name] || null;
}

// Compact inventory for a model to read in one call.
export function renderManifest() {
  const groups = {};
  Object.entries(FUNCTIONS).forEach(([name, meta]) => {
    if (!groups[meta.group]) groups[meta.group] = [];
    groups[meta.group].push({ name, risk: meta.risk, speed: meta.speed, desc: meta.desc });
  });
  return {
    contract: 'x1-auto-builder',
    kind: 'capability_manifest',
    counts: {
      functions: Object.keys(FUNCTIONS).length,
      entities: ENTITIES.length,
      protected: Object.values(FUNCTIONS).filter((f) => f.risk === 'protected').length,
    },
    groups,
    entities: ENTITIES,
    note: 'Call any function by name with the params it documents. protected functions require a signed-in admin session; an API key can never run them.',
  };
}