# Multiplayer API

Build real-time multiplayer experiences with synchronized state and messaging.

## Quick Start

```javascript
export class MultiplayerGame extends ArrivalScript {
    static scriptName = 'multiplayerGame';
    
    // Synced properties - automatically shared with all players
    score = attribute(0, { sync: true });
    isGameActive = attribute(false, { sync: true, authority: 'owner' });
    
    initialize() {
        // React to other players
        ArrivalSpace.net.onPlayerJoin((player) => {
            console.log(`${player.userName} joined!`);
        });
        
        // Listen for custom messages
        ArrivalSpace.net.on('Game:action', (data, sender) => {
            console.log(`${sender.userName} performed action:`, data);
        });
    }
    
    doAction() {
        // Send event to other players
        ArrivalSpace.net.send('Game:action', { type: 'jump' });
    }
}
```

---

## Synced Properties with `attribute()`

The `attribute()` function lets you define properties that automatically synchronize across all players.

### Basic Synced Property

```javascript
// This value syncs to all players automatically
score = attribute(0, { sync: true });

// Change it anywhere - all players see the update
this.score = 100;
```

### With UI Options

```javascript
speed = attribute(5, { 
    title: 'Movement Speed',
    min: 1, 
    max: 20,
    sync: true 
});
```

### Authority Control

Control who can modify a synced property:

```javascript
// Anyone can change (default) - last write wins
lightOn = attribute(false, { sync: true, authority: 'any' });

// Only room owner can change
gameSettings = attribute({ mode: 'casual' }, { 
    sync: true, 
    authority: 'owner' 
});

// Each player has their own copy that syncs
isReady = attribute(false, { 
    sync: true, 
    authority: 'self' 
});
```

| Authority | Who Can Modify | Use Case |
|-----------|---------------|----------|
| `'any'` | Any player (last write wins) | Toggles, casual interactions |
| `'owner'` | Room owner only | Game settings, admin controls |
| `'self'` | Each player owns their copy | Ready status, player-specific state |

### Change Callbacks

React to value changes (local or remote):

```javascript
health = attribute(100, {
    sync: true,
    onChange: 'onHealthChanged'
});

onHealthChanged(newValue, oldValue, isRemote) {
    console.log(`Health: ${oldValue} → ${newValue}`);
    if (isRemote) {
        console.log('Changed by another player');
    }
    
    if (newValue <= 0) {
        this.onDeath();
    }
}
```

### Hidden Synced State

Use underscore prefix for synced state hidden from the editor UI:

```javascript
// Synced but not shown in editor
_gamePhase = attribute('lobby', { sync: true });
```

---

## Messaging with `ArrivalSpace.net`

For events, chat, and custom data that doesn't fit the property sync model.

### Sending Messages

```javascript
// Send to all other players (you won't receive your own message)
ArrivalSpace.net.send('Chat:message', { 
    text: 'Hello everyone!' 
});

// Direct message to one player (every connection of that user in this space: two tabs, app and browser)
ArrivalSpace.net.sendTo(targetUserId, 'Chat:whisper', {
    text: 'psst'
});

// Game events
ArrivalSpace.net.send('Game:playerHit', { 
    targetId: 'player123',
    damage: 10 
});
```

### Receiving Messages

```javascript
initialize() {
    // Subscribe to messages
    this._unsub = ArrivalSpace.net.on('Chat:message', (data, sender) => {
        console.log(`${sender.userName}: ${data.text}`);
    });
}

destroy() {
    // Clean up subscription
    if (this._unsub) {
        this._unsub();
    }
}
```

### One-Time Messages

```javascript
// Listen for one message then auto-unsubscribe
ArrivalSpace.net.once('Game:start', (data, sender) => {
    console.log('Game started!');
});
```

### Sender Information

Every message callback receives sender info:

```javascript
ArrivalSpace.net.on('MyEvent', (data, sender) => {
    sender.userID;    // User's ID
    sender.userName;  // Display name
    sender.avatar;    // Avatar URL
    sender.isOwner;   // Is room owner?
    sender.entity;    // Their avatar entity (if visible)
    sender.socketId;  // The sending connection (a user can be here more than once)
    sender.fromSpaceId; // Sending space, on messages sent with sendToSpace
});
```

`sender.verified` (API 1.45.0) is `true` when the realtime server names the sender: it stamps every room
and direct message with the sending connection, and with its user once that user's login vouched for the
connection (every client does this on joining). Then `sender.userID` and `sender.isOwner` come from that stamp and
can't be forged. Otherwise `sender` is looked up from ids the sending client writes into the message, which a
visitor with the browser's devtools can change. Messages from `sendToSpace` carry no stamp.

