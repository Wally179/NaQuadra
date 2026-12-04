// ============================================================
// Na Quadra — Games Module
// Registers all game-related services: ESPN, BallDontLie,
// stats, live plays, AI pre-game analysis, and GamesService.
// ============================================================
import { DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { GameStatsService } from './game-stats.service';
import { LiveGamesService } from './live-games.service';
import { BallDontLieService } from './ball-dont-lie.service';
import { PreGameAnalysisService } from './pre-game-analysis.service';
import {
  PreGameAnalysis,
  PreGameAnalysisSchema,
} from './schemas/pre-game-analysis.schema';
import { EspnModule } from '../espn/espn.module';

export interface GamesModuleOptions {
  useMongo?: boolean;
}

@Module({})
export class GamesModule {
  static register(options: GamesModuleOptions = {}): DynamicModule {
    const mongoFeatureImports = options.useMongo
      ? [
          MongooseModule.forFeature([
            { name: PreGameAnalysis.name, schema: PreGameAnalysisSchema },
          ]),
        ]
      : [];

    return {
      module: GamesModule,
      imports: [EspnModule, ...mongoFeatureImports],
      controllers: [GamesController],
      providers: [
        GamesService,
        GameStatsService,
        LiveGamesService,
        BallDontLieService,
        PreGameAnalysisService,
      ],
      exports: [GamesService, PreGameAnalysisService],
    };
  }
}
