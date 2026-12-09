export type DifficultyTier = 'easy' | 'moderate' | 'hard' | 'enterprise';

export type StepOwner = 'agent' | 'human' | 'shared';

export type EvidenceType =
  | 'official_docs'
  | 'live_probe'
  | 'portal_check'
  | 'inferred';

export type EvidenceStatus = 'verified' | 'partial' | 'unverified';

export interface ApprovalBlocker {
  title: string;
  severity: 'low' | 'medium' | 'high';
  detail: string;
  mitigation: string;
}

export interface SetupStep {
  step: number;
  title: string;
  owner: StepOwner;
  detail: string;
  actionUrl?: string;
}

export interface EvidenceItem {
  sourceUrl: string;
  type: EvidenceType;
  status: EvidenceStatus;
  note: string;
  checkedAt: string;
}

export interface OAuthEndpoints {
  authorizationUrl?: string;
  tokenUrl?: string;
  discoveryUrl?: string;
  pkceSupported?: boolean;
  refreshTokens?: boolean;
}

export interface OAuthGuide {
  slug: string;
  shareId?: string;
  name: string;
  category: string;
  website: string;
  developerPortalUrl: string;
  docsUrl: string;
  difficulty: DifficultyTier;
  setupTimeEstimate: string;
  approvalWaitEstimate: string;
  costEstimate: string;
  summary: string;
  tldr: string;
  oauthEndpoints: OAuthEndpoints;
  sampleScopes: string[];
  keyNuances: string[];
  approvalBlockers: ApprovalBlocker[];
  setupSteps: SetupStep[];
  agentVsHuman: {
    agentCanDo: string[];
    humanMustDo: string[];
  };
  evidence: EvidenceItem[];
  uncertainties: string[];
  fallbackNotice?: string;
  generatedBy: 'curated' | 'live_agent_llm' | 'live_agent_probe';
  createdAt: string;
  updatedAt: string;
}

export interface AgentProgressEvent {
  stage: 'discover' | 'probe' | 'analyze' | 'synthesize' | 'done' | 'error';
  message: string;
  detail?: string;
  guide?: OAuthGuide;
}
