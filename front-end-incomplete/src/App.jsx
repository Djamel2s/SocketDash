import { useState, useEffect, useRef, useCallback } from "react";

const WS_URL = "ws://localhost:3001";
const ICONS = [
  "😀",
  "🤖",
  "🐱",
  "🐸",
  "🦊",
  "👾",
  "🚀",
  "⭐",
  "😎",
  "🦄",
  "🐼",
  "🐯",
  "🦁",
  "🐵",
  "🐶",
  "🐰",
  "🐻",
  "🐧",
  "🦋",
  "🌈",
  "🔥",
  "💎",
  "🎮",
  "🎯",
];
const COIN_ICON = "🟡";
const DIRECTION_MAP = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  W: "up",
  s: "down",
  S: "down",
  a: "left",
  A: "left",
  d: "right",
  D: "right",
};

function JoinScreen({
  name,
  setName,
  selectedIcon,
  setSelectedIcon,
  onJoin,
  error,
  connected,
}) {
  return (
    <div className="join-screen">
      <h1>Socket Dash</h1>
      <p className="subtitle">Collect coins. Beat the clock. Win!</p>

      <div className="join-form">
        <label htmlFor="name">Your name</label>
        <input
          id="name"
          type="text"
          placeholder="Enter your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          disabled={!connected}
        />

        <p className="label">Choose your icon</p>
        <div className="icon-picker">
          {ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              className={`icon-btn ${selectedIcon === icon ? "selected" : ""}`}
              onClick={() => setSelectedIcon(icon)}
              disabled={!connected}
            >
              {icon}
            </button>
          ))}
        </div>

        {error && <p className="error-msg">{error}</p>}

        <button
          className="btn-primary"
          onClick={onJoin}
          disabled={!connected || !name.trim() || !selectedIcon}
        >
          {connected ? "Join Game" : "Connecting..."}
        </button>
      </div>
    </div>
  );
}

