import type { Response } from 'express';

export interface SseFrame {
  event: string;
  data: unknown;
}

export function initSse(res: Response) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
}

export function writeSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export async function relaySse(
  res: Response,
  events: AsyncGenerator<SseFrame>,
) {
  let closed = false;
  res.on('close', () => {
    closed = true;
  });
  try {
    for await (const ev of events) {
      if (closed) break;
      writeSse(res, ev.event, ev.data);
    }
  } catch {
    writeSse(res, 'error', { message: 'Unexpected error' });
  } finally {
    if (!res.writableEnded) res.end();
  }
}
