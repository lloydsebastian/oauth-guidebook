import { getGuideBySlug, saveGeneratedGuide } from '@/lib/store';
import {
  AgentProgressEvent,
  DifficultyTier,
  EvidenceItem,
  OAuthGuide,
} from '@/lib/types';

interface ProbeResult {
  website: string;
  developerPortalUrl: string;
  docsUrl: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  discoveryUrl?: string;
  pkceSupported?: boolean;
  sampleScopes: string[];
  evidence: EvidenceItem[];
  extractedText: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .replace(/\.(com|io|app|so|co|org|net|dev|ai)$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTitleCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function parseTarget(query: string): {
  name: string;
  slug: string;
  candidateDomains: string[];
} {
  const trimmed = query.trim();
  const isUrl = /^https?:\/\//i.test(trimmed) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed);

  if (isUrl) {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const u = new URL(withProto);
      const host = u.hostname.replace(/^www\./, '');
      const slug = slugify(host);
      return {
        name: toTitleCase(slug),
        slug,
        candidateDomains: [host],
      };
    } catch {
      // fall through
    }
  }

  const slug = slugify(trimmed);
  const compact = slug.replace(/-/g, '');
  return {
    name: trimmed.length <= 24 ? toTitleCase(slug) : trimmed,
    slug,
    candidateDomains: [`${compact}.com`, `${compact}.app`, `${compact}.io`],
  };
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'OAuthGuidebookAgent/1.0 (+https://github.com/lloydsebastian/oauth-guidebook)',
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
    });
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function probeDomain(
  candidateDomains: string[],
  emit: (ev: AgentProgressEvent) => void
): Promise<ProbeResult> {
  const now = new Date().toISOString();
  const evidence: EvidenceItem[] = [];
  let activeDomain = candidateDomains[0];

  for (const domain of candidateDomains) {
    const res = await fetchWithTimeout(`https://${domain}`);
    if (res && res.status < 500) {
      activeDomain = domain;
      evidence.push({
        sourceUrl: res.url || `https://${domain}`,
        type: 'portal_check',
        status: 'verified',
        note: `Primary domain reachable (HTTP ${res.status}).`,
        checkedAt: now,
      });
      break;
    }
  }

  emit({
    stage: 'probe',
    message: `Probing OAuth 2.0 / OIDC discovery endpoints on ${activeDomain}...`,
  });

  let authorizationUrl: string | undefined;
  let tokenUrl: string | undefined;
  let discoveryUrl: string | undefined;
  let pkceSupported: boolean | undefined;
  let sampleScopes: string[] = [];

  const discoveryHosts = [
    `https://${activeDomain}`,
    `https://api.${activeDomain}`,
    `https://accounts.${activeDomain}`,
    `https://auth.${activeDomain}`,
  ];
  const discoveryPaths = [
    '/.well-known/oauth-authorization-server',
    '/.well-known/openid-configuration',
  ];

  for (const host of discoveryHosts) {
    if (discoveryUrl) break;
    for (const p of discoveryPaths) {
      const target = `${host}${p}`;
      const res = await fetchWithTimeout(target, 3500);
      if (res && res.ok) {
        try {
          const data = (await res.json()) as Record<string, unknown>;
          if (
            typeof data.authorization_endpoint === 'string' ||
            typeof data.token_endpoint === 'string'
          ) {
            discoveryUrl = target;
            authorizationUrl =
              typeof data.authorization_endpoint === 'string'
                ? data.authorization_endpoint
                : undefined;
            tokenUrl =
              typeof data.token_endpoint === 'string' ? data.token_endpoint : undefined;
            if (Array.isArray(data.code_challenge_methods_supported)) {
              pkceSupported = data.code_challenge_methods_supported.includes('S256');
            }
            if (Array.isArray(data.scopes_supported)) {
              sampleScopes = data.scopes_supported
                .filter((s): s is string => typeof s === 'string')
                .slice(0, 6);
            }
            evidence.push({
              sourceUrl: target,
              type: 'live_probe',
              status: 'verified',
              note: `Live OAuth/OIDC discovery JSON found (HTTP 200). Extracted endpoints${
                pkceSupported ? ' and PKCE S256 support' : ''
              }.`,
              checkedAt: now,
            });
            break;
          }
        } catch {
          // Not valid JSON
        }
      }
    }
  }

  emit({
    stage: 'analyze',
    message: `Checking developer portal and documentation URLs for ${activeDomain}...`,
  });

  const portalCandidates = [
    `https://developers.${activeDomain}`,
    `https://developer.${activeDomain}`,
    `https://api.${activeDomain}/docs`,
    `https://${activeDomain}/developers`,
    `https://${activeDomain}/docs`,
  ];

  let developerPortalUrl = `https://developers.${activeDomain}`;
  let docsUrl = `https://developers.${activeDomain}`;
  const extractedChunks: string[] = [];

  for (const url of portalCandidates) {
    const res = await fetchWithTimeout(url, 4000);
    if (res && res.ok) {
      const finalUrl = res.url || url;
      if (developerPortalUrl.startsWith(`https://developers.${activeDomain}`) && url !== developerPortalUrl) {
        developerPortalUrl = finalUrl;
      }
      docsUrl = finalUrl;
      const html = await res.text();
      const text = stripHtml(html).slice(0, 3500);
      extractedChunks.push(`Source ${finalUrl}: ${text}`);
      evidence.push({
        sourceUrl: finalUrl,
        type: 'official_docs',
        status: 'verified',
        note: `Developer portal/docs reachable (HTTP ${res.status}).`,
        checkedAt: now,
      });
      if (extractedChunks.length >= 2) break;
    }
  }

  return {
    website: `https://${activeDomain}`,
    developerPortalUrl,
    docsUrl,
    authorizationUrl,
    tokenUrl,
    discoveryUrl,
    pkceSupported,
    sampleScopes,
    evidence,
    extractedText: extractedChunks.join('\n\n'),
  };
}

