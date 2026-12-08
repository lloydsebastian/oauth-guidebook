import { deleteGeneratedGuide, getGuideBySlug, saveGeneratedGuide } from '@/lib/store';
import {
  AgentProgressEvent,
  DifficultyTier,
  EvidenceItem,
  OAuthGuide,
} from '@/lib/types';

interface ProbeResult {
  domainReachable: boolean;
  website: string;
  developerPortalUrl?: string;
  docsUrl?: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  discoveryUrl?: string;
  pkceSupported?: boolean;
  sampleScopes: string[];
  evidence: EvidenceItem[];
  extractedText: string;
}

const GENERIC_NON_APP_TERMS = new Set([
  'crm',
  'erp',
  'email',
  'mail',
  'chat',
  'calendar',
  'database',
  'db',
  'api',
  'oauth',
  'app',
  'apps',
  'test',
  'testing',
  'hello',
  'world',
  'asdf',
  'qwerty',
  'foo',
  'bar',
  'example',
  'none',
  'null',
  'undefined',
]);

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

const KNOWN_APP_DOMAINS: Record<string, string[]> = {
  telegram: ['telegram.org', 'core.telegram.org'],
  linear: ['linear.app'],
  notion: ['notion.so'],
  twitch: ['twitch.tv'],
  zoom: ['zoom.us'],
  atlassian: ['atlassian.com'],
  jira: ['atlassian.com'],
  confluence: ['atlassian.com'],
  salesforce: ['salesforce.com'],
  airtable: ['airtable.com'],
  figma: ['figma.com'],
  discord: ['discord.com'],
  stripe: ['stripe.com'],
  dropbox: ['dropbox.com'],
};

function parseTarget(query: string): {
  name: string;
  slug: string;
  candidateDomains: string[];
  isUrl: boolean;
} {
  const trimmed = query.trim();
  const isUrl =
    /^https?:\/\//i.test(trimmed) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed);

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
        isUrl: true,
      };
    } catch {
      // fall through
    }
  }

  const slug = slugify(trimmed);
  const compact = slug.replace(/-/g, '');
  const known = KNOWN_APP_DOMAINS[slug];
  return {
    name: trimmed.length <= 24 ? toTitleCase(slug) : trimmed,
    slug,
    candidateDomains: known ?? [
      `${compact}.com`,
      `${compact}.org`,
      `${compact}.app`,
      `${compact}.io`,
      `${compact}.dev`,
    ],
    isUrl: false,
  };
}

