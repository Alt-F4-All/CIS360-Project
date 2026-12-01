import { useState, useEffect } from 'react'

const POSITIONS = ['QB', 'RB', 'WR']

function formatNumber(n) {
    return n.toFixed(1)
}

function formatStatName(stat) {
    return stat.replaceAll('_', ' ')
}

function StatTable({ stat }) {
    return (
        <section>
            <h3>{formatStatName(stat.stat)}</h3>
            <p>Actual in game 17: {formatNumber(stat.actual)}</p>
            <table>
                <thead>
                    <tr>
                        <th>Method</th>
                        <th>Predicted</th>
                        <th>Error</th>
                    </tr>
                </thead>
                <tbody>
                    {stat.forecasts.map((f) => (
                        <tr
                            key={f.method}
                            style={f.method === stat.bestMethod ? { fontWeight: 'bold' } : undefined}
                        >
                            <td>{f.method}</td>
                            <td>{formatNumber(f.predicted)}</td>
                            <td>{formatNumber(f.absoluteError)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p>
                Best: {stat.bestMethod} (off by {formatNumber(stat.bestError)})<br />
                Worst: {stat.worstMethod} (off by {formatNumber(stat.worstError)})
            </p>
        </section>
    )
}

function ForecastResults({ forecast }) {
    return (
        <div>
            <h2>{forecast.playerName} ({forecast.position})</h2>
            <p>Each method uses the first 16 games and is scored against game 17.</p>
            {forecast.stats.map((s) => (
                <StatTable key={s.stat} stat={s} />
            ))}
        </div>
    )
}

async function fetchJson(url, options) {
    let res
    try {
        res = await fetch(url, options)
    } catch {
        throw new Error('Could not reach the server.')
    }
    let data
    try {
        data = await res.json()
    } catch {
        // When Java isn't running, the Vite proxy returns a non-JSON error
        throw new Error('The Java API is not responding. Is it running on port 8080?')
    }

    if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`)
    return data
}

export default function MyApp() {

    const [position, setPosition] = useState('')
    const [playerName, setPlayerName] = useState('')
    const [playersState, setPlayersState] = useState('idle')
    const [playersError, setPlayersError] = useState('')
    const [players, setPlayers] = useState([])
    const [forecast, setForecast] = useState(null)
    const [forecastState, setForecastState] = useState('idle')
    const [forecastError, setForecastError] = useState('')

    async function loadForecast(name) {
        setPlayerName(name)
        setForecastState('loading')
        setForecast(null)
        try {
            const data = await fetchJson('/api/forecasts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ position, playerName: name }),
            })
            setForecast(data)
            setForecastState('ready')
        } catch (err) {
            setForecastError(err.message)
            setForecastState('error')
        }
    }

    useEffect(() => {
        if (!position) return
        let cancelled = false
        setPlayersState('loading')
        setPlayers([])
        setPlayerName('')
        setForecast(null)
        setForecastState('idle')

        fetchJson(`/api/players?position=${encodeURIComponent(position)}`)
            .then((data) => { if (!cancelled) { setPlayers(data.players); setPlayersState('ready') } })
            .catch((err) => { if (!cancelled) { setPlayersError(err.message); setPlayersState('error') } })

        return () => { cancelled = true }
    }, [position])

    return (
        <>
            <div>
                <label>
                    Position
                    <select value={position} onChange={(e) => setPosition(e.target.value)}>
                        <option value="" disabled>Select a position</option>
                        {POSITIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                        ))}
                    </select>
                </label>

                <label>
                    Player
                    <select
                        value={playerName}
                        onChange={(e) => loadForecast(e.target.value)}
                        disabled={playersState !== 'ready' || players.length === 0}
                    >
                        <option value="" disabled>
                            {playersState === 'loading' ? 'Loading players…' : 'Select a player'}
                        </option>
                        {players.map((name) => (
                            <option key={name} value={name}>{name}</option>
                        ))}
                    </select>
                </label>
                {!position && <p>Choose a position to get started.</p>}

                {playersState === 'error' && (
                    <p role="alert" style={{ color: 'crimson' }}>{playersError}</p>
                )}

                {playersState === 'ready' && players.length === 0 && (
                    <p>No {position} players found.</p>
                )}
            </div>

            {playersState === 'ready' && players.length > 0 && forecastState === 'idle' && (
                <p>Select a player to see their forecasts.</p>
            )}

            {forecastState === 'loading' && <p>Calculating forecasts for {playerName}…</p>}

            {forecastState === 'error' && (
                <p role="alert" style={{ color: 'crimson' }}>{forecastError}</p>
            )}

            {forecastState === 'ready' && forecast && (
                <ForecastResults forecast={forecast} />
            )}
        </>
        
    )
}

