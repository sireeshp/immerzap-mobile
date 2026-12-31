# Backend contract (proposed): match games that people make and share

Written for: the backend team. This is a proposal for you to change or reject. The app draws only what the server sends, so each part below lists what the server must return. Nothing here is built on the app side yet except the Games tab, which already shows what exists today.

## Goal
A person watching a match can play a sport game, make one, and share it. A game is tied to one match, is answered while the match is on, and settles itself from live match events. Prizes are Play Points only (no cash value, and no cash wording anywhere).

## What exists and is reused
- `GET /game-shows/builder` returns `{templates, fields, ai, room, reportReasons, limits}`. The `game_builder` rules (`publicGames`, `approvePublic`, `ai`, `aiDraftsPerDay`, `maxGamesPerUser`) and the report flow stay as they are.
- `GET /predictions/templates?sport=&matchId=` and `POST /predictions/community` (a question about a match, answered by `POST /predictions/community/{id}/answer`).
- `GET /quests/match/{matchId}`, `/scenarios`, `/parallel`, and `GET /sports/matches/{id}/together`.

## 1. A game definition (one shape for all games)
`POST /match-games` (signed in), `GET /match-games/{gameId}`. Creating also works through the existing AI and voice builder (`fill_game` fills this shape).

```json
{
  "gameId": "mg_123",
  "matchId": "m_456",
  "kind": "pick_one | over_under | next_event | spot_it | trivia | bracket",
  "title": "Next wicket",
  "rounds": [{
    "roundId": "r1",
    "prompt": "Who takes the next wicket?",
    "options": [{"id": "a", "label": "Bumrah"}, {"id": "b", "label": "Siraj"}],
    "opensAt": "2026-12-31T10:00:00Z",
    "locksAt": "event:next_delivery | 2026-12-31T10:05:00Z",
    "resolve": {"source": "match_event", "event": "wicket", "field": "bowlerId", "optionMap": {"a": "p_1", "b": "p_2"}}
  }],
  "scoring": {"points": 10, "streakBonus": true},
  "visibility": "private | friends | public",
  "status": "draft | held | open | locked | settled | void",
  "share": {"url": "https://immerzap.com/g/mg_123", "deepLink": "immerzap://g/mg_123"}
}
```
- `kind` decides which renderer the app uses. The app has one renderer per kind and no code per game. Unknown kinds are left out of the list, so you can add kinds without breaking old builds.
- `resolve.source` is `match_event` (settled by the sports engine), `crowd` (like micro-quests: the crowd decides when the window closes) or `host` (the creator reveals, as in What-If). Only `host` games may be created without a live feed.
- `locksAt` may be an event, such as "the next delivery" or "the whistle", so nobody can answer after the outcome is known.

## 2. Match list and play
- `GET /sports/matches/{id}/games` returns `{items: [Game], mine: [Game], canCreate: bool, reason?: string}`. Official, friends', public and the caller's own games, with `you: {answered, optionId, correct, points}` per round when signed in. `canCreate` and `reason` follow the `game_builder` switch and the person's limits, so the app needs no rule of its own.
- `POST /match-games/{gameId}/rounds/{roundId}/answer` with `{optionId}`. Errors: 409 locked, 403 not allowed (with a message the app shows as is).
- `GET /match-games/{gameId}/leaderboard?scope=friends|all`.
- Updates arrive on the existing `/betting/me/stream` (or the match stream) as `{type: "match_game", gameId, roundId, status}`, so the app doesn't poll.

## 3. Settlement
- The server settles a round from the match event feed and writes Play Points to the ledger with a reason code. Please add `game_win` and `game_loss` (reasons: "Game win" and "Missed game"), or the app shows the raw code.
- The server voids and refunds a round if the match is abandoned or the feed is missing, and sets `status: "void"` with a `message`.
- Play Points only. `entryCost` is optional and is spent from the Play Points balance. No cash, prize or winnings wording in any field.

## 4. Sharing
- `share.url` opens the game in the web app. Open Graph tags for the link (title, match, image) so a preview shows in chats.
- `POST /match-games/{gameId}/invite {userIds|contactIds}`, or reuse `/invite?kind=game&target={gameId}`. A friend who opens the link, signed in, lands on the game inside its match.
- `GET /g/{gameId}` returns the game with its match, so the app can open the match page first.

## 5. Safety and moderation
- Reuse the `game_builder` rules: `approvePublic` holds a public game (`status: "held"`) until a person approves it, `maxGamesPerUser`, and the AI drafts per day.
- Run text through the same moderation as game shows. The report flow (`reportReasons`) works on `/match-games/{gameId}/report`.
- Private and friends games skip approval but keep the report flow and rate limits.

## 6. Feature switches
- New switch `match_games`, off by country, store or person, like the others. The app hides the Games shelf's "make" actions when it is off or `canCreate` is false.
- Keep `casino` and money betting off for the Apple and Google stores (see `BACKEND_STORE_BUILDS.md`). Match games must not offer cash in those builds.

## 7. Sport templates the server provides
`GET /match-games/templates?sport=&matchId=` returns ready games for the match, such as "Next wicket", "Over under 8.5 runs", "First goal scorer", "Who wins the next set", and "Spot it" quests. Each one lists its `fields` (what the creator fills in), so the app draws one form for all templates. The AI builder uses the same list.

## What the app does once this exists
- The Games tab lists `/sports/matches/{id}/games` as cards (one renderer per `kind`), played inside the match sheet.
- "Make your own game" becomes a form made from `templates[].fields`, plus the AI and voice route.
- Share uses `share.url`, and the existing share sheet.

## Questions for you
1. Which sports have an event feed good enough for `match_event` today (cricket and football first?).
2. Can `locksAt` be an event, or only a time?
3. Should game points go in the ledger reasons above, or in a separate table?