function Scoreboard({ players, currentPlayerId }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className="scoreboard">
      <h3>Scoreboard</h3>
      <ul>
        {sorted.map((player) => (
          <li
            key={player.id}
            className={player.id === currentPlayerId ? "you" : ""}
          >
            <span className="player-icon">{player.icon}</span>
            <span className="player-name">{player.name}</span>
            <span className="player-score">{player.score}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GameBoard({ board, players, coins, currentPlayerId }) {
  const cells = [];

  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      const playersHere = players.filter((p) => p.x === x && p.y === y);
      const coinHere = coins.find((c) => c.x === x && c.y === y);

      cells.push(
        <div key={`${x}-${y}`} className="cell">
          {coinHere && <span className="coin">{COIN_ICON}</span>}
          {playersHere.map((player) => (
            <span
              key={player.id}
              className={`player ${player.id === currentPlayerId ? "current-player" : ""}`}
              title={player.name}
            >
              {player.icon}
            </span>
          ))}
        </div>,
      );
    }
  }

  return (
    <div
      className="board"
      style={{
        gridTemplateColumns: `repeat(${board.width}, 1fr)`,
        gridTemplateRows: `repeat(${board.height}, 1fr)`,
      }}
    >
      {cells}
    </div>
  );
}

function WinnerOverlay({ winner, onPlayAgain }) {
  if (!winner) return null;

  const message = winner.tie
    ? `It's a tie! ${winner.name} — ${winner.score} pts`
    : `${winner.name} wins with ${winner.score} pts!`;

  return (
    <div className="overlay">
      <div className="overlay-content">
        <h2>Game Over!</h2>
        <p className="winner-text">{message}</p>
        <button className="btn-primary" onClick={onPlayAgain}>
          Play Again
        </button>
      </div>
    </div>
  );
}

function StatusBar({ status, timeLeft }) {
  let message = "";
  if (status === "waiting") message = "Waiting for players...";
  else if (status === "playing") message = "Go! Collect those coins!";
  else if (status === "game_over") message = "Time's up!";

  return (
    <div className="status-bar">
      <span className="status-msg">{message}</span>
      <span
        className={`timer ${timeLeft <= 10 && status === "playing" ? "urgent" : ""}`}
      >
        {status === "playing" || status === "game_over" ? `${timeLeft}s` : ""}
      </span>
    </div>
  );
}

export default function App() {
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [playerId, setPlayerId] = useState(null);
  const [name, setName] = useState("");
  const [selectedIcon, setSelectedIcon] = useState(ICONS[0]);
  const [error, setError] = useState("");
  const [gameState, setGameState] = useState(null);

  // TODO: WebSocket — store your WebSocket instance in this ref
  const wsRef = useRef(null);

  // TODO: WebSocket — send a JSON message to the server: { type, payload }
  const send = useCallback((type, payload) => {
    // Implement: wsRef.current.send(JSON.stringify({ type, payload }))
    wsRef.current?.send(JSON.stringify({ type, payload }));
  }, []);

  useEffect(() => {
    // TODO: WebSocket — connect to WS_URL on mount
    // - onopen: setConnected(true)
    // - onclose: setConnected(false), setJoined(false), show a disconnect error
    // - onmessage: parse JSON and handle "welcome", "game_state", and "error" types
    // - cleanup: close the socket when the component unmounts
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    ws.onopen = () => {
      setConnected(true);
      setError("");
    };

    ws.onclose = () => {
      setConnected(false);
      setJoined(false);
      setError("Disconnected from server. Please refresh to reconnect.");
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const { type, payload } = message;
        if (type === "welcome") {
          setPlayerId(payload.id);
        } else if (type === "game_state") {
          setGameState(payload);
          setJoined(true);
        } else if (type === "error") {
          setError(payload.message);
        }
      } catch (error) {
        console.error("Failed:", error);
      }
    };

    return () => {
      // TODO: WebSocket — close the connection here
      ws.close();
    };
  }, []);

  useEffect(() => {
    if (!joined || gameState?.status !== "playing") return;

    const handleKeyDown = (e) => {
      const direction = DIRECTION_MAP[e.key];
      if (!direction) return;

      e.preventDefault();
      // TODO: WebSocket — send a "move" message with { direction }
      send("move", { direction });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [joined, gameState?.status, send]);

  const handleJoin = () => {
    setError("");
    // TODO: WebSocket — send a "join_game" message with { name, icon }
    send("join_game", { name: name.trim(), icon: selectedIcon });
  };

  const handlePlayAgain = () => {
    // TODO: WebSocket — send a "restart_game" message
    send("restart_game");
  };

  if (!joined) {
    return (
      <div className="app">
        <JoinScreen
          name={name}
          setName={setName}
          selectedIcon={selectedIcon}
          setSelectedIcon={setSelectedIcon}
          onJoin={handleJoin}
          error={error}
          connected={connected}
        />
      </div>
    );
  }

  const currentPlayer = gameState?.players.find((p) => p.id === playerId);

  return (
    <div className="app game-view">
      <header className="game-header">
        <h1>Socket Dash</h1>
        {currentPlayer && (
          <p className="you-indicator">
            You: <span>{currentPlayer.icon}</span> {currentPlayer.name}
          </p>
        )}
      </header>

      {gameState && (
        <>
          <StatusBar status={gameState.status} timeLeft={gameState.timeLeft} />

          <div className="game-layout">
            <Scoreboard
              players={gameState.players}
              currentPlayerId={playerId}
            />

            <div className="board-wrapper">
              <GameBoard
                board={gameState.board}
                players={gameState.players}
                coins={gameState.coins}
                currentPlayerId={playerId}
              />
              {gameState.status === "game_over" && (
                <WinnerOverlay
                  winner={gameState.winner}
                  onPlayAgain={handlePlayAgain}
                />
              )}
            </div>
          </div>

          <p className="controls-hint">Use arrow keys or WASD to move</p>
        </>
      )}

      {error && <p className="error-banner">{error}</p>}
    </div>
  );
}