### Message Retention

The multiplayer server relays a message to the connections in the room at that moment and keeps
nothing: no history, no replay to a player who joins later, and message contents are not written to
its logs (`send`, `sendTo` and `sendToSpace` alike).

### Messages to Other Spaces

`ArrivalSpace.net.sendToSpace(spaceId, type, data)` reaches the players of another space — a button in one space that opens a door in another, a countdown shown in all of a creator's spaces. `spaceId` is the id in the space's URL (`arrival.space/<spaceId>`), or `'*'` for every space it may reach. Requires `ArrivalSpace.VERSION` ≥ `1.28.0`.

```javascript
// Space A
const { spaces, error } = await ArrivalSpace.net.sendToSpace('42485456_1371', 'Door:open', { by: 'lever' });

// Space B (same creator)
ArrivalSpace.net.on('Door:open', (data, sender) => {
    console.log(`opened from space ${sender.fromSpaceId}`);
});
```

- It reaches spaces of the same creator as the space the vibe runs in. When the visitor running it is an arrival.space admin, it reaches any space.
- Only players in the target space at that moment get it; nothing is stored. The sender doesn't get it back; other players in the sender's own space do when it is the target or `'*'` is.
- The target space needs a vibe listening with `ArrivalSpace.net.on(type, ...)`. `sender.fromSpaceId` is the space the sender's client is in, set by the multiplayer server; `send()` messages don't have it. Anyone can open a space and send from it (from the browser console too), so like every multiplayer message it says where a message came from, not that the creator's vibe sent it.
- At most 20 messages per 10 s leave a visitor's space (shared with `sendTo`).
- Resolves `{ spaces }` — how many spaces with players got it, 0 when nobody is there — or `{ error }`, e.g. for a space of another creator (whether or not anyone is in it).

### Muting and Removing Players

Someone who can edit the space (`ArrivalSpace.canEditSpace()`) can switch a visitor's microphone off or remove them from the space — a host's controls in a presentation or event. Requires `ArrivalSpace.VERSION` ≥ `1.36.0`.

```javascript
const { ok, players, error } = await ArrivalSpace.net.mutePlayer(player.userID);
await ArrivalSpace.net.mutePlayer('*');          // everyone here who can't edit the space
await ArrivalSpace.net.kickPlayer(player.userID);

for (const p of ArrivalSpace.net.getPlayers()) console.log(p.userName, p.micOn);
```

- The multiplayer server checks with the API that the caller can edit the space: it doesn't trust the client, so a visitor calling it from the browser console gets `{ error }`.
- Mute switches their mic off and tells them "The host muted your microphone"; they may switch it on again.
- Kick tells them "The host removed you from this space" and sends them to their own space; nothing is stored, they may come back by link. A visitor watching through Explore keeps the space without multiplayer.
- Players who can edit the space are never a target; `'*'` (mute only) skips them. Every tab of a player is affected.
- Resolves `{ ok, players }` (how many connections it reached) or `{ error }`. At most 20 per 10 s.
- `getPlayers()` entries carry `micOn`: the player announced a switched-on mic.

### Who Hears Whom

Each client decides who receives its own microphone, and how the voices it receives sound to it. Together they make private channels, one-way audio and announcements — a werewolf night, spectators the players can't hear, a host speaking to everyone. Requires `ArrivalSpace.VERSION` ≥ `1.48.0`.

```javascript
// night: the werewolves hear each other, everybody else is heard by nobody
ArrivalSpace.net.setVoiceListeners(isWerewolf ? werewolfIds : []);
// day: players are heard by players and spectators; a spectator only by spectators
ArrivalSpace.net.setVoiceListeners(isPlayer ? [...playerIds, ...spectatorIds] : spectatorIds);
ArrivalSpace.net.setVoiceListeners('all');                                     // the default

// on a spectator's client: the players' voices come from the screen showing them, the host's like a call
for (const id of playerIds) ArrivalSpace.net.setPlayerVoice(id, { position: screen.getPosition() });
ArrivalSpace.net.setPlayerVoice(hostId, { spatial: false });
ArrivalSpace.net.setPlayerVoice(id, { volume: 0 });                           // not received at all
ArrivalSpace.net.setPlayerVoice(id, null);                                    // the usual voice again
```

