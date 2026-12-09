'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Share2, Terminal, Trash2 } from 'lucide-react';

export function ShareAndMcpBar({
  slug,
  name,
  shareId,
  isOwner = true,
}: {
  slug: string;
  name: string;
  shareId?: string;
  isOwner?: boolean;
}) {
  const router = useRouter();
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [removing, setRemoving] = useState(false);

  const copyShareUrl = async () => {
    const query = shareId ? `?share=${encodeURIComponent(shareId)}` : '';
    const url = `${window.location.origin}/apps/${slug}${query}`;
    await navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const copyMcpCall = async () => {
    const snippet = JSON.stringify(
      {
        tool: 'get_oauth_guide',
        arguments: { slug },
      },
      null,
      2
    );
    await navigator.clipboard.writeText(snippet);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 2000);
  };

  const removeGuide = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      await fetch(`/api/guides/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      router.push('/');
      router.refresh();
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copyShareUrl}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
      >
        {copiedShare ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            Copied {name} link
          </>
        ) : (
          <>
            <Share2 className="h-3.5 w-3.5 text-slate-500" />
            Share Guide
          </>
        )}
      </button>

      <button
        type="button"
        onClick={copyMcpCall}
        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100"
        title="Copy MCP tool call for your coding agent"
      >
        {copiedMcp ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            Copied MCP call
          </>
        ) : (
          <>
            <Terminal className="h-3.5 w-3.5" />
            Use via MCP
            <Copy className="h-3 w-3 opacity-70" />
          </>
        )}
      </button>

      {isOwner && (
        <button
          type="button"
          onClick={removeGuide}
          disabled={removing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
          title="Remove this guide"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {removing ? 'Removing...' : 'Remove'}
        </button>
      )}
    </div>
  );
}
