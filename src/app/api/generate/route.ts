import { NextRequest } from 'next/server';
import { runLiveOAuthResearch } from '@/lib/agent';
import { createSessionId, getSessionIdFromCookies } from '@/lib/session';
import { AgentProgressEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let query = '';
  let force = false;
  try {
    const body = await req.json();
    query = typeof body?.query === 'string' ? body.query.trim() : '';
    force = Boolean(body?.force);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
    });
  }

  if (!query) {
    return new Response(JSON.stringify({ error: 'Missing query' }), {
      status: 400,
    });
  }

  const sessionId = (await getSessionIdFromCookies()) ?? createSessionId();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: AgentProgressEvent) => {
        if (req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(ev) + '\n'));
        } catch {
          // Stream already closed
        }
      };

      try {
        await runLiveOAuthResearch(query, send, req.signal, sessionId, force);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        send({
          stage: 'error',
          message: err instanceof Error ? err.message : 'Research agent failed',
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}
