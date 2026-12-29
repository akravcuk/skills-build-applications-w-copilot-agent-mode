import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Entry = { teamName: string; totalPoints: number; rank: number };

export default function Leaderboard() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    getJson<{ leaderboard: Entry[] }>('/api/leaderboard')
      .then((data) => setEntries(data.leaderboard))
      .catch(() => setError('Unable to load leaderboard.'))
      .finally(() => setLoading(false));
  }, []);
  return <section className="card h-100"><div className="card-body"><h2 className="h4">Leaderboard</h2><p>Compare team point totals.</p>
    {loading && <p role="status">Loading leaderboard...</p>}
    {!loading && error && <p role="alert">{error}</p>}
    {!loading && !error && entries.length === 0 && <p>No leaderboard rankings yet.</p>}
    {!loading && !error && entries.map((entry) => <p key={entry.rank}>{entry.rank}. {entry.teamName} — {entry.totalPoints} points</p>)}
  </div></section>;
}
