import { randomUUID } from "node:crypto";
import { errorResponse } from "./errors";

export type RequestContext = { requestId: string };
export function route<T>(
  handler: (request: Request, context: RequestContext) => Promise<T>,
) {
  return async (request: Request): Promise<Response> => {
    // Always server generated; do not trust a client-supplied correlation ID.
    const requestId = randomUUID();
    try {
      const data = await handler(request, { requestId });
      return Response.json(
        { data, requestId },
        {
          headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" },
        },
      );
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

export function responseRoute(
  handler: (request: Request, context: RequestContext) => Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    const requestId = randomUUID();
    try {
      const response = await handler(request, { requestId });
      response.headers.set("X-Request-ID", requestId);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}
