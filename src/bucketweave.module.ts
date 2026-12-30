import { ConfigurableModuleBuilder, Module, type OnApplicationShutdown } from '@nestjs/common';
import { BucketWeave, type BucketWeaveConfig } from 'bucketweave';

import { BucketWeaveService, getBucketWeaveToken } from './bucketweave.service.js';

/** The configuration of a client that the module opens and closes, or a client that stays yours and is never closed. */
export type BucketWeaveModuleOptions = BucketWeaveConfig | { client: BucketWeave };

/** For `useClass` and `useExisting` of `BucketWeaveModule.forRootAsync`. */
export interface BucketWeaveOptionsFactory {
  createBucketWeaveOptions(): BucketWeaveModuleOptions | Promise<BucketWeaveModuleOptions>;
}

/** Remembers what the module has opened. A provider of its own, so that an overridden client is neither opened nor closed. */
class ClientOwner implements OnApplicationShutdown {
  #opened: BucketWeave | undefined;

  async provide(options: BucketWeaveModuleOptions): Promise<BucketWeave> {
    // A missing configuration goes on to `open`, whose own error says what is wrong.
    if (options && 'client' in options) return options.client;
    this.#opened = await BucketWeave.open(options);
    return this.#opened;
  }

  /** After the HTTP server has finished its requests, which may still use the client. */
  async onApplicationShutdown(): Promise<void> {
    await this.#opened?.close();
  }
}

interface Extras {
  /** Tells several clients of one application apart. Inject it with `@InjectBucketWeave(name)`. */
  name?: string | undefined;
  /** Lets every module inject the client without importing this module. */
  isGlobal?: boolean;
}

const OPTIONS = Symbol('BucketWeaveModuleOptions');

const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<BucketWeaveModuleOptions>({
  optionsInjectionToken: OPTIONS,
})
  .setClassMethodName('forRoot')
  .setFactoryMethodName('createBucketWeaveOptions')
  .setExtras<Extras>({ name: undefined, isGlobal: false }, (definition, { name, isGlobal = false }) => {
    const token = getBucketWeaveToken(name);
    return {
      ...definition,
      global: isGlobal,
      providers: [
        ...(definition.providers ?? []),
        ClientOwner,
        {
          provide: token,
          useFactory: (owner: ClientOwner, options: BucketWeaveModuleOptions) => owner.provide(options),
          inject: [ClientOwner, OPTIONS],
        },
        ...(name === undefined ? [{ provide: BucketWeaveService, useExisting: token }] : []),
      ],
      exports: [token, ...(name === undefined ? [BucketWeaveService] : [])],
    };
  })
  .build();

@Module({})
export class BucketWeaveModule extends ConfigurableModuleClass {}
