# Battleship Game Backend

A WebSocket-based backend server for the Battleship game.

## Requirements

- Node.js 24.10.0 or higher
- npm

## Installation

1. Install dependencies:
```bash
npm install
```

## Running the Server

Start the server:
```bash
npm run start
```

The server will start on port 3001 by default (configurable via `WS_PORT` environment variable).

## Development

For development with auto-reload:
```bash
npm run dev
```

## WebSocket Protocol

The server implements the following WebSocket message types:

### Player Registration
- `reg` - Register or login a player

### Room Management
- `create_room` - Create a new game room
- `add_user_to_room` - Join an existing room

### Game Setup
- `add_ships` - Place ships on the board
- `create_game` - Game created (server response)
- `start_game` - Game started (server response)

### Gameplay
- `attack` - Attack a coordinate
- `randomAttack` - Random attack
- `turn` - Turn information (server response)
- `finish` - Game finished (server response)

### Updates
- `update_room` - Room list update (broadcast)
- `update_winners` - Winners table update (broadcast)

All messages follow the format:
```json
{
  "type": "<message_type>",
  "data": <data_object_or_json_string>,
  "id": 0
}
```

## Features

- In-memory player database with authentication
- Room-based game matching
- Ship placement validation
- Turn-based gameplay
- Attack processing with hit/miss/kill detection
- Win condition detection
- Winners table tracking
- Broadcast updates to all connected clients

## Project Structure

```
src/
├── index.ts              # Entry point
├── server/
│   ├── index.ts          # WebSocket server
│   └── messageHandler.ts # Message handlers
├── database/
│   └── index.ts          # In-memory database
└── types/
    └── index.ts          # TypeScript types
```

## Environment Variables

- `WS_PORT` - WebSocket server port (default: 3001)

