#!/usr/bin/env node
// Arrival.Space CLI — manage your spaces as local files.
//
//   arrival guide                 print the guide for coding agents (no login needed)
//   arrival login                 sign in with your browser (OAuth)
//   arrival spaces                list your spaces
//   arrival create <title>        create a new space (--pull to check it out at once)
//   arrival pull <spaceId>        download a space into ./<spaceId>/
//   arrival validate              server-side dry-run of the current workspace
//   arrival push                  apply the current workspace to the live space
//   arrival render [spaceId]      a picture of the space as it is now + its console
//   arrival optimize|collision|video-to-splat|intro-video   the editor's processing jobs
//   arrival job <jobId> [--wait]  a job's status and result
//   arrival duplicate | editors   copy a space; who may edit or view it
//   arrival chat list|read|post   your chats on chat.arrival.space
//
// A pulled workspace is a git-friendly repo of files under space/. Edit them with your own
// editor, `arrival validate`, then `arrival push`. See ../arrival-cli phase notes / ARRIVAL_CLI_PLAN.

const fs = require("fs");
const path = require("path");
const { program } = require("commander");
const config = require("./lib/config");
const api = require("./lib/api");
const ws = require("./lib/workspace");
const oauth = require("./lib/oauth");
const pkg = require("./package.json");

// Set exitCode instead of process.exit(): calling process.exit() synchronously after a fetch can
// trip a libuv assertion (UV_HANDLE_CLOSING) on Windows while undici's keep-alive socket is still
// closing. Letting the event loop drain naturally exits cleanly (undici unrefs its idle sockets).
function fail(err) {
    console.error("✗ " + (err && err.message ? err.message : String(err)));
    process.exitCode = 1;
}

function summarizeManifest(m) {
    return `${(m.entities || []).length} entit${(m.entities || []).length === 1 ? "y" : "ies"}, ` +
        `${(m.plugins || []).length} plugin${(m.plugins || []).length === 1 ? "" : "s"}, ` +
        `${(m.assets || []).length} asset${(m.assets || []).length === 1 ? "" : "s"}`;
}

program
    .name("arrival")
    .description("Arrival.Space CLI — manage your spaces as local files")
    .version(pkg.version);

// The help text is the CLI's onboarding: `arrival --help` alone should be enough for a new user
// (or a coding agent pointed at https://codex.arrival.space/api/cli) to get from install to push.
program.addHelpText("after", `
Quick start:
  arrival guide                    the full guide for coding agents   (no login needed)
  arrival login                    sign in with your browser
  arrival create "My space" --pull create a space and check it out    (or: arrival pull <spaceId>)
  cd <spaceId>                     edit files under space/ with any editor + git
  arrival status | diff            what changed since the pull        (local, no network)
  arrival validate                 server-side dry-run                (run before pushing)
  arrival push                     apply to the live space            (--force to confirm deletions)

The workspace:
  AGENTS.md              start here — workflow + the rules plugins must follow
  space/README.md        the map of THIS space (entities, plugins, positions)
  space/room.json        the space itself (title, privacy)
  space/entities/*.json  one file per entity
  space/plugins/*.mjs    plugins (an ArrivalScript class); a folder for multi-file plugins
  space/assets/*         files referenced as the literal string "assets/<name>"
  reference/             bundled plugin docs, API reference, types, example plugins
  .arrival/              the pull baseline — don't edit

Good to know:
  No hot reload — reload the browser tab to see a push. Last-writer-wins: pull fresh before big
  edits (every push snapshots server-side first, so a bad push is undoable in-app). Assets <= 25 MB.
  Big splat/model/image: \`arrival upload <file>\` prints a CDN URL for an entity's glbUrl.
  See it: \`arrival render\` loads the space in a headless browser — picture, load time, console.
  The editor's jobs: \`arrival optimize <entityId>\` (streaming LOD), \`arrival collision <entityId>\`,
  \`arrival video-to-splat <video|photos…>\`, \`arrival intro-video\`, then \`arrival job <id> --wait\`. Copy and share: \`arrival duplicate\`,
  \`arrival editors --add <user> [--role viewer]\`. Inside a workspace these take its space by default.
  Chat as you: \`arrival chat list\`, \`arrival chat read <chatId>\`, \`arrival chat post <chatId|userId> "text"\`.

Docs: https://codex.arrival.space/api/cli
Token: ${config.CONFIG_FILE} (it is your API key; \`logout\` only forgets it locally)
`);