async function synthesizeWithLlm(
  name: string,
  slug: string,
  probe: ProbeResult
): Promise<OAuthGuide | null> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) return null;

  const prompt = `You are an OAuth integration researcher helping an AI agent developer understand how to set up and launch an OAuth app for "${name}".

Live probe findings (ONLY treat these URLs as verified; do not invent verification):
- Website: ${probe.website}
- Developer Portal: ${probe.developerPortalUrl}
- Docs URL: ${probe.docsUrl}
- Discovery URL: ${probe.discoveryUrl ?? 'Not found at standard .well-known paths'}
- Authorization URL: ${probe.authorizationUrl ?? 'Not discovered via .well-known'}
- Token URL: ${probe.tokenUrl ?? 'Not discovered via .well-known'}
- PKCE Supported: ${probe.pkceSupported ?? 'Unknown'}
- Sample Scopes: ${probe.sampleScopes.join(', ') || 'None discovered'}
- Extracted Portal Text: ${probe.extractedText.slice(0, 4000) || 'No portal HTML text extracted'}

Return ONLY valid JSON matching this TypeScript shape:
{
  "category": string,
  "difficulty": "easy" | "moderate" | "hard" | "enterprise",
  "setupTimeEstimate": string,
  "approvalWaitEstimate": string,
  "costEstimate": string,
  "summary": string,
  "tldr": string,
  "oauthEndpoints": {
    "authorizationUrl": string,
    "tokenUrl": string,
    "discoveryUrl": string | undefined,
    "pkceSupported": boolean,
    "refreshTokens": boolean
  },
  "sampleScopes": string[],
  "keyNuances": string[],
  "approvalBlockers": [{"title": string, "severity": "low"|"medium"|"high", "detail": string, "mitigation": string}],
  "setupSteps": [{"step": number, "title": string, "owner": "agent"|"human"|"shared", "detail": string, "actionUrl"?: string}],
  "agentVsHuman": {"agentCanDo": string[], "humanMustDo": string[]},
  "uncertainties": string[]
}`;

  try {
    let rawJsonText = '';
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      }
    } else if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        rawJsonText = data?.choices?.[0]?.message?.content ?? '';
      }
    }

    if (!rawJsonText) return null;
    const parsed = JSON.parse(rawJsonText);
    const now = new Date().toISOString();

    return {
      slug,
      name,
      category: parsed.category || 'SaaS / API',
      website: probe.website,
      developerPortalUrl: probe.developerPortalUrl,
      docsUrl: probe.docsUrl,
      difficulty: (['easy', 'moderate', 'hard', 'enterprise'].includes(parsed.difficulty)
        ? parsed.difficulty
        : 'moderate') as DifficultyTier,
      setupTimeEstimate: parsed.setupTimeEstimate || '15–30 minutes',
      approvalWaitEstimate:
        parsed.approvalWaitEstimate || 'Unknown (verify in developer portal)',
      costEstimate: parsed.costEstimate || 'Free developer registration (verify tier limits)',
      summary: parsed.summary || `OAuth 2.0 setup guide for ${name}.`,
      tldr: parsed.tldr || `Live-researched OAuth guide for ${name}.`,
      oauthEndpoints: {
        authorizationUrl:
          probe.authorizationUrl || parsed.oauthEndpoints?.authorizationUrl,
        tokenUrl: probe.tokenUrl || parsed.oauthEndpoints?.tokenUrl,
        discoveryUrl: probe.discoveryUrl || parsed.oauthEndpoints?.discoveryUrl,
        pkceSupported: probe.pkceSupported ?? parsed.oauthEndpoints?.pkceSupported,
        refreshTokens: parsed.oauthEndpoints?.refreshTokens,
      },
      sampleScopes:
        probe.sampleScopes.length > 0
          ? probe.sampleScopes
          : parsed.sampleScopes || [],
      keyNuances: parsed.keyNuances || [],
      approvalBlockers: parsed.approvalBlockers || [],
      setupSteps: parsed.setupSteps || [],
      agentVsHuman: parsed.agentVsHuman || { agentCanDo: [], humanMustDo: [] },
      evidence: probe.evidence,
      uncertainties: parsed.uncertainties || [],
      generatedBy: 'live_agent_llm',
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

function buildProbeOnlyGuide(
  name: string,
  slug: string,
  probe: ProbeResult
): OAuthGuide {
  const now = new Date().toISOString();
  const hasDiscovery = Boolean(probe.discoveryUrl);
  const mentionsReview = /review|approval|marketplace|verify|verification/i.test(
    probe.extractedText
  );

  const difficulty: DifficultyTier = mentionsReview ? 'moderate' : 'easy';

  return {
    slug,
    name,
    category: 'Live Researched App',
    website: probe.website,
    developerPortalUrl: probe.developerPortalUrl,
    docsUrl: probe.docsUrl,
    difficulty,
    setupTimeEstimate: '15–30 minutes (estimated)',
    approvalWaitEstimate: mentionsReview
      ? 'Possible app review detected in docs — check portal before launch'
      : 'Unverified (no automated review SLA found in public probe)',
    costEstimate: 'Unverified (typically free developer account)',
    summary: `Live-generated OAuth guide for ${name} built from automated HTTP discovery and developer portal checks.`,
    tldr: hasDiscovery
      ? `${name} exposes a live OAuth/OIDC discovery endpoint (${probe.discoveryUrl}), making endpoint configuration straightforward.`
      : `${name} did not expose a standard .well-known OAuth discovery endpoint; check ${probe.developerPortalUrl} for manual authorize/token URLs.`,
    oauthEndpoints: {
      authorizationUrl: probe.authorizationUrl,
      tokenUrl: probe.tokenUrl,
      discoveryUrl: probe.discoveryUrl,
      pkceSupported: probe.pkceSupported,
    },
    sampleScopes: probe.sampleScopes,
    keyNuances: [
      hasDiscovery
        ? `Standard discovery metadata is published at ${probe.discoveryUrl}.`
        : 'No public /.well-known/oauth-authorization-server or openid-configuration endpoint responded.',
      probe.pkceSupported
        ? 'PKCE (S256) is advertised in live discovery metadata.'
        : 'PKCE support could not be confirmed from public discovery metadata.',
      'Running in No-Key Probe Mode: set GEMINI_API_KEY or OPENAI_API_KEY in .env.local for deeper doc synthesis.',
    ],
    approvalBlockers: [
      {
        title: 'Authenticated Portal Inspection Required',
        severity: 'medium',
        detail:
          'Public HTTP probes cannot log into the provider’s developer console to inspect exact app review forms, test-user caps, or restricted scope tiers.',
        mitigation: `Open ${probe.developerPortalUrl} to verify whether public distribution requires a review queue or business verification.`,
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: `Open ${name} Developer Portal`,
        owner: 'human',
        detail: `Sign in to ${probe.developerPortalUrl} and locate OAuth / App registration settings.`,
        actionUrl: probe.developerPortalUrl,
      },
      {
        step: 2,
        title: 'Configure Redirect URI & Minimal Scopes',
        owner: 'shared',
        detail:
          'Register your agent callback URL and select only the minimum scopes needed for your agent.',
      },
      {
        step: 3,
        title: 'Wire OAuth Endpoints into Agent',
        owner: 'agent',
        detail: hasDiscovery
          ? `Use discovered endpoints (${probe.authorizationUrl ?? 'see discovery URL'}) and test authorization code exchange.`
          : `Extract authorize and token URLs from ${probe.docsUrl} and test token exchange.`,
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Probe /.well-known OAuth/OIDC discovery endpoints and verify live reachability.',
        'Generate OAuth authorization URLs and token exchange boilerplate.',
      ],
      humanMustDo: [
        `Log into ${probe.developerPortalUrl} to create the OAuth app and copy Client ID / Secret.`,
        'Complete any required app review, demo video, or business verification.',
      ],
    },
    evidence: probe.evidence,
    uncertainties: [
      'Exact approval wait time and restricted-scope policies require authenticated portal inspection or LLM doc synthesis.',
      ...(hasDiscovery
        ? []
        : ['Authorization and token URLs were not exposed at standard .well-known endpoints.']),
    ],
    generatedBy: 'live_agent_probe',
    createdAt: now,
    updatedAt: now,
  };
}

export async function runLiveOAuthResearch(
  query: string,
  emit: (ev: AgentProgressEvent) => void
): Promise<OAuthGuide> {
  const { name, slug, candidateDomains } = parseTarget(query);

  emit({
    stage: 'discover',
    message: `Resolving target "${name}" (${candidateDomains.join(', ')})...`,
  });

  const existing = getGuideBySlug(slug);
  if (existing && existing.generatedBy === 'curated') {
    emit({
      stage: 'probe',
      message: `Found curated guide for ${existing.name}; running fresh live endpoint check...`,
    });
  }

  const probe = await probeDomain(candidateDomains, emit);

  emit({
    stage: 'synthesize',
    message:
      process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY
        ? `Synthesizing guide for ${name} using LLM + live probe evidence...`
        : `Synthesizing guide for ${name} from live HTTP probes (No-Key Probe Mode)...`,
  });

  const llmGuide = await synthesizeWithLlm(name, slug, probe);
  const finalGuide = llmGuide ?? buildProbeOnlyGuide(name, slug, probe);

  saveGeneratedGuide(finalGuide);

  emit({
    stage: 'done',
    message: `Guide ready for ${finalGuide.name}!`,
    guide: finalGuide,
  });

  return finalGuide;
}
