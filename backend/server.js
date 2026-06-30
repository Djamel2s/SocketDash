const { WebSocketServer } = require("ws");
const { randomUUID } = require("crypto");

const PORT = 3001;
const BOARD_WIDTH = 15;
const BOARD_HEIGHT = 15;
const GAME_DURATION = 60;
const COIN_COUNT = 5;

const game = {
  status: "waiting",
  players: new Map(),
  coins: [],
  timeLeft: GAME_DURATION,
  winner: null,
  timerInterval: null,
};

function send(ws, type, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function broadcast(type, payload) {
  const message = JSON.stringify({ type, payload });
  for (const { ws } of game.players.values()) {
    if (ws.readyState === ws.OPEN) {
      ws.send(message);
    }
  }
}

function getOccupiedCells(excludePlayerId = null) {
  const occupied = new Set();
  for (const [id, player] of game.players) {
    if (id !== excludePlayerId) {
      occupied.add(`${player.x},${player.y}`);
    }
  }
  for (const coin of game.coins) {
    occupied.add(`${coin.x},${coin.y}`);
  }
  return occupied;
}

function getRandomEmptyCell(excludePlayerId = null) {
  const occupied = getOccupiedCells(excludePlayerId);
  const empty = [];

  for (let y = 0; y < BOARD_HEIGHT; y++) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      if (!occupied.has(`${x},${y}`)) {
        empty.push({ x, y });
      }
    }
  }

  if (empty.length === 0) return null;
  return empty[Math.floor(Math.random() * empty.length)];
}

function spawnCoin() {
  const cell = getRandomEmptyCell();
  if (!cell) return;
  game.coins.push({ id: randomUUID(), x: cell.x, y: cell.y });
}

function spawnInitialCoins() {
  game.coins = [];
  for (let i = 0; i < COIN_COUNT; i++) {
    spawnCoin();
  }
}

function getGameStatePayload() {
  return {
    status: game.status,
    board: { width: BOARD_WIDTH, height: BOARD_HEIGHT },
    timeLeft: game.timeLeft,
    players: Array.from(game.players.values()).map(({ id, name, icon, x, y, score }) => ({
      id,
      name,
      icon,
      x,
      y,
      score,
    })),
    coins: game.coins.map(({ id, x, y }) => ({ id, x, y })),
    winner: game.winner,
  };
}

function broadcastGameState() {
  broadcast("game_state", getGameStatePayload());
}

function determineWinner() {
  const players = Array.from(game.players.values());
  if (players.length === 0) return null;

  const maxScore = Math.max(...players.map((p) => p.score));
  const topPlayers = players.filter((p) => p.score === maxScore);

  if (topPlayers.length === 1) {
    return { id: topPlayers[0].id, name: topPlayers[0].name, score: topPlayers[0].score };
  }

  return {
    id: null,
    name: topPlayers.map((p) => p.name).join(" & "),
    score: maxScore,
    tie: true,
  };
}

function endGame() {
  if (game.status !== "playing") return;

  game.status = "game_over";
  game.winner = determineWinner();

  if (game.timerInterval) {
    clearInterval(game.timerInterval);
    game.timerInterval = null;
  }

  broadcastGameState();
}

function startTimer() {
  if (game.timerInterval) {
    clearInterval(game.timerInterval);
  }

  game.timeLeft = GAME_DURATION;
  game.timerInterval = setInterval(() => {
    if (game.status !== "playing") return;

    game.timeLeft -= 1;
    broadcastGameState();

    if (game.timeLeft <= 0) {
      endGame();
    }
  }, 1000);
}

function startGame() {
  if (game.status === "playing") return;

  game.status = "playing";
  game.winner = null;
  startTimer();
  broadcastGameState();
}

function resetGame() {
  if (game.timerInterval) {
    clearInterval(game.timerInterval);
    game.timerInterval = null;
  }

  game.status = "waiting";
  game.timeLeft = GAME_DURATION;
  game.winner = null;

  for (const player of game.players.values()) {
    player.score = 0;
    const cell = getRandomEmptyCell(player.id);
    if (cell) {
      player.x = cell.x;
      player.y = cell.y;
    }
  }

  spawnInitialCoins();

  if (game.players.size > 0) {
    startGame();
  } else {
    broadcastGameState();
  }
}

function handleMove(playerId, direction) {
  if (game.status !== "playing") return;

  const player = game.players.get(playerId);
  if (!player) return;

  const moves = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  const delta = moves[direction];
  if (!delta) return;

  const newX = player.x + delta.x;
  const newY = player.y + delta.y;

  if (newX < 0 || newX >= BOARD_WIDTH || newY < 0 || newY >= BOARD_HEIGHT) {
    return;
  }

  player.x = newX;
  player.y = newY;

  const coinIndex = game.coins.findIndex((c) => c.x === newX && c.y === newY);
  if (coinIndex !== -1) {
    game.coins.splice(coinIndex, 1);
    player.score += 1;
    spawnCoin();
  }

  broadcastGameState();
}

function handleJoin(ws, name, icon) {
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    send(ws, "error", { message: "Please enter a valid name." });
    return;
  }

  if (!icon || typeof icon !== "string") {
    send(ws, "error", { message: "Please choose an icon." });
    return;
  }

  const trimmedName = name.trim().slice(0, 20);
  const playerId = randomUUID();
  const cell = getRandomEmptyCell();

  if (!cell) {
    send(ws, "error", { message: "Board is full. Try again later." });
    return;
  }

  const player = {
    id: playerId,
    name: trimmedName,
    icon,
    x: cell.x,
    y: cell.y,
    score: 0,
    ws,
  };

  game.players.set(playerId, player);
  ws.playerId = playerId;

  send(ws, "welcome", { playerId });

  if (game.status === "waiting") {
    if (game.coins.length === 0) {
      spawnInitialCoins();
    }
    startGame();
  } else if (game.status === "game_over") {
    resetGame();
  } else {
    broadcastGameState();
  }
}

function handleDisconnect(playerId) {
  if (!playerId) return;

  game.players.delete(playerId);

  if (game.players.size === 0) {
    if (game.timerInterval) {
      clearInterval(game.timerInterval);
      game.timerInterval = null;
    }
    game.status = "waiting";
    game.timeLeft = GAME_DURATION;
    game.winner = null;
    game.coins = [];
  } else {
    broadcastGameState();
  }
}

function handleMessage(ws, data) {
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    send(ws, "error", { message: "Invalid message format." });
    return;
  }

  const { type, payload } = message;

  switch (type) {
    case "join_game":
      if (ws.playerId) {
        send(ws, "error", { message: "You have already joined." });
        return;
      }
      handleJoin(ws, payload?.name, payload?.icon);
      break;

    case "move":
      if (!ws.playerId) {
        send(ws, "error", { message: "Join the game first." });
        return;
      }
      handleMove(ws.playerId, payload?.direction);
      break;

    case "restart_game":
      if (!ws.playerId) {
        send(ws, "error", { message: "Join the game first." });
        return;
      }
      resetGame();
      break;

    default:
      send(ws, "error", { message: `Unknown message type: ${type}` });
  }
}

const wss = new WebSocketServer({ port: PORT });

wss.on("connection", (ws) => {
  ws.on("message", (data) => handleMessage(ws, data));

  ws.on("close", () => {
    handleDisconnect(ws.playerId);
  });

  ws.on("error", () => {
    handleDisconnect(ws.playerId);
  });
});

spawnInitialCoins();
console.log(`Socket Dash server running on ws://localhost:${PORT}`);
