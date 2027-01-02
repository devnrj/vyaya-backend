import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { HttpAdapterHost } from '@nestjs/core';
import { Prisma } from './generated/prisma/client.js';

@Catch()
export class HttpExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(adapterHost: HttpAdapterHost) {
    super(adapterHost.httpAdapter);
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const error = this.mapPrismaException(exception);
    const statusCode =
      error instanceof HttpException ? error.getStatus() : 500;
    const message = getErrorMessage(error);
    const request = host.switchToHttp().getRequest<{
      method?: string;
      path?: string;
    }>();
    const metadata = {
      event: 'http.exception',
      statusCode,
      errorType: error instanceof Error ? error.name : typeof error,
      ...(request.method ? { method: request.method } : {}),
      ...(request.path ? { path: request.path } : {}),
      ...(statusCode >= 500 && error instanceof Error
        ? { stack: error.stack }
        : {}),
    };

    if (statusCode >= 500) {
      this.logger.error(message, metadata);
    } else {
      this.logger.warn(message, metadata);
    }

    const responseException =
      error instanceof HttpException
        ? error
        : new HttpException(
            { statusCode: 500, message: 'Internal server error' },
            500,
          );
    super.catch(responseException, host);
  }

  private mapPrismaException(error: unknown) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return error;

    if (error.code === 'P2002' || error.code === 'P2003') {
      return new ConflictException('Conflicting or related records');
    }
    if (error.code === 'P2025') {
      return new NotFoundException('Record not found');
    }
    return error;
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (typeof response === 'string') return response;
    if (
      typeof response === 'object' &&
      response !== null &&
      'message' in response
    ) {
      const { message } = response;
      if (Array.isArray(message)) return message.join('; ');
      if (typeof message === 'string') return message;
    }
  }

  if (error instanceof Error) return error.message;
  return String(error);
}
