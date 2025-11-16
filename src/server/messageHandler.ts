import WebSocket from "ws";
import { Database } from "../database";
import { Server } from "./index";
import {
  WSMessage,
  RegRequest,
  RegResponse,
  AddUserToRoomRequest,
  AddShipsRequest,
  AttackRequest,
  RandomAttackRequest,
  Position,
} from "../types";

export class MessageHandler {
  constructor(private db: Database, private server: Server) {}

  async handle(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): Promise<WSMessage | null> {
    switch (message.type) {
      case "reg":
        return this.handleReg(message, ws, client);
      case "create_room":
        return this.handleCreateRoom(message, ws, client);
      case "add_user_to_room":
        return this.handleAddUserToRoom(message, ws, client);
      case "add_ships":
        return this.handleAddShips(message, ws, client);
      case "attack":
        return this.handleAttack(message, ws, client);
      case "randomAttack":
        return this.handleRandomAttack(message, ws, client);
      default:
        return {
          type: "error",
          data: { error: true, errorText: `Unknown command type: ${message.type}` },
          id: 0,
        };
    }
  }

  private handleReg(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage {
    try {
      const data: RegRequest = typeof message.data === "string" ? JSON.parse(message.data) : message.data;
      const { name, password } = data;

      if (!name || !password) {
        return {
          type: "reg",
          data: {
            name: name || "",
            index: 0,
            error: true,
            errorText: "Name and password are required",
          },
          id: 0,
        };
      }

      try {
        const { player, isNew } = this.db.createOrGetPlayer(name, password);
        client.playerIndex = player.index;
        client.name = player.name;

        this.server.updateClient(ws, { playerIndex: player.index, name: player.name });

        // Broadcast winners update
        this.broadcastWinners();

        // Broadcast room update
        this.broadcastRooms();

        return {
          type: "reg",
          data: {
            name: player.name,
            index: player.index,
            error: false,
            errorText: "",
          },
          id: 0,
        };
      } catch (error: any) {
        return {
          type: "reg",
          data: {
            name: name,
            index: 0,
            error: true,
            errorText: error.message || "Invalid password",
          },
          id: 0,
        };
      }
    } catch (error) {
      return {
        type: "reg",
        data: {
          name: "",
          index: 0,
          error: true,
          errorText: "Invalid request format",
        },
        id: 0,
      };
    }
  }

  private handleCreateRoom(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage | null {
    if (!client.playerIndex || !client.name) {
      return {
        type: "error",
        data: { error: true, errorText: "Player not registered" },
        id: 0,
      };
    }

    const room = this.db.createRoom(client.playerIndex, client.name);
    this.broadcastRooms();

    return null; // No direct response, broadcast handles it
  }

  private handleAddUserToRoom(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage | null {
    if (!client.playerIndex || !client.name) {
      return {
        type: "error",
        data: { error: true, errorText: "Player not registered" },
        id: 0,
      };
    }

    try {
      const data: AddUserToRoomRequest =
        typeof message.data === "string" ? JSON.parse(message.data) : message.data;
      const { indexRoom } = data;

      const room = this.db.addPlayerToRoom(indexRoom, client.playerIndex, client.name);
      if (!room) {
        return {
          type: "error",
          data: { error: true, errorText: "Room not found or full" },
          id: 0,
        };
      }

      // Remove room from available rooms
      this.db.removeRoom(indexRoom);

      // Create game
      const game = this.db.createGame(room);

      // Send create_game to both players
      const playerIndices = room.roomUsers.map((u) => u.index);
      for (const user of room.roomUsers) {
        this.server.sendToPlayer(user.index, {
          type: "create_game",
          data: {
            idGame: game.gameId,
            idPlayer: user.index,
          },
          id: 0,
        });
      }

      this.broadcastRooms();
      return null;
    } catch (error) {
      return {
        type: "error",
        data: { error: true, errorText: "Invalid request format" },
        id: 0,
      };
    }
  }

  private handleAddShips(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage | null {
    if (!client.playerIndex) {
      return {
        type: "error",
        data: { error: true, errorText: "Player not registered" },
        id: 0,
      };
    }

    try {
      const data: AddShipsRequest =
        typeof message.data === "string" ? JSON.parse(message.data) : message.data;
      const { gameId, ships, indexPlayer } = data;

      if (indexPlayer !== client.playerIndex) {
        return {
          type: "error",
          data: { error: true, errorText: "Invalid player index" },
          id: 0,
        };
      }

      const success = this.db.placeShips(gameId, indexPlayer, ships);
      if (!success) {
        return {
          type: "error",
          data: { error: true, errorText: "Invalid ship placement" },
          id: 0,
        };
      }

      // Check if both players are ready
      if (this.db.isGameReady(gameId)) {
        const game = this.db.getGame(gameId);
        if (game) {
          // Send start_game to both players
          for (const [playerIndex, player] of game.players.entries()) {
            this.server.sendToPlayer(playerIndex, {
              type: "start_game",
              data: {
                ships: player.ships,
                currentPlayerIndex: game.currentPlayer,
              },
              id: 0,
            });
          }

          // Send turn
          this.broadcastTurn(gameId);
        }
      }

      return null;
    } catch (error) {
      return {
        type: "error",
        data: { error: true, errorText: "Invalid request format" },
        id: 0,
      };
    }
  }

  private handleAttack(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage | null {
    if (!client.playerIndex) {
      return {
        type: "error",
        data: { error: true, errorText: "Player not registered" },
        id: 0,
      };
    }

    try {
      const data: AttackRequest =
        typeof message.data === "string" ? JSON.parse(message.data) : message.data;
      const { gameId, x, y, indexPlayer } = data;

      if (indexPlayer !== client.playerIndex) {
        return {
          type: "error",
          data: { error: true, errorText: "Invalid player index" },
          id: 0,
        };
      }

      const game = this.db.getGame(gameId);
      if (!game) {
        return {
          type: "error",
          data: { error: true, errorText: "Game not found" },
          id: 0,
        };
      }

      if (game.currentPlayer !== indexPlayer) {
        return {
          type: "error",
          data: { error: true, errorText: "Not your turn" },
          id: 0,
        };
      }

      if (game.isFinished) {
        return {
          type: "error",
          data: { error: true, errorText: "Game is finished" },
          id: 0,
        };
      }

      const result = this.db.processAttack(gameId, indexPlayer, x, y);
      const playerIndices = Array.from(game.players.keys());

      // Send attack result to all players
      this.server.sendToPlayers(playerIndices, {
        type: "attack",
        data: {
          position: { x, y },
          currentPlayer: indexPlayer,
          status: result.status,
        },
        id: 0,
      });

      // If killed, send miss for all cells around the ship
      if (result.status === "killed" && result.killedCells) {
        const adjacentCells = this.getAdjacentCells(result.killedCells);
        for (const cell of adjacentCells) {
          // Check if cell is already hit
          const opponent = Array.from(game.players.values()).find(
            (p) => p.playerIndex !== indexPlayer
          );
          if (opponent) {
            const cellState = opponent.board[cell.y]?.[cell.x];
            if (cellState === 0) {
              // Only send if empty (not already hit)
              this.server.sendToPlayers(playerIndices, {
                type: "attack",
                data: {
                  position: cell,
                  currentPlayer: indexPlayer,
                  status: "miss",
                },
                id: 0,
              });
              opponent.board[cell.y][cell.x] = 2; // MISS
            }
          }
        }
      }

      // Check win condition
      if (this.db.checkWinCondition(gameId, indexPlayer)) {
        this.db.finishGame(gameId, indexPlayer);
        this.server.sendToPlayers(playerIndices, {
          type: "finish",
          data: {
            winPlayer: indexPlayer,
          },
          id: 0,
        });
        this.broadcastWinners();
        return null;
      }

      // Switch turn if miss
      if (result.status === "miss") {
        this.db.switchTurn(gameId);
      }

      // Send turn update
      this.broadcastTurn(gameId);

      return null;
    } catch (error: any) {
      return {
        type: "error",
        data: { error: true, errorText: error.message || "Invalid request format" },
        id: 0,
      };
    }
  }

  private handleRandomAttack(
    message: WSMessage,
    ws: WebSocket,
    client: { playerIndex?: number | string; name?: string }
  ): WSMessage | null {
    if (!client.playerIndex) {
      return {
        type: "error",
        data: { error: true, errorText: "Player not registered" },
        id: 0,
      };
    }

    try {
      const data: RandomAttackRequest =
        typeof message.data === "string" ? JSON.parse(message.data) : message.data;
      const { gameId, indexPlayer } = data;

      if (indexPlayer !== client.playerIndex) {
        return {
          type: "error",
          data: { error: true, errorText: "Invalid player index" },
          id: 0,
        };
      }

      const game = this.db.getGame(gameId);
      if (!game) {
        return {
          type: "error",
          data: { error: true, errorText: "Game not found" },
          id: 0,
        };
      }

      if (game.currentPlayer !== indexPlayer) {
        return {
          type: "error",
          data: { error: true, errorText: "Not your turn" },
          id: 0,
        };
      }

      if (game.isFinished) {
        return {
          type: "error",
          data: { error: true, errorText: "Game is finished" },
          id: 0,
        };
      }

      // Find opponent
      let opponent;
      for (const player of game.players.values()) {
        if (player.playerIndex !== indexPlayer) {
          opponent = player;
          break;
        }
      }

      if (!opponent) {
        return {
          type: "error",
          data: { error: true, errorText: "Opponent not found" },
          id: 0,
        };
      }

      // Find random empty cell
      const availableCells: Position[] = [];
      for (let y = 0; y < 10; y++) {
        for (let x = 0; x < 10; x++) {
          const cell = opponent.board[y][x];
          if (cell === 0 || cell === 1) {
            // EMPTY or SHIP (not hit yet)
            availableCells.push({ x, y });
          }
        }
      }

      if (availableCells.length === 0) {
        return {
          type: "error",
          data: { error: true, errorText: "No available cells" },
          id: 0,
        };
      }

      const randomCell = availableCells[Math.floor(Math.random() * availableCells.length)];

      // Process attack
      return this.handleAttack(
        {
          type: "attack",
          data: {
            gameId,
            x: randomCell.x,
            y: randomCell.y,
            indexPlayer,
          },
          id: 0,
        },
        ws,
        client
      );
    } catch (error: any) {
      return {
        type: "error",
        data: { error: true, errorText: error.message || "Invalid request format" },
        id: 0,
      };
    }
  }

  private getAdjacentCells(cells: Position[]): Position[] {
    const adjacent: Position[] = [];
    const processed = new Set<string>();

    for (const cell of cells) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = cell.x + dx;
          const y = cell.y + dy;
          if (x >= 0 && x < 10 && y >= 0 && y < 10) {
            const key = `${x},${y}`;
            if (!processed.has(key)) {
              // Check if this cell is part of the ship
              const isShipCell = cells.some((c) => c.x === x && c.y === y);
              if (!isShipCell) {
                adjacent.push({ x, y });
                processed.add(key);
              }
            }
          }
        }
      }
    }

    return adjacent;
  }

  private broadcastRooms(): void {
    const rooms = this.db.getAvailableRooms();
    const roomsData = rooms.map((room) => ({
      roomId: room.roomId,
      roomUsers: room.roomUsers,
    }));

    this.server.broadcast({
      type: "update_room",
      data: roomsData,
      id: 0,
    });
  }

  private broadcastWinners(): void {
    const winners = this.db.getAllWinners();
    this.server.broadcast({
      type: "update_winners",
      data: winners,
      id: 0,
    });
  }

  private broadcastTurn(gameId: number | string): void {
    const game = this.db.getGame(gameId);
    if (!game) return;

    const playerIndices = Array.from(game.players.keys());
    this.server.sendToPlayers(playerIndices, {
      type: "turn",
      data: {
        currentPlayer: game.currentPlayer,
      },
      id: 0,
    });
  }
}

