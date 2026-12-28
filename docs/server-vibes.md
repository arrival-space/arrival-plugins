# Server classes (this.server)

A vibe file may export a second class next to its `ArrivalScript`: a **server class**, marked
`static server = true`. The platform runs it once per Space on its own server while players are in the
Space, the same instance for everyone. The browser class runs in every visitor's browser as always; the two
talk through `this.server`. API 1.49.0.

One server instance decides for everyone: waves, scores, rounds, who hit whom, whose turn it is. It does not
sleep in a background tab, does not hand over when a player leaves, and players cannot take it over.
`ArrivalSpace.net` stays as it is (player to player, see `multiplayer.md`).

## The file

```javascript
// both classes in one .mjs; code at the top of the file (settings, rules, math) is shared by both
const GOAL = 10;

export class ClickRace extends ArrivalScript {
    static scriptName = "clickRace";

    initialize() {
        this.server.onState((state) => this.log("clicks", state.clicks, "leader", state.leader));
        this.server.on("won", (data) => this.log("winner", data.userID));
    }
    click() {                                        // from whatever the vibe draws or listens to

        this.server.send("click");
    }
}

export class ClickRaceServer {
    static server = true;
    static tickRate = 10;

    start(saved) {
        this.clicks = {};
        this.best = saved?.best ?? 0;
        this.setState({ clicks: 0, leader: null });
    }
    message(player, type) {
        if (type !== "click") return;
        const n = (this.clicks[player.socketId] = (this.clicks[player.socketId] ?? 0) + 1);
        this.setState({ clicks: n, leader: player.socketId });
        if (n >= GOAL) {
            this.broadcast("won", { userID: player.userID });
            this.clicks = {};
        }
    }
    save() {
        return { best: this.best };
    }
}
```

- The server class has no base class. It is found by `static server = true` on an exported class.
- One server class per vibe file. Each vibe entity of a Space with such a file is its own instance.
- A complete small game: `examples/hold-the-ring.mjs`.

## Server class

Methods (all optional, may be `async`):

| method | called |
|---|---|
| `start(saved)` | the Space starts, or this vibe's file changed; `saved` is the last `save()` result or `null` |
| `join(player)` | a player's browser has loaded this vibe |
| `leave(player)` | that player left the Space or unloaded the vibe |
| `message(player, type, data)` | the browser class called `this.server.send(type, data)` |
| `tick(dt)` | `static tickRate` times a second (1–30, default 10); `dt` in seconds |
| `save()` | on idle stop, server deploys, file changes and every 5 min; returns JSON-able data (synchronous: a promise or a throw keeps the last save) |

`player`: `{ socketId, userID, isEditor, pos: { x, y, z }, rot }`. `socketId` equals the browser's
`ArrivalSpace.net.getNetworkId()`. `userID` is `null` unless the realtime server verified the player.
`pos` / `rot` come from the movement stream (what each client reports), fresh at every tick.

On `this`:

| member | |
|---|---|
| `players` | `Map` socketId → player, the players who have loaded this vibe |
| `params` | the vibe entity's `params`; replaced with the new values when they change (no restart) |
| `send(socketId \| [socketIds], type, data)` | to some players |
| `broadcast(type, data, { except })` | to every player in the Space; `except`: socketId or array |
| `setState(obj)` / `state` | shared state: every player gets it on change and when they join |
| `setTimeout` / `setInterval` / `clearTimeout` / `clearInterval` | also as globals; run on the tick clock (fire at the first tick after they are due) |
| `now()` | `Date.now()` |
| `log` / `warn` / `error` | the Space's server log (`console.*` too) |

On the server the file is loaded as a module with the browser's globals as stand-ins, so the browser class can
be defined. Real there: the engine's `pc.math`, `pc.Vec2`, `pc.Vec3`, `pc.Quat`, `Math`, `JSON`, `Date`, `Map`/`Set`, typed arrays, promises.
Everything else of the browser (`pc.*` otherwise, `ArrivalSpace`, `ArrivalScript` instances, `window`,
`document`, `fetch`, entities, the scene) throws from a server class:
`X is not available in a server class: the server has no engine, scene or page (only pc.math, pc.Vec2, pc.Vec3 and pc.Quat)`.
No `import`, `WebSocket`, `WebAssembly`, files or environment.

## Browser class: this.server

| member | |
|---|---|
| `send(type, data)` | to this vibe's server class; sent once it has met this player (`join(player)`: a send in `initialize()` waits for that); dropped while it is not running |
| `on(type, callback)` | messages from its `send` / `broadcast`; returns `off()` |
| `state` / `onState(callback)` | the shared state (`null` before the first) |
| `status` / `onStatus(callback)` | `{ running, mode, reason }` |
| `mode` | `"server"` while a server class can run in this Space, else `"none"` |
| `restart()` / `logs()` | editors only: `save()`, then `start(saved)` on a new instance / the Space's server log lines |

Clients older than API 1.49.0 have no `this.server` (`undefined`); `this.server?.status.running` is false there.

A server class is a plain class: in the Space's page, `await import(<the vibe entity's glbUrl>)` returns it with the
file's other exports, and `new` makes an instance without the platform. What the server puts on `this` (`players`,
`send`, `broadcast`, `setState`, `now`, timers) is then whatever the caller assigns, so clicks, time and a restart
can be played through in one call. Such an instance has no CPU, memory or browser-globals limits.

## Limits

| | |
|---|---|
| running Spaces per owner | 4 at once; a fifth is `busy` (`status.running` false, `reason` starts with `busy`) and starts when one of the owner's Spaces stops |
| stop after the last player left | 60 s (saved first) |
| memory | 48 MB for all server classes of a Space |
| CPU per call | 20 ms (`start` 1 s); 3 cut-offs in 10 s stop that vibe |
| CPU per second | 200 ms for the Space; over it, ticks and messages are dropped for the rest of that second; 30 s in a row over it stops the vibe that used most |
| messages in | 30 a second per player, 4 KB each; more is dropped and counted in the server log |
| messages out | 32 KB each; 64 KB a second times the players in the Space, for all its server classes together; more is dropped |
| shared state | 16 KB JSON, sent at most 4 times a second |
| `save()` | 64 KB JSON |
| timers | 64 pending, ≥ 30 ms |
| file | 512 KB for the server to load it |
| after a stop | restarts after 5 s, 30 s, 2 min, then stays stopped until the file changes or an editor restarts it; a file that fails to load is not retried |

A stop ends only that vibe's server class; a full memory ends the Space's. The reason is in `status.reason`
and in the server log. `get_plugin_logs` returns the server log to editors while a server class runs.
