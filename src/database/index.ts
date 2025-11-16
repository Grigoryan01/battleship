import { Player, Room, Game, GamePlayer, CellState, Ship, Position } from "../types";

export class Database {
  private players: Map<string, Player> = new Map(); // key: name
  private playersByIndex: Map<number | string, Player> = new Map(); // key: index
  private rooms: Map<number | string, Room> = new Map(); // key: roomId
  private games: Map<number | string, Game> = new Map(); // key: gameId
  private nextPlayerIndex: number = 1;
  private nextRoomId: number = 1;
  private nextGameId: number = 1;

  // Player management
  createOrGetPlayer(name: string, password: string): { player: Player; isNew: boolean } {
    const existing = this.players.get(name);
    if (existing) {
      if (existing.password === password) {
        return { player: existing, isNew: false };
      }
      throw new Error("Invalid password");
    }

    const index = this.nextPlayerIndex++;
    const player: Player = {
      name,
      password,
      wins: 0,
      index,
    };

    this.players.set(name, player);
    this.playersByIndex.set(index, player);
    return { player, isNew: true };
  }

  getPlayerByIndex(index: number | string): Player | undefined {
    return this.playersByIndex.get(index);
  }

  getPlayerByName(name: string): Player | undefined {
    return this.players.get(name);
  }

  incrementWins(playerIndex: number | string): void {
    const player = this.playersByIndex.get(playerIndex);
    if (player) {
      player.wins++;
    }
  }

  getAllWinners(): Array<{ name: string; wins: number }> {
    return Array.from(this.players.values())
      .map((p) => ({ name: p.name, wins: p.wins }))
      .sort((a, b) => b.wins - a.wins);
  }

  // Room management
  createRoom(playerIndex: number | string, playerName: string): Room {
    const roomId = this.nextRoomId++;
    const room: Room = {
      roomId,
      roomUsers: [
        {
          name: playerName,
          index: playerIndex,
        },
      ],
    };
    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: number | string): Room | undefined {
    return this.rooms.get(roomId);
  }

  addPlayerToRoom(roomId: number | string, playerIndex: number | string, playerName: string): Room | undefined {
    const room = this.rooms.get(roomId);
    if (!room || room.roomUsers.length >= 2) {
      return undefined;
    }

    room.roomUsers.push({
      name: playerName,
      index: playerIndex,
    });

    return room;
  }

  removeRoom(roomId: number | string): void {
    this.rooms.delete(roomId);
  }

  getAvailableRooms(): Room[] {
    return Array.from(this.rooms.values()).filter((room) => room.roomUsers.length === 1);
  }

  // Game management
  createGame(room: Room): Game {
    const gameId = this.nextGameId++;
    const game: Game = {
      gameId,
      players: new Map(),
      currentPlayer: room.roomUsers[0].index,
      isFinished: false,
    };

    // Initialize players in game
    for (const user of room.roomUsers) {
      const player: GamePlayer = {
        playerIndex: user.index,
        name: user.name,
        ships: [],
        board: this.createEmptyBoard(),
        isReady: false,
      };
      game.players.set(user.index, player);
    }

    this.games.set(gameId, game);
    room.gameId = gameId;
    return game;
  }

  getGame(gameId: number | string): Game | undefined {
    return this.games.get(gameId);
  }

  private createEmptyBoard(): CellState[][] {
    const board: CellState[][] = [];
    for (let i = 0; i < 10; i++) {
      board[i] = [];
      for (let j = 0; j < 10; j++) {
        board[i][j] = CellState.EMPTY;
      }
    }
    return board;
  }

  placeShips(gameId: number | string, playerIndex: number | string, ships: Ship[]): boolean {
    const game = this.games.get(gameId);
    if (!game) return false;

    const player = game.players.get(playerIndex);
    if (!player) return false;

    // Validate and place ships
    const board = this.createEmptyBoard();
    for (const ship of ships) {
      if (!this.isValidShipPlacement(board, ship)) {
        return false;
      }
      this.placeShipOnBoard(board, ship);
    }

    player.ships = ships;
    player.board = board;
    player.isReady = true;
    return true;
  }

