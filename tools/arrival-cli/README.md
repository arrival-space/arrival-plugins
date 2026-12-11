# Arrival.Space CLI (`arrival`)

Manage your Arrival.Space spaces as **local files** — pull a space into a git-friendly
workspace, edit it with your own tools, and push it back. It talks to the same
materialize / validate / sync-back pipeline the in-app space agent uses, minus the AI.

## Install

```bash
npm install -g @arrival-space/cli # puts `arrival` on your PATH (Node 18+)
```

Or without installing: `npx @arrival-space/cli <command>`.

## Usage

```bash
arrival guide                    # the guide for coding agents (no login needed; --save writes AGENTS.md)
arrival login                    # sign in with your browser (OAuth); token saved to ~/.arrival/config.json
arrival spaces                   # list your spaces
arrival create "Photo wall"      # create a new space; prints its id
arrival pull 45637586_1234       # download into ./45637586_1234/
cd 45637586_1234
#   edit files under space/ (room.json, entities/*.json, plugins/*.mjs, assets/*) with any editor + git
arrival validate                 # server-side dry-run — catch problems before applying
arrival push                     # apply to the live space
arrival render [-o shot.jpg]     # load it in the server's headless browser: picture, load time, console
```

The editor's processing jobs (inside a workspace they take its space; elsewhere pass `--space <id>`). They and
`arrival render` come with a paid plan (Creator and up):

```bash
arrival optimize <entityId> [--levels 4]     # Optimize for Streaming: a splat's LOD tree; glbUrl becomes lod-meta.json
arrival collision <entityId> [--detail 3]    # Generate Collision: walkable mesh for a splat, sets collisionUrl
arrival video-to-splat clip.mov [--preset high]   # train a splat from a video or photos (local files are uploaded)
arrival intro-video                          # the 20 s video the space's tile plays in explore
arrival job <jobId> [--wait]                 # a job's status and result; --wait follows the worker's progress
arrival render --set-screenshot --no-ui      # make a fresh picture the space's screenshot
```

Copy and share:

```bash
arrival duplicate [--title "Copy"] [--pull]  # a new Closed copy of the space
arrival editors                              # who may edit / view it
arrival editors --add anna --role viewer     # a user id or a name that finds one account
arrival editors --remove 12345678
```

Avatars:

```bash
arrival avatar list [--json]                 # your avatars: id, GLB url, thumbnail
arrival avatar create avatar.glb [--gender female] [--json]   # add a finished GLB as a new avatar
```

Chat (chat.arrival.space, sent as you; end-to-end-encrypted groups stay in the chat app):

```bash
arrival chat list [--json]                   # your DMs and groups: chat id, name, unread
arrival chat read <chatId> [--limit 50]      # latest messages, oldest first (doesn't mark them read)
arrival chat post <chatId|userId> "text"     # a user id opens the direct conversation; "-" reads stdin
```

### Starting from scratch

`arrival create` mints a space server-side (the id is `<userId>_<4 digits>`) and `--pull` checks it
out in the same step, so a new space is one command away from being editable files:

```bash
arrival create "Photo wall" --privacy Open --pull
cd 45637586_1234
```

Options: `--description <text>`, `--privacy Open|Closed` (default `Closed`), `--type infinite|hub`
(default `infinite`), `--pull` (+ `--dir <path>` to choose where). Without `--pull` it just prints
the id for a follow-up `arrival pull`.

## Workspace layout

```
<spaceId>/
  space/
    room.json              # the RoomInfo entity (space title / privacy / …)
    entities/*.json        # one file per entity
    plugins/<name>.mjs      # flat plugin, or plugins/<name>/ for a multi-file plugin
    assets/<name>          # images / models referenced as the token "assets/<name>"
    README.md              # a generated map of the space
  .arrival/manifest.json   # the pull baseline (do not edit) — how push knows what changed
```

`git init` inside the workspace and you get version control for free.

## Notes / current limits (phase 1)

- **Deletions are confirmed.** If a file is missing on push, `arrival` refuses to delete the
  matching entity unless you pass `--force` (so a half-written workspace can't wipe a space).
- **Last-writer-wins.** If the live space changed since you pulled, `push` currently overwrites
  those changes. Conflict detection (`status` / 3-way) is coming next.
- **Assets** ≤ 25 MB each; binary files inside a multi-file plugin directory don't round-trip yet.
- `arrival push` takes a server-side snapshot first, so a bad push is undoable in-app.

## Releasing

Published to npm as [`@arrival-space/cli`](https://www.npmjs.com/package/@arrival-space/cli) by
`.github/workflows/publish-cli.yml` (trusted publishing — no npm token anywhere):

```bash
cd tools/arrival-cli
npm version patch --no-git-tag-version     # or minor / major
git commit -am "arrival CLI <version>"
git tag cli-v<version> && git push && git push origin cli-v<version>
```

The workflow refuses a tag that doesn't match `package.json`'s version.
