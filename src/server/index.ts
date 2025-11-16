import WebSocket, { WebSocketServer } from "ws";
import { Database } from "../database";
import { MessageHandler } from "./messageHandler";
import { WSMessage } from "../types";

export class Server {
  private wss: WebSocketServer;
  private db: Database;
  private messageHandler: MessageHandler;
  private clients: Map<WebSocket, { playerIndex?: number | string; name?: string }> = new Map();

  constructor(port: number) {
    this.wss = new WebSocketServer({ port });
    this.db = new Database();
    this.messageHandler = new MessageHandler(this.db, this);

    this.wss.on("listening", () => {
      const address = this.wss.address();
      if (typeof address === "object" && address !== null) {
        console.log(`WebSocket server is listening on ws://localhost:${address.port}`);
      } else {
        console.log(`WebSocket server is listening on ws://localhost:${port}`);
      }
    });

    this.wss.on("connection", (ws: WebSocket) => {
      this.handleConnection(ws);
    });

    // Graceful shutdown
    process.on("SIGINT", () => {
      console.log("\nShutting down WebSocket server...");
      this.wss.close(() => {
        console.log("WebSocket server closed");
        process.exit(0);
      });
    });

    process.on("SIGTERM", () => {
      console.log("\nShutting down WebSocket server...");
      this.wss.close(() => {
        console.log("WebSocket server closed");
        process.exit(0);
      });
    });
  }

  private handleConnection(ws: WebSocket): void {
    this.clients.set(ws, {});

    ws.on("message", async (data: WebSocket.Data) => {
      try {
        const message: WSMessage = JSON.parse(data.toString());
        console.log("Received command:", JSON.stringify(message, null, 2));

        const client = this.clients.get(ws);
        if (client) {
          const response = await this.messageHandler.handle(message, ws, client);
          if (response) {
            console.log("Response:", JSON.stringify(response, null, 2));
            ws.send(JSON.stringify(response));
          }
        }
      } catch (error) {
        console.error("Error processing message:", error);
        ws.send(
          JSON.stringify({
            type: "error",
            data: { error: true, errorText: "Invalid message format" },
            id: 0,
          })
        );
      }
    });

    ws.on("close", () => {
      const client = this.clients.get(ws);
      if (client) {
        console.log(`Client disconnected: ${client.name || "Unknown"}`);
      }
      this.clients.delete(ws);
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
    });
  }

  public getClients(): Map<WebSocket, { playerIndex?: number | string; name?: string }> {
    return this.clients;
  }

  public broadcast(message: WSMessage, exclude?: WebSocket): void {
    this.clients.forEach((client, ws) => {
      if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(message));
      }
    });
  }

  public sendToPlayer(playerIndex: number | string, message: WSMessage): void {
    this.clients.forEach((client, ws) => {
      if (client.playerIndex === playerIndex && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(message));
      }
    });
  }

  public sendToPlayers(playerIndices: (number | string)[], message: WSMessage): void {
    this.clients.forEach((client, ws) => {
      if (
        client.playerIndex &&
        playerIndices.includes(client.playerIndex) &&
        ws.readyState === WebSocket.OPEN
      ) {
        ws.send(JSON.stringify(message));
      }
    });
  }

  public updateClient(ws: WebSocket, data: { playerIndex?: number | string; name?: string }): void {
    const client = this.clients.get(ws);
    if (client) {
      if (data.playerIndex !== undefined) client.playerIndex = data.playerIndex;
      if (data.name !== undefined) client.name = data.name;
    }
  }
}

