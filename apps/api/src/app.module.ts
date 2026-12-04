// ============================================================
// Na Quadra API — Root Module
// ============================================================
// When SKIP_DB=true, only ESPN-based endpoints are active.
// When databases are available, the full module tree loads.
// ============================================================
import { Module, Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

// Feature modules (ESPN-only — no database required)
import { PlayersModule } from './modules/players/players.module';
import { GamesModule } from './modules/games/games.module';
import { StandingsModule } from './modules/standings/standings.module';
import { HealthModule } from './modules/health/health.module';
import { NewsModule } from './modules/news/news.module';

// Feature modules (require databases)
import { AuthModule } from './modules/auth/auth.module';
import { TeamsModule } from './modules/teams/teams.module';
import { ArticlesModule } from './modules/articles/articles.module';
import { GlossaryModule } from './modules/glossary/glossary.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { UserPreferencesModule } from './modules/user-preferences/user-preferences.module';
import { PersonalizationModule } from './modules/personalization/personalization.module';

// Config
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import authConfig from './config/auth.config';
import espnConfig from './config/espn.config';
import balldontlieConfig from './config/balldontlie.config';
import aiConfig from './config/ai.config';

const logger = new Logger('AppModule');
const SKIP_DB = process.env.SKIP_DB === 'true';
const isProd = process.env.NODE_ENV === 'production';

const hasValidPostgresUrl =
  !SKIP_DB &&
  process.env.SKIP_POSTGRES !== 'true' &&
  (!isProd || Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('ep-host')));

const hasValidMongoUri =
  !SKIP_DB &&
  process.env.SKIP_MONGO !== 'true' &&
  (!isProd || Boolean(process.env.MONGODB_URI && !process.env.MONGODB_URI.includes('cluster.mongodb.net/naquadra')));

if (SKIP_DB) {
  logger.warn('⚠️  SKIP_DB=true — Running in ESPN-only mode (no PostgreSQL/MongoDB)');
} else {
  if (!hasValidPostgresUrl) {
    logger.warn('⚠️  PostgreSQL disabled (SKIP_POSTGRES=true or DATABASE_URL missing)');
  }
  if (!hasValidMongoUri) {
    logger.warn('⚠️  MongoDB disabled (SKIP_MONGO=true or MONGODB_URI missing)');
  }
}

// ── PostgreSQL modules (conditional) ──
const postgresImports = hasValidPostgresUrl
  ? [
      TypeOrmModule.forRootAsync({
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          type: 'postgres' as const,
          url: config.get<string>('database.postgres.url'),
          entities: [__dirname + '/modules/**/*.entity{.ts,.js}'],
          synchronize: process.env.DB_SYNCHRONIZE === 'true' || !isProd,
          ssl: isProd ? { rejectUnauthorized: false } : undefined,
          logging: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
          retryAttempts: 2,
          retryDelay: 2000,
        }),
      }),
      AuthModule,
      TeamsModule,
      FavoritesModule,
      UserPreferencesModule,
    ]
  : [];

// ── MongoDB modules (conditional) ──
const mongoImports = hasValidMongoUri
  ? [
      MongooseModule.forRootAsync({
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          uri: config.get<string>('database.mongodb.uri'),
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
          retryAttempts: 2,
          retryDelay: 2000,
        }),
      }),
      ArticlesModule,
      GlossaryModule,
    ]
  : [];

const databaseImports = [
  ...postgresImports,
  ...mongoImports,
  PersonalizationModule,
];

@Module({
  imports: [
    // ── Always loaded ──
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, authConfig, espnConfig, balldontlieConfig, aiConfig],
      envFilePath: ['.env.local', '.env', '../../.env.local', '../../.env', '.env.example'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ([{
        ttl: config.get<number>('app.throttleTtl', 60000),
        limit: config.get<number>('app.throttleLimit', 100),
      }]),
    }),

    // ESPN-only modules (always available; GamesModule optionally persists AI cache to MongoDB)
    PlayersModule,
    GamesModule.register({ useMongo: hasValidMongoUri }),
    StandingsModule,
    HealthModule,
    NewsModule,

    // Database-dependent modules (conditional)
    ...databaseImports,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
