import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Redirect,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { BucketWeaveExceptionFilter, BucketWeaveService } from 'bucketweave-nestjs';

import { CurrentUser, SessionGuard } from './session.js';

const TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
const MAX_BYTES = 20 * 2 ** 20;

/** Every key lies below the user of the session, so nobody can name the document of somebody else. */
const keyOf = (user: string, id: string) => `users/${encodeURIComponent(user)}/${id}`;

@Controller('documents')
@UseGuards(SessionGuard)
@UseFilters(BucketWeaveExceptionFilter)
export class DocumentsController {
  readonly #files: BucketWeaveService;

  constructor(files: BucketWeaveService) {
    this.#files = files;
  }

  /** A ticket with which the browser sends one file straight to the provider. */
  @Post()
  async create(@CurrentUser() user: string, @Body() body?: { size?: unknown; contentType?: unknown }) {
    const { size, contentType } = body ?? {};
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES)
      throw new BadRequestException('size');
    if (typeof contentType !== 'string' || !TYPES.includes(contentType)) throw new BadRequestException('contentType');
    const id = randomUUID();
    const ticket = await this.#files.presignPut(keyOf(user, id), { size, contentType, callerScope: user });
    return { id, ticket };
  }

  /** Publishes what was sent. The user comes from the session, so a stolen upload id is of no use to anybody else. */
  @Post('uploads/:uploadId/complete')
  @HttpCode(200)
  async complete(@CurrentUser() user: string, @Param('uploadId') uploadId: string) {
    const { size, contentType } = await this.#files.completeUpload(uploadId, { callerScope: user });
    return { size, contentType };
  }

  /** Gives an upload up. Its room is free again, and it can never be completed. */
  @Delete('uploads/:uploadId')
  @HttpCode(204)
  async abort(@CurrentUser() user: string, @Param('uploadId') uploadId: string) {
    await this.#files.abortUpload(uploadId, { callerScope: user });
  }

  /** A private download: the link is good for one minute, and only its owner gets one. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Redirect()
  async download(@CurrentUser() user: string, @Param('id', ParseUUIDPipe) id: string) {
    const { url } = await this.#files.presignGet(keyOf(user, id), {
      expiresIn: 60,
      responseContentDisposition: 'attachment',
    });
    return { url };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.#files.delete(keyOf(user, id));
  }
}