async function resolveTargetWithLlm(
  query: string,
  signal?: AbortSignal
): Promise<{
  name?: string;
  domains?: string[];
  docsUrl?: string;
  notFoundReason?: string;
} | null> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) return null;

  const prompt = `Identify the official software product or online service for the user query: "${query}".
If this is NOT a real software product/service (e.g. gibberish or a generic word), return:
{"notFound": true, "reason": "Brief explanation."}
Otherwise return ONLY valid JSON:
{"notFound": false, "name": "Official App Name", "domain": "official-domain.com", "docsUrl": "https://official-developer-docs-url"}`;

  try {
    let raw = '';
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      }
    } else if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal,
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
        raw = data?.choices?.[0]?.message?.content ?? '';
      }
    }

    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.notFound) {
      return { notFoundReason: parsed.reason || `"${query}" is not a recognized app.` };
    }
    const domain =
      typeof parsed.domain === 'string'
        ? parsed.domain.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
        : undefined;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      domains: domain ? [domain] : undefined,
      docsUrl: typeof parsed.docsUrl === 'string' ? parsed.docsUrl : undefined,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return null;
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException('Generation cancelled by user', 'AbortError');
  }
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500,
  signal?: AbortSignal
): Promise<Response | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'OAuthGuidebookAgent/1.0 (+https://github.com/lloydsebastian/oauth-guidebook)',
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
    });
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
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
  emit: (ev: AgentProgressEvent) => void,
  signal?: AbortSignal,
  hintDocsUrl?: string
): Promise<ProbeResult> {
  const now = new Date().toISOString();
  const evidence: EvidenceItem[] = [];
  const seenEvidence = new Set<string>();
  const addEvidence = (item: EvidenceItem) => {
    const key = `${item.type}:${item.sourceUrl}`;
    if (seenEvidence.has(key)) return;
    seenEvidence.add(key);
    evidence.push(item);
  };

  let activeDomain = candidateDomains[0];
  let domainReachable = false;

  for (const domain of candidateDomains) {
    throwIfAborted(signal);
    const res = await fetchWithTimeout(`https://${domain}`, 4000, signal);
    if (res && res.status < 500) {
      activeDomain = domain;
      domainReachable = true;
      addEvidence({
        sourceUrl: res.url || `https://${domain}`,
        type: 'portal_check',
        status: 'verified',
        note: `Primary domain reachable (HTTP ${res.status}).`,
        checkedAt: now,
      });
      break;
    }
  }

  throwIfAborted(signal);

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
      throwIfAborted(signal);
      const target = `${host}${p}`;
      const res = await fetchWithTimeout(target, 3500, signal);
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
              typeof data.token_endpoint === 'string'
                ? data.token_endpoint
                : undefined;
            if (Array.isArray(data.code_challenge_methods_supported)) {
              pkceSupported = data.code_challenge_methods_supported.includes('S256');
            }
            if (Array.isArray(data.scopes_supported)) {
              sampleScopes = data.scopes_supported
                .filter((s): s is string => typeof s === 'string')
                .slice(0, 6);
            }
            addEvidence({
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

  throwIfAborted(signal);

  emit({
    stage: 'analyze',
    message: `Checking developer portal and documentation URLs for ${activeDomain}...`,
  });

  const portalCandidates = [
    ...(hintDocsUrl ? [hintDocsUrl] : []),
    `https://core.${activeDomain}`,
    `https://developers.${activeDomain}`,
    `https://developer.${activeDomain}`,
    `https://api.${activeDomain}/docs`,
    `https://${activeDomain}/developers`,
    `https://${activeDomain}/docs`,
  ];

  let developerPortalUrl: string | undefined;
  let docsUrl: string | undefined;
  const extractedChunks: string[] = [];

  for (const url of portalCandidates) {
    throwIfAborted(signal);
    const res = await fetchWithTimeout(url, 4000, signal);
    if (res && res.ok) {
      const finalUrl = res.url || url;
      try {
        const reqPath = new URL(url).pathname;
        const finalObj = new URL(finalUrl);
        // Ignore if a /developers or /docs path just redirected back to the marketing homepage
        if (
          (reqPath === '/developers' || reqPath === '/docs') &&
          finalObj.pathname === '/' &&
          !finalObj.hostname.startsWith('developers.') &&
          !finalObj.hostname.startsWith('developer.') &&
          !finalObj.hostname.startsWith('core.')
        ) {
          continue;
        }
      } catch {
        // Ignore URL parse error
      }

      if (!developerPortalUrl) developerPortalUrl = finalUrl;
      docsUrl = finalUrl;
      const html = await res.text();
      const text = stripHtml(html).slice(0, 3500);
      extractedChunks.push(`Source ${finalUrl}: ${text}`);
      addEvidence({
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
    domainReachable,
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
  probe: ProbeResult,
  signal?: AbortSignal
): Promise<{ guide?: OAuthGuide; notFoundReason?: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) return null;

  throwIfAborted(signal);

  const prompt = `You are an OAuth integration researcher helping an AI agent developer understand how to set up and launch an OAuth app for "${name}".

First, check if "${name}" is a real software product/service that offers a developer OAuth 2.0 integration.
If "${name}" is NOT a real app/service (e.g., a generic category like "crm", gibberish, or a product with no public OAuth developer platform), return ONLY:
{"notFound": true, "reason": "Clear 1-sentence explanation of why no OAuth guide can be generated for this query."}

Otherwise, use these live probe findings (ONLY treat these URLs as verified; do not invent verification):
- Website: ${probe.website} (reachable: ${probe.domainReachable})
- Developer Portal: ${probe.developerPortalUrl ?? 'Not found'}
- Docs URL: ${probe.docsUrl ?? 'Not found'}
- Discovery URL: ${probe.discoveryUrl ?? 'Not found at standard .well-known paths'}
- Authorization URL: ${probe.authorizationUrl ?? 'Not discovered via .well-known'}
- Token URL: ${probe.tokenUrl ?? 'Not discovered via .well-known'}
- PKCE Supported: ${probe.pkceSupported ?? 'Unknown'}
- Sample Scopes: ${probe.sampleScopes.join(', ') || 'None discovered'}
- Extracted Portal Text: ${probe.extractedText.slice(0, 4000) || 'No portal HTML text extracted'}

Return ONLY valid JSON matching this TypeScript shape:
{
  "notFound": false,
  "category": string,
  "developerPortalUrl": string,
  "docsUrl": string,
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
          signal,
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
        signal,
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

    if (parsed.notFound) {
      return {
        notFoundReason:
          parsed.reason ||
          `"${name}" does not appear to be a supported app with a public OAuth 2.0 integration.`,
      };
    }

    const now = new Date().toISOString();
    const guide: OAuthGuide = {
      slug,
      name,
      category: parsed.category || 'SaaS / API',
      website: probe.website,
      developerPortalUrl:
        probe.developerPortalUrl || parsed.developerPortalUrl || probe.website,
      docsUrl: probe.docsUrl || parsed.docsUrl || probe.website,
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

    return { guide };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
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
  const portalUrl = probe.developerPortalUrl || probe.docsUrl || probe.website;
  const docsUrl = probe.docsUrl || probe.developerPortalUrl || probe.website;
  const mentionsReview = /review|approval|marketplace|verify|verification/i.test(
    probe.extractedText
  );

  const difficulty: DifficultyTier = mentionsReview ? 'moderate' : 'easy';

  return {
    slug,
    name,
    category: 'Live Researched App',
    website: probe.website,
    developerPortalUrl: portalUrl,
    docsUrl,
    difficulty,
    setupTimeEstimate: '15–30 minutes (estimated)',
    approvalWaitEstimate: mentionsReview
      ? 'Possible app review detected in docs — check portal before launch'
      : 'Unverified (no automated review SLA found in public probe)',
    costEstimate: 'Unverified (typically free developer account)',
    summary: `Live-generated OAuth guide for ${name} built from automated HTTP discovery and developer portal checks.`,
    tldr: hasDiscovery
      ? `${name} exposes a live OAuth/OIDC discovery endpoint (${probe.discoveryUrl}), making endpoint configuration straightforward.`
      : `${name} developer docs are reachable at ${docsUrl}, though no standard .well-known OAuth discovery endpoint was found.`,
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
        mitigation: `Open ${portalUrl} to verify whether public distribution requires a review queue or business verification.`,
      },
    ],
    setupSteps: [
      {
        step: 1,
        title: `Open ${name} Developer Portal`,
        owner: 'human',
        detail: `Sign in to ${portalUrl} and locate OAuth / App registration settings.`,
        actionUrl: portalUrl,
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
          : `Extract authorize and token URLs from ${docsUrl} and test token exchange.`,
      },
    ],
    agentVsHuman: {
      agentCanDo: [
        'Probe /.well-known OAuth/OIDC discovery endpoints and verify live reachability.',
        'Generate OAuth authorization URLs and token exchange boilerplate.',
      ],
      humanMustDo: [
        `Log into ${portalUrl} to create the OAuth app and copy Client ID / Secret.`,
        'Complete any required app review, demo video, or business verification.',
      ],
    },
    evidence: probe.evidence,
    uncertainties: [
      'Exact approval wait time and restricted-scope policies require authenticated portal inspection or LLM doc synthesis.',
      ...(hasDiscovery
        ? []
        : [
            'Authorization and token URLs were not exposed at standard .well-known endpoints.',
          ]),
    ],
    generatedBy: 'live_agent_probe',
    createdAt: now,
    updatedAt: now,
  };
}

export async function runLiveOAuthResearch(
  query: string,
  emit: (ev: AgentProgressEvent) => void,
  signal?: AbortSignal
): Promise<OAuthGuide> {
  const parsedTarget = parseTarget(query);
  let { name, slug, candidateDomains } = parsedTarget;
  const { isUrl } = parsedTarget;

  if (!slug || slug.length < 2 || (!isUrl && GENERIC_NON_APP_TERMS.has(slug))) {
    throw new Error(
      `"${query.trim()}" looks like a generic term rather than a specific app. Try an app name (e.g., HubSpot, Linear, Salesforce) or a website URL.`
    );
  }

  let hintDocsUrl: string | undefined;
  const hasLlmKey = Boolean(
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.OPENAI_API_KEY
  );

  if (hasLlmKey && !isUrl) {
    emit({
      stage: 'discover',
      message: `Resolving official domain & developer docs for "${name}"...`,
    });
    const resolved = await resolveTargetWithLlm(query.trim(), signal);
    throwIfAborted(signal);
    if (resolved?.notFoundReason) {
      throw new Error(resolved.notFoundReason);
    }
    if (resolved?.name) name = resolved.name;
    if (resolved?.domains?.length) {
      candidateDomains = [...resolved.domains, ...candidateDomains];
    }
    hintDocsUrl = resolved?.docsUrl;
  }

  emit({
    stage: 'discover',
    message: `Resolving target "${name}" (${candidateDomains.slice(0, 3).join(', ')})...`,
  });

  const existing = getGuideBySlug(slug);
  if (existing && existing.generatedBy === 'curated') {
    emit({
      stage: 'probe',
      message: `Found curated guide for ${existing.name}; running fresh live endpoint check...`,
    });
  }

  const probe = await probeDomain(candidateDomains, emit, signal, hintDocsUrl);
  throwIfAborted(signal);

  // If neither an OAuth discovery endpoint nor a developer portal/docs page was found,
  // and we don't even have a reachable domain (or no LLM key to evaluate), fail honestly.
  if (!probe.domainReachable && !probe.discoveryUrl && !probe.developerPortalUrl) {
    throw new Error(
      `Could not reach "${name}" or find any OAuth documentation. Check the spelling or paste the app's website URL.`
    );
  }

  if (!hasLlmKey && !probe.discoveryUrl && !probe.developerPortalUrl) {
    throw new Error(
      `No public OAuth discovery endpoint or developer portal was found for "${name}". Try providing the direct developer docs URL or enable GEMINI_API_KEY.`
    );
  }

  emit({
    stage: 'synthesize',
    message: hasLlmKey
      ? `Synthesizing guide for ${name} using LLM + live probe evidence...`
      : `Synthesizing guide for ${name} from live HTTP probes (No-Key Probe Mode)...`,
  });

  const llmResult = await synthesizeWithLlm(name, slug, probe, signal);
  throwIfAborted(signal);

  if (llmResult?.notFoundReason) {
    throw new Error(llmResult.notFoundReason);
  }

  const finalGuide = llmResult?.guide ?? buildProbeOnlyGuide(name, slug, probe);

  // Final abort check before persisting
  if (signal?.aborted) {
    deleteGeneratedGuide(finalGuide.slug);
    throw new DOMException('Generation cancelled by user', 'AbortError');
  }

  saveGeneratedGuide(finalGuide);

  emit({
    stage: 'done',
    message: `Guide ready for ${finalGuide.name}!`,
    guide: finalGuide,
  });

  return finalGuide;
}
