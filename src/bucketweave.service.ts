import { Inject } from '@nestjs/common';
import type { BucketWeave } from 'bucketweave';

/** The injection token of a client, for `inject` and `overrideProvider`. */
export const getBucketWeaveToken = (name?: string): string =>
  name === undefined ? 'BucketWeaveClient' : `BucketWeaveClient:${name}`;

/** Injects the client that was configured with this name, or the one without a name. */
export const InjectBucketWeave = (name?: string): PropertyDecorator & ParameterDecorator =>
  Inject(getBucketWeaveToken(name));

/** The operations of the client without a name. What is injected is that client itself; the module closes it. */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: Nest needs a class as the token, and only the module provides it
export abstract class BucketWeaveService {}
export interface BucketWeaveService extends Omit<BucketWeave, 'close' | typeof Symbol.asyncDispose> {}
