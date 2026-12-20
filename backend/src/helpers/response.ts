import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export interface SuccessResponseBody<T> {
  success: true;
  message: string;
  data: T;
}

export interface ErrorResponseBody {
  success: false;
  message: string;
}

export function successResponse<T>(
  c: Context,
  data: T,
  message = 'OK',
  statusCode: ContentfulStatusCode = 200,
): Response {
  const body: SuccessResponseBody<T> = {
    success: true,
    message,
    data,
  };
  return c.json(body, statusCode);
}

export function errorResponse(
  c: Context,
  message: string,
  statusCode: ContentfulStatusCode = 500,
): Response {
  const body: ErrorResponseBody = {
    success: false,
    message,
  };
  return c.json(body, statusCode);
}
