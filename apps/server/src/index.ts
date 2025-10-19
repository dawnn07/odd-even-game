import { log } from "@repo/logger";
import { createServer } from "./server";
import http from "http";
import { WebSocketServer } from "ws";

const port = Number(process.env.PORT || 5001);

const app = createServer();
const server = http.createServer(app);

// Attach WebSocket server
const wss = new WebSocketServer({ server });

// Game state
let board: number[] = Array(25).fill(0);
type PlayerType = "ODD" | "EVEN";
type SocketWithPlayer = {
  send: (data: string) => void;
  close: () => void;
  readyState?: number;
  playerType?: PlayerType;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
};
type PlayerMap = { ODD: SocketWithPlayer | null; EVEN: SocketWithPlayer | null };
const players: PlayerMap = { ODD: null, EVEN: null };
let gameOver = false;

const LINES: number[][] = [
  [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]
];

function checkWin() {
  for (const line of LINES) {
    const values = line.map(i => board[i]);

    if (values.every(v => v % 2 === 1 && v > 0)) {
      return { winner: "ODD", line };
    }

    if (values.every(v => v % 2 === 0 && v > 0)) {
      return { winner: "EVEN", line };
    }
  }
  return null;
}

function broadcast(message: unknown, excludeWs: SocketWithPlayer | null = null) {
  const data = JSON.stringify(message);
  for (const client of Array.from(wss.clients)) {
    const c = client as unknown as SocketWithPlayer;
    // readyState 1 === OPEN
    if (c !== excludeWs && c.readyState === 1) {
      c.send(data);
    }
  }
}

function broadcastToAll(message: unknown) {
  broadcast(message, null);
}

wss.on("connection", (ws: SocketWithPlayer) => {
  log("New WebSocket client connected");

  // Assign player
  let assignedPlayer: PlayerType | null = null;
  if (!players.ODD) {
    assignedPlayer = "ODD";
    players.ODD = ws;
  } else if (!players.EVEN) {
    assignedPlayer = "EVEN";
    players.EVEN = ws;
  } else {
    // Game full
    ws.send(JSON.stringify({ type: "ERROR", message: "Game is full" }));
    ws.close();
    return;
  }

  // Store playerType on socket (as any) for logging
  ws.playerType = assignedPlayer;

  // Send player assignment and current board
  ws.send(JSON.stringify({ type: "PLAYER_ASSIGNED", player: assignedPlayer, board }));

  if (players.ODD && players.EVEN) {
    broadcastToAll({ type: "GAME_START", message: "Both players connected! Game starting..." });
  }

  ws.on("message", (message: unknown) => {
    if (gameOver) return;

    try {
      const raw = typeof message === "string" ? message : String(message);
      const data = JSON.parse(raw);

      if (data.type === "INCREMENT") {
        const { square } = data as { square: number };

        if (typeof square !== "number" || square < 0 || square >= 25) return;

        board[square] += 1;
  log(`Player ${ws.playerType} incremented square ${square} to ${board[square]}`);

        broadcastToAll({ type: "UPDATE", square, value: board[square] });

        const result = checkWin();
        if (result) {
          gameOver = true;
          broadcastToAll({ type: "GAME_OVER", winner: result.winner, winningLine: result.line });
          log(`Game Over! ${result.winner} player wins!`);
        }
      }
    } catch (err) {
      console.error("Error processing message:", err);
    }
  });

  ws.on("close", () => {
    log(`Player ${ws.playerType} disconnected`);

    if (players.ODD === ws) players.ODD = null;
    if (players.EVEN === ws) players.EVEN = null;

    broadcastToAll({ type: "PLAYER_DISCONNECTED", message: "Opponent disconnected" });

    // Reset game
    board = Array(25).fill(0);
    gameOver = false;
  });
});

server.listen(port, () => {
  log(`api running on ${port}`);
});