program.command("login")
    .description("Sign in with your browser and store the API token")
    .option("--server <url>", "backend server URL (default: api-live.arrival.space)")
    .action(async (opts) => {
        const cfg = config.load();
        if (opts.server) cfg.server = opts.server;
        const server = config.serverUrl(cfg);
        try {
            const { token, clientId } = await oauth.login(server, cfg.clientId);
            cfg.token = token;
            cfg.clientId = clientId;
            cfg.server = server;
            config.save(cfg);
            console.log(`\n✓ Logged in to ${server}\n  token saved to ${config.CONFIG_FILE}`);
        } catch (e) { fail(e); }
    });

program.command("logout")
    .description("Forget the stored token locally (does NOT revoke it server-side)")
    .action(() => {
        const cfg = config.load();
        delete cfg.token;
        config.save(cfg);
        console.log("✓ Logged out locally. (The API key still exists — manage keys in your account.)");
    });

program.command("guide")
    .description("Print the guide for coding agents: interfaces, setup, workflow, plugin rules (no login needed)")
    .option("--save [file]", "write it to a file instead (default: ./AGENTS.md)")
    .action(async (opts) => {
        try {
            const { text, url } = await api.fetchGuide(config.load());
            if (!opts.save) { process.stdout.write(text); return; }
            const file = typeof opts.save === "string" ? opts.save : "AGENTS.md";
            fs.writeFileSync(file, text);
            console.log(`✓ Wrote ${file} (from ${url})`);
        } catch (e) { fail(e); }
    });

program.command("spaces")
    .description("List your spaces")
    .option("--search <text>", "filter by title/description")
    .option("--json", "print the list as JSON (for tools)")
    .action(async (opts) => {
        const cfg = config.load();
        try {
            const spaces = await api.listSpaces(cfg, { search: opts.search });
            if (opts.json) { console.log(JSON.stringify(spaces)); return; }
            if (!spaces.length) { console.log("(no spaces)"); return; }
            const w = Math.max(...spaces.map((s) => (s.id || "").length), 8);
            for (const s of spaces) {
                console.log(`${(s.id || "").padEnd(w)}  ${s.privacy ? `[${s.privacy}] ` : ""}${s.title || "Untitled"}`);
            }
        } catch (e) { fail(e); }
    });

// Download <spaceId> into dir and report. Shared by `pull` and `create --pull`.
async function pullInto(cfg, spaceId, dir, force) {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length && !force) {
        throw new Error(`${dir} exists and is not empty — pass --force to overwrite`);
    }
    const buf = await api.pull(cfg, spaceId);
    const manifest = ws.extractPull(buf, dir);
    console.log(`✓ Pulled ${spaceId} → ${dir}`);
    if (manifest) console.log(`  ${summarizeManifest(manifest)}`);
    console.log(`  start here (workflow + plugin docs): ${path.join(dir, "AGENTS.md")}`);
    console.log(`  edit files under space/, then \`arrival validate\` / \`arrival push\``);
}

program.command("create")
    .description("Create a new space")
    .argument("<title>", "space title")
    .option("--description <text>", "space description")
    .option("--privacy <mode>", "Open | Closed (default: Closed)")
    .option("--type <kind>", "infinite | hub (default: infinite)")
    .option("--pull", "check the new space out into a local workspace right away")
    .option("--dir <path>", "target directory for --pull (default: ./<spaceId>)")
    .action(async (title, opts) => {
        const cfg = config.load();
        try {
            // Checked client-side too: a typo should cost a message, not a wrongly-created space.
            if (opts.privacy && !["Open", "Closed"].includes(opts.privacy)) {
                throw new Error(`--privacy must be Open or Closed (got "${opts.privacy}")`);
            }
            if (opts.type && !["infinite", "hub"].includes(opts.type)) {
                throw new Error(`--type must be infinite or hub (got "${opts.type}")`);
            }
            const { spaceId } = await api.createSpace(cfg, {
                title,
                description: opts.description,
                privacy: opts.privacy,
                spaceType: opts.type,
            });
            console.log(`✓ Created ${spaceId}${opts.privacy ? ` [${opts.privacy}]` : ""}  ${title}`);
            if (!opts.pull) {
                console.log(`  \`arrival pull ${spaceId}\` to check it out into a workspace`);
                return;
            }
            // The space is brand new, so a non-empty target dir is the user's own doing: honour --force
            // semantics rather than silently writing into it.
            await pullInto(cfg, spaceId, path.resolve(opts.dir || spaceId), false);
        } catch (e) { fail(e); }
    });