  private isValidShipPlacement(board: CellState[][], ship: Ship): boolean {
    const { x, y } = ship.position;
    const { length, direction } = ship;

    // Check bounds
    if (direction) {
      // horizontal
      if (x + length > 10) return false;
      for (let i = 0; i < length; i++) {
        if (y >= 10 || board[y][x + i] !== CellState.EMPTY) return false;
        // Check adjacent cells
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy;
            const nx = x + i + dx;
            if (ny >= 0 && ny < 10 && nx >= 0 && nx < 10) {
              if (board[ny][nx] === CellState.SHIP) return false;
            }
          }
        }
      }
    } else {
      // vertical
      if (y + length > 10) return false;
      for (let i = 0; i < length; i++) {
        if (x >= 10 || board[y + i][x] !== CellState.EMPTY) return false;
        // Check adjacent cells
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + i + dy;
            const nx = x + dx;
            if (ny >= 0 && ny < 10 && nx >= 0 && nx < 10) {
              if (board[ny][nx] === CellState.SHIP) return false;
            }
          }
        }
      }
    }

    return true;
  }

  private placeShipOnBoard(board: CellState[][], ship: Ship): void {
    const { x, y } = ship.position;
    const { length, direction } = ship;

    if (direction) {
      // horizontal
      for (let i = 0; i < length; i++) {
        board[y][x + i] = CellState.SHIP;
      }
    } else {
      // vertical
      for (let i = 0; i < length; i++) {
        board[y + i][x] = CellState.SHIP;
      }
    }
  }

  processAttack(gameId: number | string, attackerIndex: number | string, x: number, y: number): {
    status: "miss" | "shot" | "killed";
    killedCells?: Position[];
  } {
    const game = this.games.get(gameId);
    if (!game) throw new Error("Game not found");

    // Find opponent
    let opponent: GamePlayer | undefined;
    for (const [index, player] of game.players.entries()) {
      if (index !== attackerIndex) {
        opponent = player;
        break;
      }
    }

    if (!opponent) throw new Error("Opponent not found");

    const cell = opponent.board[y][x];

    // Already hit
    if (cell === CellState.HIT || cell === CellState.KILLED || cell === CellState.MISS) {
      return { status: "miss" };
    }

    // Miss
    if (cell === CellState.EMPTY) {
      opponent.board[y][x] = CellState.MISS;
      return { status: "miss" };
    }

    // Hit
    opponent.board[y][x] = CellState.HIT;

    // Check if ship is killed
    const ship = this.findShipAt(opponent.ships, x, y);
    if (ship && this.isShipKilled(opponent.board, ship)) {
      // Mark all ship cells as killed
      const killedCells = this.markShipAsKilled(opponent.board, ship);
      return { status: "killed", killedCells };
    }

    return { status: "shot" };
  }

  private findShipAt(ships: Ship[], x: number, y: number): Ship | undefined {
    return ships.find((ship) => {
      const { position, length, direction } = ship;
      if (direction) {
        // horizontal
        return (
          position.y === y &&
          x >= position.x &&
          x < position.x + length
        );
      } else {
        // vertical
        return (
          position.x === x &&
          y >= position.y &&
          y < position.y + length
        );
      }
    });
  }

  private isShipKilled(board: CellState[][], ship: Ship): boolean {
    const { position, length, direction } = ship;
    if (direction) {
      // horizontal
      for (let i = 0; i < length; i++) {
        const cell = board[position.y][position.x + i];
        if (cell !== CellState.HIT && cell !== CellState.KILLED) {
          return false;
        }
      }
    } else {
      // vertical
      for (let i = 0; i < length; i++) {
        const cell = board[position.y + i][position.x];
        if (cell !== CellState.HIT && cell !== CellState.KILLED) {
          return false;
        }
      }
    }
    return true;
  }

  private markShipAsKilled(board: CellState[][], ship: Ship): Position[] {
    const { position, length, direction } = ship;
    const killedCells: Position[] = [];

    if (direction) {
      // horizontal
      for (let i = 0; i < length; i++) {
        board[position.y][position.x + i] = CellState.KILLED;
        killedCells.push({ x: position.x + i, y: position.y });
      }
    } else {
      // vertical
      for (let i = 0; i < length; i++) {
        board[position.y + i][position.x] = CellState.KILLED;
        killedCells.push({ x: position.x, y: position.y + i });
      }
    }

    return killedCells;
  }

  checkWinCondition(gameId: number | string, attackerIndex: number | string): boolean {
    const game = this.games.get(gameId);
    if (!game) return false;

    // Find opponent
    let opponent: GamePlayer | undefined;
    for (const [index, player] of game.players.entries()) {
      if (index !== attackerIndex) {
        opponent = player;
        break;
      }
    }

    if (!opponent) return false;

    // Check if all ships are killed
    for (const ship of opponent.ships) {
      if (!this.isShipKilled(opponent.board, ship)) {
        return false;
      }
    }

    return true;
  }

  switchTurn(gameId: number | string): void {
    const game = this.games.get(gameId);
    if (!game) return;

    const players = Array.from(game.players.keys());
    const currentIndex = players.indexOf(game.currentPlayer);
    game.currentPlayer = players[(currentIndex + 1) % players.length];
  }

  finishGame(gameId: number | string, winnerIndex: number | string): void {
    const game = this.games.get(gameId);
    if (!game) return;

    game.isFinished = true;
    game.winner = winnerIndex;
    this.incrementWins(winnerIndex);
  }

  isGameReady(gameId: number | string): boolean {
    const game = this.games.get(gameId);
    if (!game) return false;

    for (const player of game.players.values()) {
      if (!player.isReady) return false;
    }
    return true;
  }
}

