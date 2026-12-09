import { NextRequest } from 'next/server';
import { extractUserIdFromSession } from '@/lib/auth';
import { runLiveOAuthResearch } from '@/lib/agent';
import { getSessionIdFromCookies } from '@/lib/session';
import { findUserById } from '@/lib/store';
import { AgentProgressEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const sessionId = await getSessionIdFromCookies();
  const userId = extractUserIdFromSession(sessionId);
  if (!userId || !sessionId) {
    return new Response(
      JSON.stringify({ error: 'Sign in required to generate live OAuth guides.' }),
      { status: 401 }
    );
  }
  const user = await findUserById(userId);
  if (!user) {
    return new Response(
      JSON.stringify({ error: 'Sign in required to generate live OAuth guides.' }),
      { status: 401 }
    );
  }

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
