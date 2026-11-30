// ============================================================
// Na Quadra — Players Controller
// ============================================================
import { Controller, Get, Param, Query, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { PlayersService } from './players.service';

@ApiTags('players')
@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Get('team/:teamId')
  @ApiOperation({ summary: 'Elenco de um time' })
  async getTeamRoster(@Param('teamId') teamId: string) {
    const roster = await this.playersService.findByTeam(teamId);
    return { data: roster };
  }

  @Get('search')
  @ApiOperation({ summary: 'Pesquisar jogadores por nome' })
  @ApiQuery({ name: 'q', required: true, description: 'Nome do jogador' })
  async searchPlayers(@Query('q') q?: string) {
    const trimmed = q?.trim();
    if (!trimmed) {
      return { data: [] };
    }
    const players = await this.playersService.findByQuery(trimmed);
    return { data: players };
  }

  @Get(':playerId')
  @ApiOperation({ summary: 'Detalhes de jogador' })
  async getPlayer(@Param('playerId') playerId: string) {
    const player = await this.playersService.findById(playerId);
    return { data: player };
  }
}
