# How to run frontend (React + Vite)

Java API server in [`../java-backend`](../java-backend), so **both must be running**.

```text
Browser ──► Vite dev server (http://localhost:5173)
                 │  any request to /api/* is forwarded (proxied)
                 ▼
            Java API server (http://localhost:8080)   ← java-backend/src/ApiServer.java
                 │
                 └─ reads java-backend/data/stats_player_week_2025.csv
```

The proxy is set up in [`vite.config.js`](vite.config.js), so the React code just calls
`/api/...` and never needs to know the Java port.

## Requirements

| Tool | Version | Check with |
| --- | --- | --- |
| Node.js (includes npm) | 18 or newer | `node -v` |
| Java JDK | 17 or newer | `java -version` and `javac -version` |

## Running it

You need **two terminals**: one for the Java API and one for the frontend.
Start the API first.

### Terminal 1: start the Java API server

The API must be started **from inside `java-backend/`**, because it opens the CSV
using the relative path `data/stats_player_week_2025.csv`.

**Windows PowerShell**

```powershell
cd java-backend
New-Item -ItemType Directory -Force bin | Out-Null
javac -cp "lib/*" -d bin src/*.java
java -cp "bin;lib/*" ApiServer
```

**macOS / Linux**

```bash
cd java-backend
mkdir -p bin
javac -cp "lib/*" -d bin src/*.java
java -cp "bin:lib/*" ApiServer
```

> Windows separates classpath entries with `;` and macOS/Linux with `:`.
> That is the only difference between the two.

When it is ready it prints:

```text
API listening on http://localhost:8080
```

Leave this terminal open. Stop the server with `Ctrl+C`.
You only need to re-run `javac` after changing a `.java` file.

### Terminal 2: start the frontend

```powershell
cd frontend
npm install      # first time only, or after package.json changes
npm run dev
```

Vite prints a URL, normally **http://localhost:5173**. Open it in your browser.
Stop it with `Ctrl+C`.

### Using the app

1. Choose a **Position**. The player list loads from the API.
2. Choose a **Player**. A table for each stat shows every method's prediction and
   error. The best method is in **bold**.

## Checking that the API works by itself

With the Java server running, you can call it directly:

**Windows PowerShell**

```powershell
# List players for a position
Invoke-RestMethod "http://localhost:8080/api/players?position=QB"

# Get forecasts for one player
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/forecasts `
  -ContentType "application/json" `
  -Body '{"position":"QB","playerName":"Matthew Stafford"}'
```

**macOS / Linux**

```bash
curl "http://localhost:8080/api/players?position=QB"

curl -X POST http://localhost:8080/api/forecasts \
  -H "Content-Type: application/json" \
  -d '{"position":"QB","playerName":"Matthew Stafford"}'
```

## API reference

### `GET /api/players?position=QB`

```json
{ "players": ["Aaron Rodgers", "Baker Mayfield", "..."] }
```

### `POST /api/forecasts`

Request body:

```json
{ "position": "QB", "playerName": "Matthew Stafford" }
```

Response (shortened):

```json
{
  "playerName": "Matthew Stafford",
  "position": "QB",
  "gamesPlayed": 17,
  "stats": [
    {
      "stat": "passing_yards",
      "actual": 259.0,
      "forecasts": [
        { "method": "Naive", "predicted": 269.0, "absoluteError": 10.0 },
        { "method": "Simple MA (6 games)", "predicted": 315.17, "absoluteError": 56.17 }
      ],
      "bestMethod": "Naive",
      "worstMethod": "Weighted MA (6 games)",
      "bestError": 10.0,
      "worstError": 76.36
    }
  ]
}
```

Errors come back as `{ "error": "message" }`, and the frontend shows that message in red:

| Status | When |
| --- | --- |
| 400 | Missing or unsupported position, bad JSON, or the player plays a different position |
| 404 | Player name not found |
| 405 | Wrong HTTP method (players is `GET`, forecasts is `POST`) |
| 422 | Player does not have exactly 17 regular-season games, or has a non-numeric stat |
| 500 | Unexpected server error (the stack trace prints in the Java terminal) |

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Red message: *"The Java API is not responding. Is it running on port 8080?"* | Terminal 1 isn't running or crashed. Start the API server and refresh the page. |
| Java says `FileNotFoundException ... stats_player_week_2025.csv` | You started Java from the wrong folder. `cd java-backend` first. |
| Java says `Address already in use` | Something is already on port 8080, often an old API server. Close it, or on Windows find it with `netstat -ano \| findstr :8080`. |
| `javac` or `java` is not recognized | Install a JDK 17+ and make sure it's on your `PATH`. |
| `vite` is not recognized, or `Cannot find module` | Run `npm install` in `frontend/`. |
| Vite uses port 5174 instead of 5173 | 5173 was taken, so Vite picked the next free port. Use whatever URL it prints. |
| A player shows a "17 games required" error | This is expected. The forecasts need exactly 17 regular-season games (16 to train, 1 to test). |

## Files

| File | Purpose |
| --- | --- |
| [`src/App.jsx`](src/App.jsx) | The whole UI: dropdowns, API calls, and result tables |
| [`src/main.jsx`](src/main.jsx) | Mounts the React app into `index.html` |
| [`vite.config.js`](vite.config.js) | Enables React and proxies `/api` to `localhost:8080` |
| [`../java-backend/src/ApiServer.java`](../java-backend/src/ApiServer.java) | The API server the frontend talks to |
