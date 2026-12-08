import { NextRequest } from 'next/server';
import { runLiveOAuthResearch } from '@/lib/agent';
import { AgentProgressEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let query = '';
  try {
    const body = await req.json();
    query = typeof body?.query === 'string' ? body.query.trim() : '';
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
        controller.enqueue(encoder.encode(JSON.stringify(ev) + '\n'));
      };

      try {
        await runLiveOAuthResearch(query, send);
      } catch (err) {
        send({
          stage: 'error',
          message: err instanceof Error ? err.message : 'Research agent failed',
        });
      } finally {
        controller.close();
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
