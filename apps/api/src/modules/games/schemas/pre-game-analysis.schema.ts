// ============================================================
// Na Quadra — Schema: Pre-Game AI Analysis Cache (MongoDB)
// Stores generated AI pre-game predictions with automatic TTL.
// ============================================================
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { PreGamePredictionAnalysis } from '@naquadra/types';

export type PreGameAnalysisDocument = HydratedDocument<PreGameAnalysis>;

@Schema({ timestamps: true, collection: 'pre_game_analyses' })
export class PreGameAnalysis {
  @Prop({ required: true, unique: true })
  gameId!: string;

  @Prop({ type: Object, required: true })
  payload!: PreGamePredictionAnalysis;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;
}

export const PreGameAnalysisSchema = SchemaFactory.createForClass(PreGameAnalysis);

// MongoDB TTL index: automatically purges expired analyses
PreGameAnalysisSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
