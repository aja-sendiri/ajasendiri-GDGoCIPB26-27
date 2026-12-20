import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppException extends Error {
  public readonly statusCode: ContentfulStatusCode;

  public constructor(statusCode: ContentfulStatusCode, message: string) {
    super(message);
    this.name = 'AppException';
    this.statusCode = statusCode;
  }
}
