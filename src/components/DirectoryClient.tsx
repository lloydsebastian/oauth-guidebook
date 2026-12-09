'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock,
  Loader2,
  Lock,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AgentProgressEvent, DifficultyTier, OAuthGuide } from '@/lib/types';
import { DifficultyBadge } from '@/components/GuideBadges';

export function DirectoryClient({
  initialGuides,
  isAuthenticated,
}: {
  initialGuides: OAuthGuide[];
  isAuthenticated: boolean;
}) {
  const router = useRouter();
  const [guides, setGuides] = useState<OAuthGuide[]>(initialGuides);
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyTier | 'all'>('all');

  const [appQuery, setAppQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [events, setEvents] = useState<AgentProgressEvent[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateGuide, setDuplicateGuide] = useState<OAuthGuide | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    setGuides(initialGuides);
  }, [initialGuides]);

  const filteredGuides = useMemo(() => {
    const q = search.toLowerCase().trim();
    return guides.filter((g) => {
      const matchesDiff =
        difficultyFilter === 'all' || g.difficulty === difficultyFilter;
      const matchesQuery =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.tldr.toLowerCase().includes(q);
      return matchesDiff && matchesQuery;
    });
  }, [guides, search, difficultyFilter]);

  async function handleRemoveGuide(
    e: React.MouseEvent,
    slug: string
  ) {
    e.preventDefault();
    e.stopPropagation();
    await fetch(`/api/guides/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
    }).catch(() => {});
    setGuides((prev) => prev.filter((g) => g.slug !== slug));
  }

  function handleCancel() {
    cancelledRef.current = true;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setEvents((prev) => [
      ...prev,
      {
        stage: 'error',
        message: 'Generation cancelled by user - guide was not saved.',
      },
    ]);
  }

  function findMatchingGuide(input: string): OAuthGuide | undefined {
    const clean = input
      .toLowerCase()
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .replace(/\.(com|io|app|so|co|org|net|dev|ai)$/i, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return guides.find((g) => {
      if (g.slug === clean) return true;
      if (g.name.toLowerCase() === input.toLowerCase().trim()) return true;
      if (clean.length >= 3 && g.name.toLowerCase().includes(clean)) return true;
      return false;
    });
  }

  async function handleGenerate(targetQuery?: string, force = false) {
    if (!isAuthenticated) {
      router.push('/auth?next=/');
      return;
    }
    const input = (targetQuery ?? appQuery).trim();
    if (!input || isGenerating) return;

    if (!force) {
      const existing = findMatchingGuide(input);
      if (existing) {
        setAppQuery(input);
        setDuplicateGuide(existing);
        setErrorMsg(null);
        setEvents([]);
        return;
      }
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelledRef.current = false;

    setAppQuery(input);
    setDuplicateGuide(null);
    setIsGenerating(true);
    setEvents([]);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: input, force }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (cancelledRef.current) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as AgentProgressEvent;
          setEvents((prev) => [...prev, event]);

          if (event.stage === 'error') {
            setErrorMsg(event.message);
          }

          if (event.stage === 'done' && event.guide) {
            const newGuide = event.guide;
            if (cancelledRef.current) {
              // If user clicked Cancel right as the final chunk arrived, ensure it's deleted.
              await fetch(`/api/guides/${encodeURIComponent(newGuide.slug)}`, {
                method: 'DELETE',
              }).catch(() => {});
              return;
            }
            setGuides((prev) =>
              [newGuide, ...prev.filter((g) => g.slug !== newGuide.slug)].sort(
                (a, b) =>
                  a.name.localeCompare(b.name, undefined, {
                    sensitivity: 'base',
                  })
              )
            );
            router.push(`/apps/${newGuide.slug}`);
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate guide');
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Live Agent Generator */}
      <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800">
              <Sparkles className="h-3.5 w-3.5" />
              Live OAuth Research Agent
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Know what it takes to launch an OAuth app - before you build.
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Browse verified setup & approval guides, or enter any app name or URL below.
              Our agent probes live OAuth discovery endpoints, inspects official docs, and
              generates a shareable guide in real time.
            </p>
          </div>
          <Link
            href="/mcp"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Terminal className="h-3.5 w-3.5 text-indigo-600" />
            Connect via MCP
          </Link>
        </div>

        {isAuthenticated ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerate();
              }}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder="Enter any app name or URL (e.g., Linear, Figma, https://airtable.com)..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                disabled={isGenerating}
              />
              <button
                type="submit"
                disabled={isGenerating || !appQuery.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Researching...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Live Guide
                  </>
                )}
              </button>
              {isGenerating && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>
              )}
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Try an unfamiliar app:</span>
              {['Linear', 'Figma', 'Discord', 'Airtable'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleGenerate(sample)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {sample}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Sign in to generate live OAuth guides
                </p>
                <p className="text-xs text-slate-600">
                  Browse the curated library below for free, or create an account
                  to research new apps live and connect your IDE via MCP.
                </p>
              </div>
            </div>
            <Link
              href="/auth?next=/"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Sign in / Create Account
            </Link>
          </div>
        )}

        {/* Live streaming progress */}
        {events.length > 0 && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Agent Activity Log
            </p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {events.map((ev, idx) => (
                <li key={idx} className="flex items-start gap-2 text-slate-700">
                  <span className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                  <div>
                    <span className="font-semibold capitalize">{ev.stage}:</span>{' '}
                    {ev.message}
                    {ev.detail && (
                      <span className="ml-1 text-slate-500">({ev.detail})</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        {duplicateGuide && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <span>
              <strong>{duplicateGuide.name}</strong> is already in your library.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/apps/${duplicateGuide.slug}`}
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Open Guide
              </Link>
              <button
                type="button"
                onClick={() => handleGenerate(appQuery, true)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
              >
                Re-run Live Research
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Filter & Search Bar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter guides by app or category..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', 'easy', 'moderate', 'hard'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setDifficultyFilter(tier)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                difficultyFilter === tier
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
      </section>

      {/* Guide Cards Grid */}
      {filteredGuides.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {guides.length === 0
              ? 'No OAuth guides generated yet.'
              : 'No guides match your current filter.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {guides.length === 0
              ? 'Enter an app name or URL above (for example: GitHub, Notion, Slack, Linear, or Google Workspace) to generate your first live guide.'
              : 'Try clearing your search query or switching the difficulty filter.'}
          </p>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredGuides.map((guide) => (
            <Link
              key={guide.slug}
              href={`/apps/${guide.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {guide.category}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {guide.generatedBy === 'live_agent_probe' && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Generic fallback
                      </span>
                    )}
                    <DifficultyBadge difficulty={guide.difficulty} />
                  </div>
                </div>

                <h2 className="mt-3 text-lg font-bold text-slate-900 group-hover:text-indigo-700">
                  {guide.name}
                </h2>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {guide.tldr}
                </p>
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5 text-slate-400" />
                  <span>Setup: {guide.setupTimeEstimate}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">Wait: {guide.approvalWaitEstimate}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-600">
                    View shareable guide
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                  {guide.generatedBy !== 'curated' && (
                    <button
                      type="button"
                      onClick={(e) => handleRemoveGuide(e, guide.slug)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                      title={`Remove ${guide.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
