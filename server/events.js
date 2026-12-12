/**
 * Real-time Server-Sent Events (SSE) hub for instant UI updates.
 */

export class EventHub {
  constructor() {
    this.clients = new Set();
    this.heartbeat = setInterval(() => {
      for (const res of this.clients) {
        try {
          res.write(": ping\n\n");
        } catch {
          this.clients.delete(res);
        }
      }
    }, 20000);
    this.heartbeat.unref?.();
  }

  subscribe(req, res, initialPayload = null) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 2500\n\n");
    this.clients.add(res);
    if (initialPayload) {
      this.sendTo(res, "hello", initialPayload);
    }
    req.on("close", () => {
      this.clients.delete(res);
    });
  }

  sendTo(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  broadcast(event, data = {}) {
    const payload = `event: ${event}\ndata: ${JSON.stringify({ ...data, at: Date.now() })}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(payload);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  close() {
    clearInterval(this.heartbeat);
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
    this.clients.clear();
  }
}