- `setVoiceListeners(userIds)` is enforced by the voice server: a player left out is not sent the audio, whatever their client runs. Players who join later are left out unless listed; every tab of a listed user is in.
- `setPlayerVoice(userId, { volume, position, spatial })` is this visitor's alone. `volume` multiplies the usual level (0: the voice is not downloaded); `position` is a world point the voice comes from instead of the avatar; `spatial: false` plays it at full volume wherever the visitor is. Each call replaces the player's earlier settings.
- Both last until called again or the visitor leaves the Space. Every client applies its own: a vibe running on every client sets them from the shared game state.
- Whether a visitor's mic is on stays theirs (the mic button, `toggleMic`); these only route what it sends.

---

## Player Awareness

Track who's in the room:

### Get Current Players

```javascript
const players = ArrivalSpace.net.getPlayers();
console.log(`${players.length} other players in room`);

for (const player of players) {
    console.log(`- ${player.userName}`);
}
```

### Player Join/Leave Events

```javascript
initialize() {
    ArrivalSpace.net.onPlayerJoin((player) => {
        console.log(`${player.userName} joined`);
        this.showWelcomeMessage(player.userName);
    });
    
    ArrivalSpace.net.onPlayerLeave((player) => {
        console.log(`${player.userName} left`);
    });
}
```

### Connection Status

```javascript
// Check if connected
if (ArrivalSpace.net.isConnected) {
    // Safe to send messages
}

// React to connection changes
ArrivalSpace.net.onConnect(() => {
    console.log('Connected to multiplayer');
});

ArrivalSpace.net.onDisconnect(() => {
    console.log('Disconnected');
});
```

---

## Complete Examples

### Chat Plugin

```javascript
export class ChatPlugin extends ArrivalScript {
    static scriptName = 'chatPlugin';
    
    _messages = [];
    _unsubscribe = null;
    
    initialize() {
        // Subscribe to chat messages
        this._unsubscribe = ArrivalSpace.net.on('Chat:msg', (data, sender) => {
            this._addMessage(data.text, sender.userName, false);
        });
    }
    
    destroy() {
        if (this._unsubscribe) this._unsubscribe();
    }
    
    sendMessage(text) {
        const user = ArrivalSpace.getUser();
        
        // Show locally (send doesn't echo back)
        this._addMessage(text, user.userName, true);
        
        // Send to others
        ArrivalSpace.net.send('Chat:msg', { text });
    }
    
    _addMessage(text, sender, isOwn) {
        this._messages.push({ text, sender, isOwn });
        // Update UI...
    }
}
```

### Synchronized Game State

```javascript
export class TicTacToe extends ArrivalScript {
    static scriptName = 'ticTacToe';
    
    // Game state - only owner can modify
    board = attribute(['','','','','','','','',''], { 
        sync: true, 
        authority: 'owner' 
    });
    
    currentPlayer = attribute('X', { 
        sync: true, 
        authority: 'owner' 
    });
    
    winner = attribute(null, { 
        sync: true, 
        authority: 'owner',
        onChange: 'onWinnerChanged'
    });
    
    initialize() {
        // Listen for move attempts from any player
        ArrivalSpace.net.on('TicTacToe:move', (data, sender) => {
            if (this._isOwner()) {
                this._handleMove(data.index, sender);
            }
        });
    }
    
    // Called by UI when local player clicks a cell
    makeMove(index) {
        // Send move request to owner
        ArrivalSpace.net.send('TicTacToe:move', { index });
        
        // If we're the owner, also handle locally
        if (this._isOwner()) {
            this._handleMove(index, { userName: ArrivalSpace.getUser().userName });
        }
    }
    
    _handleMove(index, player) {
        if (this.board[index] !== '' || this.winner) return;
        
        const newBoard = [...this.board];
        newBoard[index] = this.currentPlayer;
        this.board = newBoard;
        
        // Check for winner...
        this.currentPlayer = this.currentPlayer === 'X' ? 'O' : 'X';
    }
    
    onWinnerChanged(winner) {
        if (winner) {
            console.log(`${winner} wins!`);
        }
    }
    
    _isOwner() {
        const user = ArrivalSpace.getUser();
        const room = ArrivalSpace.getRoom();
        return user.userID === room.owner;
    }
}
```

### Player Presence Indicators

