import { EventEmitter } from 'node:events';
import type { BallEventDTO, ChatMessageDTO, LeaderboardEntryDTO, PredictionWindowDTO } from '@krikbuzz/shared';

export interface RealtimeMatchUpdate {
  matchId: string;
  event: BallEventDTO;
  openWindows: PredictionWindowDTO[];
  leaderboardUpdated: boolean;
}

class RealtimeBus extends EventEmitter {
  emitMatchUpdate(payload: RealtimeMatchUpdate): void {
    this.emit('match:update', payload);
  }

  emitChatMessage(message: ChatMessageDTO): void {
    this.emit('chat:message', message);
  }

  emitLeaderboardUpdate(entries: LeaderboardEntryDTO[]): void {
    this.emit('leaderboard:update', entries);
  }
}

export const realtimeBus = new RealtimeBus();
