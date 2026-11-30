// ============================================================
// Na Quadra — News Module (ESPN Integration)
// ============================================================
import { Module } from '@nestjs/common';
import { EspnModule } from '../espn/espn.module';
import { AuthModule } from '../auth/auth.module';
import { UserPreferencesModule } from '../user-preferences/user-preferences.module';
import { PersonalizationModule } from '../personalization/personalization.module';
import { NewsController } from './news.controller';
import { AggregatedNewsService } from './aggregated-news.service';

const isProd = process.env.NODE_ENV === 'production';
const HAS_POSTGRES =
  process.env.SKIP_DB !== 'true' &&
  process.env.SKIP_POSTGRES !== 'true' &&
  (!isProd || Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('ep-host')));

@Module({
  imports: [
    EspnModule,
    PersonalizationModule,
    ...(HAS_POSTGRES ? [AuthModule, UserPreferencesModule] : []),
  ],
  controllers: [NewsController],
  providers: [AggregatedNewsService],
  exports: [AggregatedNewsService],
})
export class NewsModule {}