program.command("pull")
    .description("Download a space into a local workspace")
    .argument("<spaceId>", "space id, e.g. 45637586_1234")
    .option("--dir <path>", "target directory (default: ./<spaceId>)")
    .option("--force", "overwrite a non-empty target directory")
    .action(async (spaceId, opts) => {
        const cfg = config.load();
        const dir = path.resolve(opts.dir || spaceId);
        try {
            await pullInto(cfg, spaceId, dir, opts.force);
        } catch (e) {
            fail(e);
            if (/\b404\b|not found/i.test(e.message || "")) {
                console.error(`  (targeting ${config.serverUrl(cfg)} — check the space id looks like "userId_1234", and that you're logged in as a user who can edit it)`);
            }
        }
    });

program.command("upload")
    .description("Upload a file (splat / model / image) straight to the CDN; prints a URL for an entity's glbUrl")
    .argument("<file>", "path to the file to upload")
    .option("--json", "print { url, resource_key } as JSON (for tools)")
    .action(async (file, opts) => {
        const cfg = config.load();
        try {
            if (!fs.existsSync(file)) throw new Error(`file not found: ${file}`);
            const mb = (fs.statSync(file).size / 1048576).toFixed(1);
            if (!opts.json) console.log(`Uploading ${path.basename(file)} (${mb} MB) directly to S3…`);
            const { url, resource_key } = await api.uploadFile(cfg, file);
            if (opts.json) { console.log(JSON.stringify({ url, resource_key })); return; }
            if (url) {
                console.log(`✓ ${url}`);
                console.log(`  set an entity's "glbUrl" to this URL, then \`arrival push\``);
            } else {
                console.log(`✓ Uploaded (resource_key: ${resource_key})`);
            }
        } catch (e) { fail(e); }
    });

program.command("status")
    .description("Show what `push` would change since your last pull (added / modified / deleted) — local, no network")
    .option("--dir <path>", "workspace directory (default: current)")
    .action((opts) => {
        const dir = path.resolve(opts.dir || ".");
        try {
            const st = ws.computeStatus(dir);
            const total = st.modified.length + st.added.length + st.deleted.length;
            if (!total) {
                console.log("✓ Clean — nothing to push.");
            } else {
                for (const p of st.modified) console.log(`  ~ ${p}`);
                for (const p of st.added) console.log(`  + ${p}`);
                for (const p of st.deleted) console.log(`  - ${p}`);
                console.log(`\n${total} change${total === 1 ? "" : "s"} — \`arrival validate\` to dry-run, \`arrival push\` to apply.`);
            }
            if (st.dirPlugins.length) {
                console.log(`  note: ${st.dirPlugins.length} multi-file plugin${st.dirPlugins.length === 1 ? "" : "s"} present but not line-diffed here — use git for those.`);
            }
        } catch (e) { fail(e); }
    });

program.command("diff")
    .description("Show line-level changes since your last pull — local, no network")
    .option("--dir <path>", "workspace directory (default: current)")
    .action((opts) => {
        const dir = path.resolve(opts.dir || ".");
        try {
            const st = ws.computeStatus(dir);
            if (!(st.modified.length + st.added.length + st.deleted.length)) { console.log("✓ Clean — nothing to push."); return; }
            let diffLines = null;
            try { ({ diffLines } = require("diff")); } catch { /* dep missing — fall back to headers only */ }
            const c = { red: "\x1b[31m", green: "\x1b[32m", cyan: "\x1b[36m", dim: "\x1b[2m", reset: "\x1b[0m" };
            const show = (rel, mark) => {
                console.log(`${c.cyan}${mark} ${rel}${c.reset}`);
                const { base, work, binary } = ws.readForDiff(dir, rel);
                if (binary) { console.log(`  ${c.dim}(binary file)${c.reset}`); return; }
                if (!diffLines) { console.log(`  ${c.dim}(run \`npm install\` for line diffs, or use \`git diff\`)${c.reset}`); return; }
                for (const part of diffLines(base || "", work || "")) {
                    if (!part.added && !part.removed) continue; // skip unchanged context for compactness
                    const col = part.added ? c.green : c.red, sign = part.added ? "+" : "-";
                    for (const line of part.value.replace(/\n$/, "").split("\n")) console.log(`  ${col}${sign} ${line}${c.reset}`);
                }
            };
            for (const rel of st.modified) show(rel, "~");
            for (const rel of st.added) show(rel, "+");
            for (const rel of st.deleted) show(rel, "-");
        } catch (e) { fail(e); }
    });

