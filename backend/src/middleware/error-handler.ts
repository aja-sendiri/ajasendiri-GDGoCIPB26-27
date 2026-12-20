import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { AppException } from '../exceptions/app-exception.js';
import { errorResponse } from '../helpers/response.js';

export const errorHandler: ErrorHandler = (err, c) => {
  if (err instanceof AppException) {
    return errorResponse(c, err.message, err.statusCode);
  }

  if (err instanceof HTTPException) {
    return errorResponse(c, err.message || 'Request failed', err.status);
  }

  console.error(err);
  return errorResponse(c, 'Internal server error', 500);
};
