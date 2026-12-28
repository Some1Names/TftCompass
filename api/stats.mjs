// GET /api/stats?id=Name%23TAG&server=sg2[&since=<newest match id you already have>][&start=20]
// Needs two environment variables in Vercel:
//   RIOT_API_KEY  the TFT key from developer.riotgames.com. It never leaves this file.
//   PLAYERS       who may be looked up, for example: Name#TAG, Friend#TAG
const ROUTE = { sg2: 'sea', tw2: 'sea', vn2: 'sea', oc1: 'sea', kr: 'asia', jp1: 'asia', na1: 'americas', br1: 'americas', la1: 'americas', la2: 'americas', euw1: 'europe', eun1: 'europe', tr1: 'europe', ru: 'europe', me1: 'europe' };
const COUNT = 20; // games per request. Personal keys allow 100 calls every 2 minutes
const seen = new Map(); // finished games never change, so a warm server keeps the last few hundred

const norm = s => s.normalize('NFC').replace(/\s+/g, ' ').replace(/ ?# ?/, '#').trim().toLowerCase();
const reply = (status, body, cache = 'no-store') => Response.json(body, { status, headers: { 'Cache-Control': cache } });
class Riot extends Error { constructor(status, wait) { super('riot ' + status); this.status = status; this.wait = wait; } }

async function riot(host, path, key) {
  for (let tries = 0; ; tries++) {
    const r = await fetch(`https://${host}.api.riotgames.com${path}`, { headers: { 'X-Riot-Token': key }, signal: AbortSignal.timeout(8000) });
    if (r.ok) return r.json();
    const wait = +r.headers.get('retry-after') || 0;
    if (tries < 1 && ((r.status === 429 && wait <= 2) || r.status >= 500)) { await new Promise(ok => setTimeout(ok, wait * 1000 || 400)); continue; }
    throw new Riot(r.status, wait);
  }
}

function slim(m, puuid) {
  const i = m.info, p = i.participants.find(x => x.puuid === puuid);
  if (!p) return null;
  return {
    id: m.metadata.match_id, t: i.game_datetime, q: i.queue_id ?? i.queueId ?? 0, s: i.tft_set_number, p: p.placement, l: p.level, r: p.last_round, g: p.gold_left, k: p.players_eliminated, d: p.total_damage_to_players || 0,
    u: (p.units || []).map(u => [u.character_id, u.tier, u.itemNames || []]),
  };
}

export async function GET(request) {
  const key = process.env.RIOT_API_KEY, players = (process.env.PLAYERS || '').split(',').map(norm).filter(Boolean);
  if (!key || !players.length) return reply(501, { error: 'setup', key: !!key, players: players.length > 0 });
  const q = new URL(request.url).searchParams, id = norm(q.get('id') || ''), server = q.get('server') || 'sg2', region = ROUTE[server];
  const [name, tag, more] = id.split('#');
  if (!name || !tag || more !== undefined || name.length > 32 || tag.length > 10) return reply(400, { error: 'id' });
  if (!region) return reply(400, { error: 'server' });
  if (!players.includes(id)) return reply(403, { error: 'player' });
  const start = Math.min(400, Math.max(0, parseInt(q.get('start'), 10) || 0)), since = q.get('since') || '';
  try {
    // accounts live on americas, asia and europe only; sea players are found through asia
    const acc = await riot(region === 'sea' ? 'asia' : region, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, key);
    const [entries, ids] = await Promise.all([
      riot(server, `/tft/league/v1/by-puuid/${acc.puuid}`, key),
      riot(region, `/tft/match/v1/matches/by-puuid/${acc.puuid}/ids?start=${start}&count=${COUNT}`, key),
    ]);
    const cut = ids.indexOf(since), want = cut < 0 ? ids : ids.slice(0, cut), games = [];
    let limited = false;
    for (let i = 0; i < want.length && !limited; i += 8) {
      const part = await Promise.allSettled(want.slice(i, i + 8).map(async m => {
        const k = m + acc.puuid;
        if (!seen.has(k)) { const g = slim(await riot(region, `/tft/match/v1/matches/${encodeURIComponent(m)}`, key), acc.puuid); if (seen.size > 600) seen.clear(); seen.set(k, g); }
        return seen.get(k);
      }));
      // stop at the first gap, so the list never has a hole that "since" would skip later
      for (const r of part) { if (r.status === 'rejected') { if (r.reason?.status === 404) continue; limited = true; break; } if (r.value) games.push(r.value); }
    }
    const e = entries.find(x => x.queueType === 'RANKED_TFT');
    return reply(200, { name: `${acc.gameName}#${acc.tagLine}`, server, rank: e ? { tier: e.tier, div: e.rank, lp: e.leaguePoints, wins: e.wins, losses: e.losses } : null, games, more: ids.length === COUNT && cut < 0, limited });
  } catch (err) {
    const s = err?.status;
    if (s === 404) return reply(404, { error: 'missing' });
    if (s === 401 || s === 403) return reply(502, { error: 'key' });
    if (s === 429) return reply(429, { error: 'busy', wait: err.wait || 120 });
    return reply(502, { error: 'riot' });
  }
}