program.command("validate")
    .description("Server-side dry-run: validate the pending changes without applying")
    .option("--dir <path>", "workspace directory (default: current)")
    .action(async (opts) => {
        const cfg = config.load();
        const dir = path.resolve(opts.dir || ".");
        try {
            const spaceId = ws.readManifest(dir).spaceId;
            const cs = ws.buildChangeset(dir);
            const { status, json } = await api.applyChangeset(cfg, spaceId, { puts: cs.puts, deletes: cs.deletes }, { dryRun: true });
            if (status === 200) { console.log(json.noChanges ? "✓ Valid — no changes to apply." : "✓ Valid."); return; }
            if (status === 422) { printValidationErrors(json); process.exitCode = 1; return; }
            fail(new Error(json.message || `Validate failed (${status})`));
        } catch (e) { fail(e); }
    });

program.command("push")
    .description("Push your changes to the live space — only changed files are sent")
    .option("--dir <path>", "workspace directory (default: current)")
    .option("--force", "confirm deletions")
    .option("--dry-run", "validate only, don't apply")
    .action(async (opts) => {
        const cfg = config.load();
        const dir = path.resolve(opts.dir || ".");
        try {
            const spaceId = ws.readManifest(dir).spaceId;
            const cs = ws.buildChangeset(dir);
            const st = cs.status;
            const total = st.modified.length + st.added.length + st.deleted.length;
            if (!total) { console.log("✓ Nothing to push — workspace matches your last pull."); return; }

            // Deletions are confirmed on the client before they're sent.
            if (cs.deleted.length && !opts.force && !opts.dryRun) {
                console.error(`✗ This push would DELETE ${cs.deleted.length} file${cs.deleted.length === 1 ? "" : "s"}:`);
                for (const p of cs.deleted) console.error(`    - ${p}`);
                console.error("  If that's intended, re-run with --force.");
                process.exitCode = 1;
                return;
            }

            const { status, json } = await api.applyChangeset(cfg, spaceId, { puts: cs.puts, deletes: cs.deletes }, { dryRun: opts.dryRun });
            if (status === 200) {
                if (json.dryRun) { console.log("✓ Valid (dry run) — not applied."); return; }
                if (json.noChanges) { console.log("✓ Nothing to push."); return; }
                const applied = json.applied || [];
                console.log(`✓ Pushed ${total} local change${total === 1 ? "" : "s"} → ${applied.length} server op${applied.length === 1 ? "" : "s"}${json.status === "partial" ? " (some writes failed)" : ""}`);
                for (const a of applied) console.log(`  ${String(a.op).replace(/_/g, " ")} ${a.target}`);
                for (const f of (json.failed || [])) console.log(`  ! ${String(f.op).replace(/_/g, " ")} ${f.target}: ${f.error}`);
                ws.commitBase(dir); // the pushed state is the new baseline (status/diff read clean)
                if (json.status === "partial") process.exitCode = 1;
                return;
            }
            if (status === 422) { printValidationErrors(json); process.exitCode = 1; return; }
            if (status === 423) { fail(new Error(json.message || "Space is locked by another session — try again shortly.")); return; }
            fail(new Error(json.message || `Push failed (${status})`));
        } catch (e) { fail(e); }
    });

function printValidationErrors(json) {
    console.error("✗ Validation failed:");
    for (const e of (json.validationErrors || [])) console.error(`  ${e.file}: ${e.message}`);
}

// The space a command works on: the one named, else the workspace in the current directory.
function spaceOf(spaceId) {
    if (spaceId) return spaceId;
    try {
        return ws.readManifest(path.resolve(".")).spaceId;
    } catch {
        throw new Error("name a space (--space <spaceId>), or run this inside a pulled workspace");
    }
}

const num = (v) => Number(v);

