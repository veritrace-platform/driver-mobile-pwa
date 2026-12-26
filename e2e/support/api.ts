import type { Page, WebSocketRoute } from "@playwright/test";
import type { NotificationMessage } from "@/lib/realtime/events";

type Request = {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
};

type Reply = { status?: number; body?: unknown };
type Handler = (request: Request) => Reply;

/** Answers the browser's API requests and plays the notification socket. */
export class FakeApi {
  readonly requests: Request[] = [];
  /** Requests that no handler expected. Tests assert that this stays empty. */
  readonly unexpected: string[] = [];

  private readonly handlers = new Map<string, Handler>();
  private readonly sockets = new Set<WebSocketRoute>();
  private sent = 0;

  static async install(page: Page): Promise<FakeApi> {
    const api = new FakeApi();
    await page.route("**/api/v1/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const received: Request = {
        method: request.method(),
        path: url.pathname.replace("/api/v1", ""),
        query: url.searchParams,
        body: request.postDataJSON(),
      };
      api.requests.push(received);
      const key = `${received.method} ${received.path}`;
      const handler = api.handlers.get(key);
      if (!handler) api.unexpected.push(key);
      const { status = 200, body } = handler?.(received) ?? {
        status: 404,
        body: problem(404, "NOT_FOUND"),
      };
      await route.fulfill({ status, json: body });
    });
    await page.routeWebSocket("**/ws/v1/notifications", (socket) => {
      api.sockets.add(socket);
      socket.onClose(() => api.sockets.delete(socket));
    });
    return api;
  }

  /** Registers the answer to `METHOD /path`; a later call replaces it. */
  on(route: string, body: object): this {
    return this.handle(route, () => ({ body }));
  }

  /** Like `on`, for answers that depend on the request or carry another status. */
  handle(route: string, handler: Handler): this {
    this.handlers.set(route, handler);
    return this;
  }

  get connected(): boolean {
    return this.sockets.size > 0;
  }

  /** Sends a notification to every open socket, as the telemetry service does. */
  notify<T extends NotificationMessage["type"]>(
    type: T,
    data: Extract<NotificationMessage, { type: T }>["data"],
  ) {
    this.sent += 1;
    const message = {
      id: `notification-${this.sent}`,
      sent_at: new Date().toISOString(),
      type,
      data,
    };
    for (const socket of this.sockets) socket.send(JSON.stringify(message));
  }

  bodyOf(route: string): unknown {
    return this.requests.findLast((r) => `${r.method} ${r.path}` === route)
      ?.body;
  }
}

export function problem(status: number, code: string, extra: object = {}) {
  return { type: "about:blank", title: code, status, code, ...extra };
}

export function list<T>(...items: T[]) {
  return { items, next_cursor: null };
}
