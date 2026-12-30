import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BucketWeaveModule, type BucketWeaveModuleOptions, type PresetName } from 'bucketweave-nestjs';

import { DocumentsController } from './documents.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    BucketWeaveModule.forRootAsync({
      inject: [ConfigService],
      // The names are those of this application. The library knows none of them.
      useFactory: (config: ConfigService): BucketWeaveModuleOptions => ({
        namespace: 'documents',
        providers: [
          {
            id: 'main',
            preset: config.getOrThrow<PresetName>('DOCS_STORE'),
            endpoint: config.getOrThrow<string>('DOCS_STORE_URL'),
            region: config.getOrThrow<string>('DOCS_STORE_REGION'),
            bucket: config.getOrThrow<string>('DOCS_BUCKET'),
            credentials: {
              accessKeyId: config.getOrThrow<string>('DOCS_STORE_USER'),
              secretAccessKey: config.getOrThrow<string>('DOCS_STORE_PASSWORD'),
            },
            // For a store on this machine, without HTTPS.
            allowInsecure: config.get('DOCS_STORE_LOCAL') === 'yes',
          },
        ],
        database: { url: config.getOrThrow<string>('DOCS_DATABASE') },
      }),
    }),
  ],
  controllers: [DocumentsController],
})
export class AppModule {}