program.command("render")
    .description("Load the space in the server's headless browser (as you, offline) and save a picture of it as it is now; prints the load time, renderer and console")
    .argument("[spaceId]", "space id (default: the workspace's)")
    .option("-o, --out <file>", "where to save the picture (default: render-<spaceId>.jpg)")
    .option("--screen <preset>", "desktop | tablet | mobile | mobile-landscape (default desktop)")
    .option("--renderer <api>", "webgpu | webgl2 (default: the space's own setting)")
    .option("--no-ui", "the 3D scene and plugin UI only, without the app's menus")
    .option("--set-screenshot", "also make it the space's screenshot (tiles, loading screen, shared links)")
    .option("--json", "print the result as JSON (for tools)")
    .action(async (spaceId, opts) => {
        const cfg = config.load();
        try {
            const id = spaceOf(spaceId);
            const body = { screen: opts.screen, renderer: opts.renderer, set_as_screenshot: !!opts.setScreenshot };
            if (opts.ui === false) body.ui = false;
            if (!opts.json) console.log(`Rendering ${id} (15-90 s)…`);
            const r = await api.renderSpace(cfg, id, body);
            const file = path.resolve(opts.out || `render-${id}.jpg`);
            const img = await fetch(r.image_url);
            if (!img.ok) throw new Error(`the picture could not be downloaded (${img.status}): ${r.image_url}`);
            fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
            if (opts.json) { console.log(JSON.stringify({ ...r, file })); return; }
            console.log(`✓ ${file}${r.screenshot_set ? "  (now the space's screenshot)" : ""}`);
            if (r.load) console.log(r.load.replace(/^/gm, "  "));
            console.log(r.console ? `\nConsole:\n${r.console}` : "\nConsole: (empty)");
        } catch (e) { fail(e); }
    });

program.command("optimize")
    .description("Optimize for Streaming: queue a level-of-detail tree for a splat entity; its glbUrl switches to lod-meta.json when the workers are done")
    .argument("<entityId>", "the splat model entity")
    .option("--space <spaceId>", "space id (default: the workspace's)")
    .option("--levels <n>", "1-6 (4)", num)
    .option("--chunk-count <n>", "128-1024 (512)", num)
    .option("--chunk-extent <n>", "2-16 (8)", num)
    .option("--engine <name>", "splat-transform (Adaptive, default) | splat-lod (Uniform)")
    .action(async (entityId, opts) => {
        const cfg = config.load();
        try {
            const id = spaceOf(opts.space);
            const d = await api.optimizeSplat(cfg, id, entityId, { levels: opts.levels, chunkCount: opts.chunkCount, chunkExtent: opts.chunkExtent, engine: opts.engine });
            console.log(`✓ Optimize for Streaming queued for ${entityId} (job ${d.job_id})`);
            console.log(`  when it is done the entity's glbUrl is the tree's lod-meta.json; \`arrival job ${d.job_id} --wait\` follows it`);
        } catch (e) { fail(e); }
    });

program.command("collision")
    .description("Generate Collision: build a walkable mesh for a splat entity on the CPU worker and set its collisionUrl")
    .argument("<entityId>", "the splat entity")
    .option("--space <spaceId>", "space id (default: the workspace's)")
    .option("--detail <n>", "1-10 (1); higher = finer mesh", num)
    .option("--radius <m>", "drop points beyond this distance from the centre (200)", num)
    .option("--min-opacity <n>", "0-1 (0.1); drops faint floaters", num)
    .option("--max-scale <n>", "drop splats larger than this (1.0); 0 = off", num)
    .option("--triangles <n>", "triangle cap (350000)", num)
    .option("--no-wait", "start it and print the job id instead of waiting")
    .action(async (entityId, opts) => {
        const cfg = config.load();
        try {
            const id = spaceOf(opts.space);
            const { job_id } = await api.generateCollision(cfg, id, entityId, {
                detail: opts.detail, radius: opts.radius, minOpacity: opts.minOpacity, maxScale: opts.maxScale, triangles: opts.triangles,
            });
            if (!opts.wait) { console.log(`✓ Generate Collision started (job ${job_id}); the entity's collisionUrl is set when it is done`); return; }
            console.log("Building the collision mesh on the CPU worker (usually a few minutes)…");
            const r = await api.waitForJob(cfg, job_id, { pollMs: 3000, timeoutMs: 25 * 60 * 1000 });
            console.log(`✓ ${entityId}: collisionUrl = ${r.collision_url} (${r.seconds}s)`);
            if (r.no_collision) console.log("  note: the entity has data.noCollision set, so its collision stays off until that is cleared");
            console.log("  `arrival pull` brings the change into a workspace");
        } catch (e) { fail(e); }
    });

