# TFTCompass

TFT Set 19 comp picker: which comp fits your start, how to play it at every level, and how your own games went.

It is a plain website with no build step.

| File | What it is |
|---|---|
| `index.html` | The whole page: layout, comp data and code |
| `api/stats.mjs` | Server function for the Stats page. The only place that uses the Riot key |
| `*.webp`, `traits.png`, `fonts/` | Pictures and fonts |
| `vercel.json` | Cache headers |

## Stats page setup

Add two environment variables in Vercel, under Settings > Environment Variables, then redeploy:

- `RIOT_API_KEY`: a key with TFT access from https://developer.riotgames.com. Never put it in this repo.
- `PLAYERS`: who can be looked up, separated by commas, like `Name#TAG, Friend#TAG`

Everything except the Stats page works without them.

## Notice

TFTCompass isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
