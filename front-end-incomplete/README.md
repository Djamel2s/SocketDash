# Socket Dash — Frontend (Student Version)

This is the **incomplete** frontend for Socket Dash. All UI components are built — your job is to wire up the WebSocket communication.

The backend server (`../backend`) is fully functional. Connect this frontend to it at `ws://localhost:3001`.

## Your task

Open `src/App.jsx` and look for `TODO: WebSocket` comments. You need to implement:

1. **Connect** to the server on mount (`WS_URL`)
2. **Send** messages using `send(type, payload)`
3. **Handle** incoming messages and update React state

### Messages to send (client → server)

| type | payload |
|------|---------|
| `join_game` | `{ name, icon }` |
| `move` | `{ direction }` — `"up"`, `"down"`, `"left"`, or `"right"` |
| `restart_game` | _(none)_ |

### Messages to handle (server → client)

| type | what to do |
|------|------------|
| `welcome` | save `payload.playerId`, set `joined` to `true` |
| `game_state` | save the full payload in `gameState` |
| `error` | show `payload.message` in `error` |

## Setup

```bash
npm install
npm run dev
```

Make sure the backend is running first:

```bash
cd ../backend
npm start
```

Open **http://localhost:5173** when done.

## Reference

Compare your solution with the completed frontend in `../frontend` once finished.