program.command("video-to-splat")
    .description("Video to Splat: train a Gaussian splat from a video or photos on the GPU workers; a new entity holds it once done")
    .argument("<sources...>", "local files or https links: videos (.mp4 .mov …) or photos (.jpg .png .webp), not a mix")
    .option("--space <spaceId>", "space id (default: the workspace's)")
    .option("--preset <name>", "draft | normal | high (default normal; high needs a Creator plan)")
    .option("--name <text>", "the entity's name")
    .action(async (sources, opts) => {
        const cfg = config.load();
        try {
            const id = spaceOf(opts.space);
            const urls = [];
            for (const s of sources) {
                if (/^https:\/\//i.test(s)) { urls.push(s); continue; }
                if (!fs.existsSync(s)) throw new Error(`file not found: ${s}`);
                process.stdout.write(`uploading ${path.basename(s)} … `);
                urls.push((await api.uploadFile(cfg, s)).url);
                console.log("ok");
            }
            const d = await api.videoToSplat(cfg, id, { urls, preset: opts.preset, name: opts.name });
            console.log(`✓ Video to Splat started (job ${d.job_id}) — entity ${d.entity_id}; its glbUrl is filled when the splat is trained (tens of minutes)`);
            console.log(`  \`arrival job ${d.job_id} --wait\` follows it`);
        } catch (e) { fail(e); }
    });

program.command("intro-video")
    .description("Render Intro Video: the 20 s video of the space's intro that its tile in explore plays (rendered from the saved space)")
    .argument("[spaceId]", "space id (default: the workspace's)")
    .action(async (spaceId) => {
        const cfg = config.load();
        try {
            const d = await api.renderIntroVideo(cfg, spaceOf(spaceId));
            console.log(`✓ Intro video queued (job ${d.job_id}); it replaces the space's previous one in a few minutes`);
            console.log(`  \`arrival job ${d.job_id} --wait\` follows it`);
        } catch (e) { fail(e); }
    });

program.command("job")
    .description("Status of a job that render, collision, optimize, video-to-splat or intro-video started")
    .argument("<jobId>", "the job id they printed")
    .option("--wait", "follow it until it is done, printing the worker's progress")
    .option("--json", "print the job as JSON")
    .action(async (jobId, opts) => {
        const cfg = config.load();
        try {
            let job = await api.getJob(cfg, jobId);
            let last = "";
            const done = () => job.job_status === "completed" || job.job_status === "failed";
            while (opts.wait && !done()) {
                const line = `${job.job_status}${job.progress != null ? ` ${job.progress}%` : ""} — ${job.message || ""}`;
                if (line !== last && !opts.json) console.log(line);
                last = line;
                await new Promise((r) => setTimeout(r, 5000));
                job = await api.getJob(cfg, jobId);
            }
            if (opts.json) console.log(JSON.stringify(job, null, 2));
            else {
                console.log(`${job.job_status === "completed" ? "✓" : job.job_status === "failed" ? "✗" : "…"} ${job.job_status}${job.progress != null ? ` ${job.progress}%` : ""} — ${job.message || ""}`);
                for (const [k, v] of Object.entries(job.result || {})) console.log(`  ${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`);
                if (job.error) console.log(`  error: ${job.error}`);
            }
            if (job.job_status === "failed") process.exitCode = 1;
        } catch (e) { fail(e); }
    });

program.command("duplicate")
    .description("Copy a space with all its entities into a new Closed space of yours")
    .argument("[spaceId]", "space id (default: the workspace's)")
    .option("--title <text>", "title of the copy (default: the original's + \" (Duplicate)\")")
    .option("--pull", "check the copy out into ./<newSpaceId> right away")
    .action(async (spaceId, opts) => {
        const cfg = config.load();
        try {
            const { spaceId: copy } = await api.duplicateSpace(cfg, spaceOf(spaceId), opts.title);
            console.log(`✓ Copied to ${copy}`);
            if (opts.pull) await pullInto(cfg, copy, path.resolve(copy), false);
        } catch (e) { fail(e); }
    });

// <who>: a user id, or a name / username that finds exactly one account.
async function resolveUser(cfg, who) {
    if (/^\d+$/.test(who)) return { userId: who, name: who };
    const users = await api.searchUsers(cfg, who);
    const exact = users.filter((u) => [u.name, u.uniqueName].some((n) => n && n.toLowerCase() === who.toLowerCase()));
    const pick = exact.length === 1 ? exact : users;
    if (pick.length === 1) return pick[0];
    const list = users.map((u) => `  ${u.userId}  ${u.name}${u.uniqueName ? ` (@${u.uniqueName})` : ""}`).join("\n");
    throw new Error(users.length ? `"${who}" matches ${users.length} accounts — pass the user id:\n${list}` : `no account matches "${who}"`);
}

program.command("editors")
    .description("Who may edit (editor) or open while Closed (viewer) a space besides its owner; --add / --remove change it (owner and team admins)")
    .argument("[spaceId]", "space id (default: the workspace's)")
    .option("--add <user>", "a user id or name to add, or whose role to change")
    .option("--role <role>", "editor | viewer", "editor")
    .option("--remove <user>", "a user id or name to take off the list")
    .option("--json", "print the list as JSON (for tools)")
    .action(async (spaceId, opts) => {
        const cfg = config.load();
        try {
            const id = spaceOf(spaceId);
            if (opts.add) {
                const u = await resolveUser(cfg, opts.add);
                await api.setEditor(cfg, id, u.userId, opts.role);
                console.log(`✓ ${u.name} is ${opts.role === "viewer" ? "a viewer" : "an editor"} of ${id}`);
            }
            if (opts.remove) {
                const u = await resolveUser(cfg, opts.remove);
                await api.removeEditor(cfg, id, u.userId);
                console.log(`✓ ${u.name} removed from ${id}`);
            }
            const editors = await api.listEditors(cfg, id);
            if (opts.json) { console.log(JSON.stringify(editors)); return; }
            if (!editors.length) { console.log("(only the owner)"); return; }
            for (const e of editors) console.log(`${String(e.userId).padEnd(10)} ${e.role.padEnd(7)} ${e.name}`);
        } catch (e) { fail(e); }
    });

// arrival avatar publish — a Gaussian-splat avatar onto the account from a Splat.js package
// (the files the avatar pipeline exports: splat, SBA1 binding, rig GLB snapshot, fit JSON,
// thumbnail). Uploads through the presigned flow, registers it, optionally assigns it.
const avatar = program.command("avatar").description("avatars on your account");

avatar
    .command("list")
    .description("your avatars: id, GLB url and thumbnail")
    .option("--json", "print them as JSON (for tools)")
    .action(async (opts) => {
        try {
            const avatars = await api.listAvatars(config.load());
            if (opts.json) { console.log(JSON.stringify(avatars)); return; }
            if (!avatars.length) { console.log("(no avatars)"); return; }
            for (const a of avatars) console.log(`${String(a.id).padEnd(8)} ${a.url}`);
        } catch (e) { fail(e); }
    });

avatar
    .command("create")
    .description("upload a finished avatar GLB and add it to your avatars as a new one")
    .argument("<file>", "the avatar .glb")
    .option("--gender <g>", "male | female (which animation set it uses)")
    .option("--json", "print the new avatar as JSON (for tools)")
    .action(async (file, opts) => {
        try {
            const cfg = config.load();
            if (!fs.existsSync(file)) throw new Error(`file not found: ${file}`);
            if (!opts.json) process.stdout.write(`uploading ${path.basename(file)} … `);
            const { url } = await api.uploadFile(cfg, file);
            if (!url) throw new Error("The upload returned no URL");
            if (!opts.json) console.log("ok\nwaiting for the avatar service …");
            const a = await api.createGlbAvatar(cfg, url, { gender: opts.gender });
            if (opts.json) { console.log(JSON.stringify(a)); return; }
            console.log(`✓ avatar ${a.id} — ${a.url}`);
        } catch (e) { fail(e); }
    });
avatar
    .command("publish")
    .description("upload a splat avatar package and register it (--assign makes it your active avatar)")
    .requiredOption("--splat <file>", "the splat (.ply, .sog or .spz)")
    .requiredOption("--binding <file>", "the SBA1 binding sidecar (.bin)")
    .requiredOption("--glb <file>", "the rig GLB snapshot the binding was authored against")
    .option("--fit <file>", "the fit JSON (re-editable in the rigger)")
    .option("--thumb <file>", "a PNG thumbnail")
    .option("--name <text>", "display name of the scan")
    .option("--assign", "set it as the active avatar", false)
    .option("--brightness <n>", "exposure correction applied to the splat", parseFloat)
    .action(async (opts) => {
        try {
            const cfg = config.load();
            config.requireToken(cfg);
            const up = async (label, file) => {
                if (!file) return null;
                process.stdout.write(`uploading ${label} (${path.basename(file)}) … `);
                const r = await api.uploadFile(cfg, file);
                console.log("ok");
                return r.resource_key;
            };
            const keys = {
                glb: await up("rig", opts.glb),
                splat: await up("splat", opts.splat),
                binding: await up("binding", opts.binding),
                fit: await up("fit", opts.fit),
                thumbnail: await up("thumbnail", opts.thumb),
            };
            const d = await api.createSplatAvatar(cfg, {
                ...keys, originalName: opts.name || path.basename(opts.splat).replace(/\.[^.]+$/, ""),
                assign: !!opts.assign, brightness: opts.brightness,
            });
            console.log(`✓ avatar ${d.id || d.avatarId || "?"}${opts.assign ? " is now your active avatar" : " registered"}${d.url ? ` — ${d.url}` : ""}`);
        } catch (e) { fail(e); }
    });

// arrival chat — your conversations on chat.arrival.space, as you (DMs and groups). End-to-end-
// encrypted groups stay in the chat app: the server never has their key.
const chat = program.command("chat").description("your chats on chat.arrival.space (DMs and groups)");

function chatName(c) {
    if (c.groupName) return c.groupName;
    if (c.isSelfDm) return "Notes to self";
    return (c.otherUser && c.otherUser.name) || "?";
}

chat
    .command("list")
    .description("your conversations: chat id, name, unread count")
    .option("--json", "print them as JSON (for tools)")
    .action(async (opts) => {
        try {
            const chats = await api.listChats(config.load());
            if (opts.json) { console.log(JSON.stringify(chats)); return; }
            if (!chats.length) { console.log("(no chats)"); return; }
            const w = Math.max(...chats.map((c) => c.spaceId.length));
            for (const c of chats) {
                const flags = [c.unread ? `${c.unread} unread` : "", c.enc ? "encrypted" : ""].filter(Boolean).join(", ");
                console.log(`${c.spaceId.padEnd(w)}  ${chatName(c)}${flags ? `  (${flags})` : ""}`);
            }
        } catch (e) { fail(e); }
    });

chat
    .command("read")
    .description("the latest messages of a conversation, oldest first (does not mark it read)")
    .argument("<chatId>", "a chat id from `arrival chat list`")
    .option("--limit <n>", "how many (default 25, max 100)", (v) => parseInt(v, 10))
    .option("--before <id>", "only messages older than this message id", (v) => parseInt(v, 10))
    .option("--json", "print them as JSON (for tools)")
    .action(async (chatId, opts) => {
        try {
            const { messages, hasMore } = await api.readChat(config.load(), chatId, opts);
            if (opts.json) { console.log(JSON.stringify({ messages, hasMore })); return; }
            if (hasMore && messages.length) console.log(`(older: --before ${messages[messages.length - 1].id})`);
            for (const m of messages.slice().reverse()) {
                const text = (m.text || "").startsWith("enc:") ? "🔒 encrypted" : m.text;
                const files = (m.attachments || []).map((a) => `  📎 ${a.name || a.url}`).join("\n");
                console.log(`[${new Date(m.createdAt).toLocaleString()}] ${m.userName || m.userId}: ${text}${files ? "\n" + files : ""}`);
            }
        } catch (e) { fail(e); }
    });

chat
    .command("post")
    .description("send a message as you; text '-' reads it from stdin")
    .argument("<to>", "a chat id, or a user id to message directly")
    .argument("<text...>", "the message")
    .action(async (to, words) => {
        try {
            let text = words.join(" ");
            if (text === "-") text = fs.readFileSync(0, "utf8").trim();
            const { chatId, message } = await api.postChat(config.load(), to, text);
            console.log(`✓ sent to ${chatId} (message ${message.id})`);
        } catch (e) { fail(e); }
    });

program.parseAsync(process.argv).catch((e) => {
    console.error("✗ " + (e && e.message ? e.message : e));
    process.exitCode = 1;
});
