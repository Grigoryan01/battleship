import dotenv from "dotenv";
import { Server } from "./server";

dotenv.config();

const PORT = process.env.WS_PORT ? parseInt(process.env.WS_PORT, 10) : 3001;

const server = new Server(PORT);

console.log("Battleship WebSocket Server");
console.log(`Port: ${PORT}`);
console.log(`WebSocket URL: ws://localhost:${PORT}`);

