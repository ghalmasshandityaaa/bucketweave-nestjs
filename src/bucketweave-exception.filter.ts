import { type ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { BucketWeaveError, type ErrorCode } from 'bucketweave';
import { type Observable, throwError } from 'rxjs';

const logger = new Logger('BucketWeave');

/** What the caller can do something about. Everything else is 503 when it can be repeated, and 500 when not. */
const STATUS: Partial<Record<ErrorCode, number>> = {
  NOT_MODIFIED: 304,
  INVALID_ARGUMENT: 400,
  INVALID_CURSOR: 400,
  ACCESS_DENIED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  IDEMPOTENCY_MISMATCH: 409,
  IN_PROGRESS: 409,
  NOT_UPLOADED: 409,
  RETENTION: 409,
  EXPIRED: 410,
  LENGTH_REQUIRED: 411,
  INVALID_RANGE: 416,
  CONTENT_REJECTED: 422,
  INTEGRITY: 422,
};

/**
 * Answers HTTP requests with the status and the code of a `BucketWeaveError`. Its message goes to the log only. As a global
 * filter it also gets the errors of microservice handlers, and answers them as Nest does without it.
 */
@Catch(BucketWeaveError)
export class BucketWeaveExceptionFilter extends BaseExceptionFilter {
  override catch(error: BucketWeaveError, host: ArgumentsHost): Observable<never> | undefined {
    const type = host.getType<string>();
    if (type === 'rpc') {
      // The answer of Nest's own filter for messages, which is in a package that this one does not need.
      logger.error(error.message, error.stack);
      return throwError(() => ({ status: 'error', message: 'Internal server error' }));
    }
    if (type !== 'http') throw error;
    const statusCode = STATUS[error.code] ?? (error.retryable ? 503 : 500);
    if (statusCode >= 500) logger.error(error.message, error.stack);
    const adapter = this.applicationRef ?? this.httpAdapterHost?.httpAdapter;
    const response = host.switchToHttp().getResponse();
    if (error.retryAfterMs !== undefined && !adapter?.isHeadersSent?.(response))
      adapter?.setHeader?.(response, 'Retry-After', String(Math.ceil(error.retryAfterMs / 1000)));
    super.catch(new HttpException({ statusCode, error: error.code }, statusCode), host);
    return undefined;
  }
}
