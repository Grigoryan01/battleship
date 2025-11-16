export interface Position {
  x: number;
  y: number;
}

export interface Ship {
  position: Position;
  direction: boolean; // true = horizontal, false = vertical
  length: number;
  type: "small" | "medium" | "large" | "huge";
}

export interface Player {
  name: string;
  password: string;
  wins: number;
  index: number | string;
}

export interface RoomUser {
  name: string;
  index: number | string;
}

export interface Room {
  roomId: number | string;
  roomUsers: RoomUser[];
  gameId?: number | string;
}

export interface GamePlayer {
  playerIndex: number | string;
  name: string;
  ships: Ship[];
  board: CellState[][];
  isReady: boolean;
}

export enum CellState {
  EMPTY = 0,
  SHIP = 1,
  MISS = 2,
  HIT = 3,
  KILLED = 4,
}

export interface Game {
  gameId: number | string;
  players: Map<number | string, GamePlayer>;
  currentPlayer: number | string;
  isFinished: boolean;
  winner?: number | string;
}

export interface WSMessage {
  type: string;
  data: any;
  id: number;
}

export interface RegRequest {
  name: string;
  password: string;
}

export interface RegResponse {
  name: string;
  index: number | string;
  error: boolean;
  errorText: string;
}

export interface AddUserToRoomRequest {
  indexRoom: number | string;
}

export interface CreateGameResponse {
  idGame: number | string;
  idPlayer: number | string;
}

export interface AddShipsRequest {
  gameId: number | string;
  ships: Ship[];
  indexPlayer: number | string;
}

export interface StartGameResponse {
  ships: Ship[];
  currentPlayerIndex: number | string;
}

export interface AttackRequest {
  gameId: number | string;
  x: number;
  y: number;
  indexPlayer: number | string;
}

export interface RandomAttackRequest {
  gameId: number | string;
  indexPlayer: number | string;
}

export interface AttackResponse {
  position: Position;
  currentPlayer: number | string;
  status: "miss" | "killed" | "shot";
}

export interface TurnResponse {
  currentPlayer: number | string;
}

export interface FinishResponse {
  winPlayer: number | string;
}

export interface Winner {
  name: string;
  wins: number;
}