```javascript
export class PresencePlugin extends ArrivalScript {
    static scriptName = 'presencePlugin';
    
    // Each player's ready status (authority: self)
    isReady = attribute(false, { 
        title: 'Ready',
        sync: true, 
        authority: 'self' 
    });
    
    _playerMarkers = new Map();
    
    initialize() {
        // Create markers for existing players
        for (const player of ArrivalSpace.net.getPlayers()) {
            this._createMarker(player);
        }
        
        // Handle new players
        ArrivalSpace.net.onPlayerJoin((player) => {
            this._createMarker(player);
        });
        
        // Clean up when players leave
        ArrivalSpace.net.onPlayerLeave((player) => {
            const marker = this._playerMarkers.get(player.userID);
            if (marker) {
                marker.destroy();
                this._playerMarkers.delete(player.userID);
            }
        });
    }
    
    _createMarker(player) {
        // Create a 3D indicator above the player
        const panel = ArrivalSpace.createHTMLPanel({
            position: { x: 0, y: 2.5, z: 0 },
            html: `<div style="color: white;">${player.userName}</div>`,
            billboard: true
        });
        
        // Attach to player entity
        if (player.entity) {
            player.entity.addChild(panel);
        }
        
        this._playerMarkers.set(player.userID, panel);
    }
}
```

---

## Best Practices

### 1. Use Properties for State, Messages for Events

```javascript
// ✅ Good: Persistent state as synced property
score = attribute(0, { sync: true });

// ✅ Good: One-time events as messages
ArrivalSpace.net.send('Game:explosion', { x: 10, y: 5 });
```

### 2. Clean Up Subscriptions

```javascript
initialize() {
    this._unsub = ArrivalSpace.net.on('MyEvent', handler);
}

destroy() {
    this._unsub?.();
}
```

### 3. Use Authority Appropriately

```javascript
// Room settings → owner authority
roomTheme = attribute('default', { sync: true, authority: 'owner' });

// Casual toggles → any authority
lightsOn = attribute(true, { sync: true, authority: 'any' });

// Per-player state → self authority
myColor = attribute('#ff0000', { sync: true, authority: 'self' });
```

### 4. Handle Offline Gracefully

```javascript
doNetworkAction() {
    if (!ArrivalSpace.net.isConnected) {
        console.log('Not connected to multiplayer');
        return;
    }
    ArrivalSpace.net.send('MyAction', data);
}
```

---

## API Reference

### `attribute(defaultValue, options)`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `title` | `string` | Property name | UI display name |
| `min` | `number` | - | Minimum value |
| `max` | `number` | - | Maximum value |
| `step` | `number` | - | Value increment |
| `ui` | `boolean` | `true` | Show in editor |
| `group` | `string` | - | Editor section/group label |
| `editor` | `string` | - | UI editor hint, e.g. `'asset'` for upload-backed string params |
| `options` | `array` | - | Dropdown options (`enum`, `choices`, and `values` aliases supported) |
| `sync` | `boolean` | `false` | Enable network sync |
| `authority` | `string` | `'any'` | `'any'`, `'owner'`, or `'self'` |
| `throttle` | `number` | `100` | Min ms between updates |
| `onChange` | `string` | - | Callback method name |

Example for an upload-backed string field:

```js
textureUrl = attribute('', {
    title: 'Texture',
    editor: 'asset'
});
```

### `ArrivalSpace.net`

| Method | Description |
|--------|-------------|
| `send(type, data)` | Send message to other players |
| `sendTo(targetUserId, type, data)` | Send message to one specific player |
| `micOn` | The visitor's own microphone is on (1.45.0) |
| `toggleMic()` | The mic button's press; switches on only from the visitor's own click or key press. `false` when the Space has no voice chat for the visitor, or switching on without one (1.45.0) |
| `onMicChanged(cb)` | `cb(on)` whenever the visitor's microphone goes on or off; returns the unsubscribe (1.45.0) |
| `setVoiceListeners(userIds)` | Who receives the visitor's microphone: these user ids, or `'all'` (default); enforced by the voice server (1.48.0) |
| `setPlayerVoice(userId, voice)` | How a player's voice sounds to this visitor: `{ volume, position, spatial }`, `null` resets (1.48.0) |
| `sendToSpace(spaceId, type, data)` | Send message to the players of another space of the same creator (`'*'`: all of them) |
| `mutePlayer(userId)` | Switch a player's mic off (`'*'`: everyone who can't edit); only for editors of the space |
| `kickPlayer(userId)` | Remove a player from the space; only for editors of the space |
| `on(type, callback)` | Subscribe to messages (returns unsub fn) |
| `once(type, callback)` | One-time subscription |
| `off(type, callback?)` | Unsubscribe |
| `getPlayers()` | Get all players in room |
| `onPlayerJoin(callback)` | Subscribe to joins |
| `onPlayerLeave(callback)` | Subscribe to leaves |
| `onConnect(callback)` | Subscribe to connection |
| `onDisconnect(callback)` | Subscribe to disconnection |
| `isConnected` | Connection status (boolean) |
