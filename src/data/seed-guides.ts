import { OAuthGuide } from '@/lib/types';

export const SEED_GUIDES: OAuthGuide[] = [
  {
    slug: 'github',
    name: 'GitHub',
    category: 'Developer Tools',
    website: 'https://github.com',
    developerPortalUrl: 'https://github.com/settings/developers',
    docsUrl: 'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app',
    difficulty: 'easy',
    setupTimeEstimate: '5–10 minutes',
    approvalWaitEstimate: 'None (instant for OAuth Apps)',
    costEstimate: 'Free',
    summary:
      'Self-serve OAuth registration with immediate production availability. No mandatory app review unless you apply to list on the GitHub Marketplace.',
    tldr: 'Fastest possible OAuth setup: register in 5 minutes and ship to external users immediately, but decide early between an OAuth App and a GitHub App.',
    oauthEndpoints: {
      authorizationUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      pkceSupported: false,
      refreshTokens: false,
    },
    sampleScopes: ['repo', 'read:user', 'user:email', 'read:org'],
    keyNuances: [
      'GitHub offers both OAuth Apps (broad user-level scopes like `repo`) and GitHub Apps (fine-grained repo permissions, expiring tokens). Many enterprise orgs block classic OAuth Apps.',
      'Classic OAuth App access tokens do not expire by default and do not use refresh tokens; GitHub Apps issue 8-hour user tokens with refresh tokens.',
      'Token endpoint returns `application/x-www-form-urlencoded` unless you explicitly pass `Accept: application/json`.',
      'Only a single Authorization callback URL is allowed per OAuth App (unlike GitHub Apps which allow up to 10).',
    ],
    approvalBlockers: [
      {
        title: 'Org-level Third-Party Application Restrictions',
        severity: 'medium',
        detail:
          'Users in organizations with "OAuth App access restrictions" enabled cannot grant access to org repos until an org admin approves your app.',
        mitigation:
          'Document the one-click org admin approval flow in your onboarding UI, or use a GitHub App for repository-scoped access.',
      },
      {
        title: 'GitHub Marketplace Listing Review',
        severity: 'low',
        detail:
          'Only required if you want public directory discovery on github.com/marketplace; not needed for direct OAuth.',
        mitigation: 'Skip Marketplace submission until post-launch.',
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: 'Open GitHub Developer Settings',
        owner: 'human',
        detail: 'Sign in to GitHub and navigate to Settings → Developer settings → OAuth Apps → New OAuth App.',
        actionUrl: 'https://github.com/settings/developers',
      },
      {
        step: 2,
        title: 'Configure Application Name, Homepage & Callback URL',
        owner: 'shared',
        detail: 'Enter your agent homepage URL and exact OAuth redirect URI (e.g., https://your-agent.com/api/auth/callback/github).',
      },
      {
        step: 3,
        title: 'Generate Client Secret & Store Credentials',
        owner: 'human',
        detail: 'Copy the Client ID, generate a Client Secret, and store both in your environment secrets.',
      },
      {
        step: 4,
        title: 'Verify Token Exchange with JSON Accept Header',
        owner: 'agent',
        detail: 'Test the authorization code exchange against https://github.com/login/oauth/access_token with `Accept: application/json`.',
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Verify OAuth authorize endpoint reachability and generate the exact authorization URL with scopes.',
        'Scaffold token exchange code with the required `Accept: application/json` header.',
        'Detect whether an OAuth App vs. GitHub App fits the requested permissions.',
      ],
      humanMustDo: [
        'Log into GitHub (with 2FA) to register the OAuth App and generate the Client Secret.',
        'Transfer the Client Secret securely into your deployment environment.',
      ],
    },
    evidence: [
      {
        sourceUrl: 'https://github.com/login/oauth/authorize',
        type: 'live_probe',
        status: 'verified',
        note: 'HTTP 302 redirect to GitHub login confirmed live.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
      {
        sourceUrl: 'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app',
        type: 'official_docs',
        status: 'verified',
        note: 'HTTP 200; confirmed self-serve registration and callback URL rules.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
    ],
    uncertainties: [
      'GitHub Marketplace review turnaround time varies and was not tested (requires submitted production app).',
    ],
    generatedBy: 'curated',
    createdAt: '2026-12-08T19:48:00Z',
    updatedAt: '2026-12-08T19:48:00Z',
  },
  {
    slug: 'notion',
    name: 'Notion',
    category: 'Productivity',
    website: 'https://www.notion.so',
    developerPortalUrl: 'https://www.notion.so/profile/integrations',
    docsUrl: 'https://developers.notion.com/docs/authorization',
    difficulty: 'easy',
    setupTimeEstimate: '10–15 minutes',
    approvalWaitEstimate: 'None for Public OAuth (1–2 weeks optional for Integration Gallery)',
    costEstimate: 'Free',
    summary:
      'Clean self-serve Public Integration flow. You can toggle an integration to Public and accept external users immediately without waiting for Notion review.',
    tldr: 'Quick setup with no mandatory approval gate, but Notion uses HTTP Basic Auth for token exchange and workspace page-level consent instead of standard OAuth scopes.',
    oauthEndpoints: {
      authorizationUrl: 'https://api.notion.com/v1/oauth/authorize',
      tokenUrl: 'https://api.notion.com/v1/oauth/token',
      pkceSupported: false,
      refreshTokens: false,
    },
    sampleScopes: ['Workspace capabilities configured in portal (Read/Update/Insert content, Read user info)'],
    keyNuances: [
      'Notion does not use `scope` query parameters in the authorize URL; capabilities are configured in the Notion Integration portal and users choose specific pages/databases during consent.',
      'The `/v1/oauth/token` endpoint requires HTTP Basic Authentication (`Authorization: Basic base64(client_id:client_secret)`) rather than form-body client credentials.',
      'Requires a Privacy Policy URL, Terms of Use URL, and redirect URI before you can switch an integration from Internal to Public.',
      'Access tokens do not expire and have no refresh token flow unless revoked by the user.',
    ],
    approvalBlockers: [
      {
        title: 'Missing Privacy Policy / Terms URLs',
        severity: 'low',
        detail: 'Notion blocks switching an integration to "Public" until valid Privacy Policy and Terms URLs are provided.',
        mitigation: 'Have your agent draft standard Privacy & Terms pages and host them before configuring Public OAuth.',
      },
      {
        title: 'User Page-Picker Confusion',
        severity: 'medium',
        detail: 'Users often authorize the workspace without selecting the specific pages/databases your agent needs.',
        mitigation: 'Show a 1-step visual hint in your agent UI reminding users to select pages during Notion consent.',
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: 'Create Integration in Notion Portal',
        owner: 'human',
        detail: 'Open Notion Integrations, click "New integration", select workspace, and create an Internal integration first.',
        actionUrl: 'https://www.notion.so/profile/integrations',
      },
      {
        step: 2,
        title: 'Draft & Host Privacy Policy + Terms URLs',
        owner: 'agent',
        detail: 'Generate Privacy Policy and Terms of Use pages required to unlock Notion Public distribution.',
      },
      {
        step: 3,
        title: 'Switch Distribution to Public & Add Redirect URI',
        owner: 'human',
        detail: 'Under Distribution, toggle to Public, fill in company/redirect details, and copy OAuth client ID & secret.',
      },
      {
        step: 4,
        title: 'Configure Basic Auth Token Exchange',
        owner: 'agent',
        detail: 'Implement POST https://api.notion.com/v1/oauth/token with `Authorization: Basic ...` header and `owner=user` query param.',
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Draft Privacy Policy and Terms of Service pages required for Public OAuth toggle.',
        'Generate the exact authorize URL with `owner=user` and `response_type=code`.',
        'Implement the HTTP Basic Auth token exchange client.',
      ],
      humanMustDo: [
        'Authenticate in Notion and create the integration under your workspace.',
        'Toggle Distribution to Public and copy the generated OAuth Client Secret.',
      ],
    },
    evidence: [
      {
        sourceUrl: 'https://api.notion.com/v1/oauth/authorize',
        type: 'live_probe',
        status: 'verified',
        note: 'HTTP 302 live response confirmed on Notion OAuth authorize endpoint.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
      {
        sourceUrl: 'https://developers.notion.com/docs/authorization',
        type: 'official_docs',
        status: 'verified',
        note: 'Confirmed Basic Auth token exchange and Public integration requirements.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
    ],
    uncertainties: [
      'Optional Notion Integration Gallery listing review times were not tested.',
    ],
    generatedBy: 'curated',
    createdAt: '2026-12-08T19:48:00Z',
    updatedAt: '2026-12-08T19:48:00Z',
  },
  {
    slug: 'slack',
    name: 'Slack',
    category: 'Communication',
    website: 'https://slack.com',
    developerPortalUrl: 'https://api.slack.com/apps',
    docsUrl: 'https://api.slack.com/authentication/oauth-v2',
    difficulty: 'moderate',
    setupTimeEstimate: '15–25 minutes',
    approvalWaitEstimate: 'Instant for direct install; 1–2 weeks for Slack App Directory',
    costEstimate: 'Free',
    summary:
      'Fast to build and test via direct "Add to Slack" links, but requires a thorough Slack App Directory review (1–2 weeks) for public marketplace listing.',
    tldr: 'You can distribute to external workspaces via your own OAuth link immediately, but Slack App Directory approval takes 1–2 weeks and enforces strict scope minimization.',
    oauthEndpoints: {
      authorizationUrl: 'https://slack.com/oauth/v2/authorize',
      tokenUrl: 'https://slack.com/api/oauth.v2.access',
      discoveryUrl: 'https://slack.com/.well-known/openid-configuration',
      pkceSupported: false,
      refreshTokens: true,
    },
    sampleScopes: ['channels:read', 'chat:write', 'users:read', 'im:history'],
    keyNuances: [
      'Slack v2 OAuth separates Bot scopes (`scope=`) from User scopes (`user_scope=`), returning `xoxb-` and `xoxp-` tokens respectively.',
      'All Redirect URLs must use HTTPS (no `http://localhost` without a tunnel like ngrok or local TLS).',
      'You can configure your app via a declarative YAML/JSON App Manifest to speed up repeatable setups.',
      'Token Rotation is optional; if enabled, access tokens expire every 12 hours and require refresh token handling.',
    ],
    approvalBlockers: [
      {
        title: 'Over-broad Scopes Rejected in Directory Review',
        severity: 'high',
        detail:
          'Slack reviewers routinely reject apps requesting `channels:history`, `admin`, or `files:read` without clear user-facing justification.',
        mitigation: 'Start with minimal scopes (e.g., `chat:write`, `app_mentions:read`) and prepare a short screencast + written justification per scope.',
      },
      {
        title: 'HTTPS-Only Redirect URI Enforcement',
        severity: 'medium',
        detail: 'Slack rejects plain `http://` redirect URLs in the portal, slowing down local agent testing.',
        mitigation: 'Use an HTTPS tunnel (ngrok/Cloudflare Tunnel) during local development.',
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: 'Generate Slack App Manifest',
        owner: 'agent',
        detail: 'Create a JSON/YAML Slack App Manifest pre-populated with minimal bot/user scopes and redirect URLs.',
      },
      {
        step: 2,
        title: 'Create App from Manifest in Slack Portal',
        owner: 'human',
        detail: 'Go to api.slack.com/apps → Create New App → From an app manifest, paste the manifest, and install to your dev workspace.',
        actionUrl: 'https://api.slack.com/apps',
      },
      {
        step: 3,
        title: 'Enable Public Distribution & Copy Client Credentials',
        owner: 'human',
        detail: 'Under "Manage Distribution", complete the checklist (remove hardcoded tokens, set HTTPS redirect) and activate public distribution.',
      },
      {
        step: 4,
        title: 'Prepare Scope Justifications for Directory Review (Optional)',
        owner: 'agent',
        detail: 'If submitting to the Slack App Directory, draft per-scope justification copy and test instructions for reviewers.',
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Generate a valid Slack App Manifest JSON/YAML with exact minimal scopes.',
        'Verify Slack OpenID discovery metadata and build v2 OAuth URLs.',
        'Draft scope-by-scope reviewer justifications and privacy/support docs.',
      ],
      humanMustDo: [
        'Log into Slack workspace to create the app and copy Client ID, Client Secret, and Signing Secret.',
        'Record a demo video and submit the app if applying to the public Slack App Directory.',
      ],
    },
    evidence: [
      {
        sourceUrl: 'https://slack.com/.well-known/openid-configuration',
        type: 'live_probe',
        status: 'verified',
        note: 'HTTP 200; OpenID Connect discovery metadata verified live.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
      {
        sourceUrl: 'https://api.slack.com/authentication/oauth-v2',
        type: 'official_docs',
        status: 'verified',
        note: 'Confirmed v2 OAuth authorize/token endpoints and bot vs. user scopes.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
    ],
    uncertainties: [
      'Actual Slack App Directory review queue duration fluctuates between 1 and 3 weeks depending on scope sensitivity.',
    ],
    generatedBy: 'curated',
    createdAt: '2026-12-08T19:48:00Z',
    updatedAt: '2026-12-08T19:48:00Z',
  },
  {
    slug: 'hubspot',
    name: 'HubSpot',
    category: 'CRM',
    website: 'https://www.hubspot.com',
    developerPortalUrl: 'https://developers.hubspot.com/',
    docsUrl: 'https://developers.hubspot.com/docs/api/oauth-quickstart-guide',
    difficulty: 'moderate',
    setupTimeEstimate: '15–25 minutes',
    approvalWaitEstimate: 'Instant for direct install; 1–3 weeks for App Marketplace listing',
    costEstimate: 'Free (Developer Account)',
    summary:
      'Requires a dedicated HubSpot Developer Account (separate from a normal CRM portal). Direct OAuth installs work immediately; Marketplace listing adds review.',
    tldr: 'Watch out for HubSpot’s split between Developer Accounts and Test Portals, plus `optional_scope` handling for users on different HubSpot tiers.',
    oauthEndpoints: {
      authorizationUrl: 'https://app.hubspot.com/oauth/authorize',
      tokenUrl: 'https://api.hubapi.com/oauth/v1/token',
      pkceSupported: false,
      refreshTokens: true,
    },
    sampleScopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write', 'crm.objects.deals.read'],
    keyNuances: [
      'You must create a HubSpot App Developer Account (free) to register OAuth apps, plus a separate Developer Test Account to test installs.',
      'Users on Starter/Free HubSpot plans may lack permissions for Enterprise scopes—pass non-essential scopes in `optional_scope` instead of `scope` so authorization does not fail.',
      'Access tokens expire in 30 minutes; refresh tokens are long-lived and must be stored.',
    ],
    approvalBlockers: [
      {
        title: 'Missing `optional_scope` Causes Consent Failures on Lower Plans',
        severity: 'medium',
        detail: 'If your agent requests a scope unavailable on the user’s HubSpot tier in `scope`, HubSpot blocks the entire OAuth flow.',
        mitigation: 'Move tier-dependent scopes into `optional_scope` and check granted scopes after token exchange.',
      },
      {
        title: 'HubSpot Marketplace Certification Requirements',
        severity: 'medium',
        detail: 'Listing on the HubSpot App Marketplace requires 3+ active installs, security/UX review, and a demo video.',
        mitigation: 'Launch with direct OAuth install links first to gather initial active installs before applying.',
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: 'Create HubSpot Developer Account & Test Portal',
        owner: 'human',
        detail: 'Sign up at developers.hubspot.com and create a Developer Test Account for sandbox testing.',
        actionUrl: 'https://developers.hubspot.com/',
      },
      {
        step: 2,
        title: 'Create Public App & Configure Scopes',
        owner: 'shared',
        detail: 'In your Developer Account, create an app, set the Redirect URL, and select required vs. optional CRM scopes.',
      },
      {
        step: 3,
        title: 'Implement 30-Minute Token Refresh Loop',
        owner: 'agent',
        detail: 'Build automatic refresh against https://api.hubapi.com/oauth/v1/token since access tokens expire every 30 minutes.',
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Classify requested HubSpot scopes into required `scope` vs `optional_scope`.',
        'Verify the HubSpot authorize endpoint and scaffold 30-minute token refresh logic.',
      ],
      humanMustDo: [
        'Create the HubSpot Developer Account and Developer Test Account.',
        'Copy Client ID and Client Secret from the Auth tab of the app.',
      ],
    },
    evidence: [
      {
        sourceUrl: 'https://app.hubspot.com/oauth/authorize',
        type: 'live_probe',
        status: 'verified',
        note: 'HTTP 200 live response confirmed on HubSpot OAuth authorize endpoint.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
      {
        sourceUrl: 'https://developers.hubspot.com/docs/api/oauth-quickstart-guide',
        type: 'official_docs',
        status: 'verified',
        note: 'HTTP 301 redirect to current HubSpot OAuth quickstart docs confirmed.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
    ],
    uncertainties: [
      'HubSpot App Marketplace certification SLA depends on review queue and requires 3+ active customer installs.',
    ],
    generatedBy: 'curated',
    createdAt: '2026-12-08T19:48:00Z',
    updatedAt: '2026-12-08T19:48:00Z',
  },
  {
    slug: 'google-workspace',
    name: 'Google Workspace (Gmail / Drive)',
    category: 'Productivity & Email',
    website: 'https://workspace.google.com',
    developerPortalUrl: 'https://console.cloud.google.com/apis/credentials',
    docsUrl: 'https://developers.google.com/identity/protocols/oauth2',
    difficulty: 'hard',
    setupTimeEstimate: '30–45 minutes (initial testing)',
    approvalWaitEstimate: '4–8+ weeks for restricted scopes (Gmail, Drive)',
    costEstimate: '$500–$4,500+ (CASA Tier 2/3 Security Audit for restricted scopes)',
    summary:
      'Easy to prototype in Testing mode (up to 100 test users), but launching an AI agent with Gmail or Drive access to external users triggers Google App Verification and a mandatory paid CASA security audit.',
    tldr: 'Biggest hidden trap for AI agents: restricted scopes (`gmail.readonly`, `drive`) require Google Verification + an annual CASA security assessment costing $500–$4,500+ and weeks of lead time.',
    oauthEndpoints: {
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      discoveryUrl: 'https://accounts.google.com/.well-known/openid-configuration',
      pkceSupported: true,
      refreshTokens: true,
    },
    sampleScopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/drive.file',
    ],
    keyNuances: [
      'In "Testing" publishing status, you are capped at 100 manually listed test users AND refresh tokens expire every 7 days!',
      'Using `drive.file` (per-file picker access) is a non-restricted/sensitive scope and avoids the full CASA audit required by broad `drive` or `gmail.readonly` scopes.',
      'Google requires domain ownership verification via Google Search Console for your homepage and privacy policy domains.',
      'You must pass `access_type=offline` and `prompt=consent` to reliably receive a refresh token on first authorization.',
    ],
    approvalBlockers: [
      {
        title: 'CASA Tier 2 / Tier 3 Security Assessment (Restricted Scopes)',
        severity: 'high',
        detail:
          'Any app requesting restricted scopes (like `gmail.readonly`, `gmail.modify`, or full `drive`) must pass a Cloud Application Security Assessment (CASA) by a Google-authorized lab.',
        mitigation:
          'Start with non-restricted scopes (`drive.file`, `calendar.events` if possible), or budget 4–8 weeks and $500–$4,500+ for CASA before launch.',
      },
      {
        title: '7-Day Refresh Token Expiry in Testing Mode',
        severity: 'medium',
        detail: 'While your OAuth consent screen is in Testing status, Google revokes refresh tokens after 7 days.',
        mitigation: 'Expect users/testers to re-authenticate weekly until Google App Verification is completed.',
      },
      {
        title: 'Unverified App Warning Screen & 100-User Cap',
        severity: 'high',
        detail: 'Publishing without verification shows an alarming "Google hasn’t verified this app" screen and caps users.',
        mitigation: 'Submit verification with a YouTube demo video showing the OAuth consent screen and exact scope usage.',
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: 'Create GCP Project & Enable Specific APIs',
        owner: 'human',
        detail: 'In Google Cloud Console, create a project and enable Gmail API / Calendar API / Drive API.',
        actionUrl: 'https://console.cloud.google.com/apis/credentials',
      },
      {
        step: 2,
        title: 'Configure OAuth Consent Screen & Verify Domain',
        owner: 'shared',
        detail: 'Set app name, support email, authorized domain (verified in Google Search Console), and Privacy Policy URL.',
      },
      {
        step: 3,
        title: 'Audit & Minimize Scopes Before Verification',
        owner: 'agent',
        detail: 'Check whether `drive.file` or `gmail.send` can replace restricted scopes to avoid CASA.',
      },
      {
        step: 4,
        title: 'Prepare Verification Video & CASA Assessment',
        owner: 'human',
        detail: 'Record an unedited YouTube screencast showing the full OAuth flow and complete CASA if using restricted scopes.',
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Fetch live Google OpenID discovery metadata and validate PKCE/offline refresh parameters.',
        'Flag restricted vs. sensitive vs. non-sensitive scopes so you know if CASA is triggered.',
        'Draft scope justification text and privacy policy disclosures.',
      ],
      humanMustDo: [
        'Verify domain ownership in Google Search Console.',
        'Record the required YouTube screencast demonstrating OAuth consent & API usage.',
        'Pay for and complete the third-party CASA security assessment (if using restricted scopes).',
      ],
    },
    evidence: [
      {
        sourceUrl: 'https://accounts.google.com/.well-known/openid-configuration',
        type: 'live_probe',
        status: 'verified',
        note: 'HTTP 200; live OpenID Connect discovery confirmed authorization_endpoint, token_endpoint, and PKCE support.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
      {
        sourceUrl: 'https://developers.google.com/identity/protocols/oauth2',
        type: 'official_docs',
        status: 'verified',
        note: 'HTTP 200; confirmed OAuth 2.0 protocol and verification requirements.',
        checkedAt: '2026-12-08T19:48:00Z',
      },
    ],
    uncertainties: [
      'Exact CASA lab pricing ($500–$4,500+) depends on chosen authorized assessor and app architecture.',
    ],
    generatedBy: 'curated',
    createdAt: '2026-12-08T19:48:00Z',
    updatedAt: '2026-12-08T19:48:00Z',
  },
];
