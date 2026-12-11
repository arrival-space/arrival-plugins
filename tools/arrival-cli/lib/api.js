// Thin HTTP client for the Arrival REST API (Node 18+ global fetch). Bearer = the stored token.

const fs = require("fs");
const path = require("path");
const config = require("./config");

function mimeFromExt(ext) {
    const map = {
        ".glb": "model/gltf-binary", ".gltf": "model/gltf+json",
        ".ply": "application/octet-stream", ".spz": "application/octet-stream", ".sog": "application/octet-stream",
        ".lcc": "application/octet-stream", ".lcc2": "application/octet-stream",
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
        ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm",
        ".zip": "application/zip", ".json": "application/json", ".mjs": "application/javascript",
    };
    return map[ext] || "application/octet-stream";
}

async function request(cfg, method, apiPath, { body, headers, raw } = {}) {
    const url = config.serverUrl(cfg) + apiPath;
    const token = config.requireToken(cfg);
    const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(headers || {}) },
        body,
    });
    // A rejected token is never a per-command problem: say what to do instead of each caller's
    // generic "<thing> failed" (the server's own message is just "Invalid API key").
    if (res.status === 401) {
        let msg = "";
        try { msg = (await res.json()).message || ""; } catch { /* non-JSON body */ }
        throw new Error(`${msg || "Not authorized"} — ${config.serverUrl(cfg)} rejected the stored token ` +
            `(${config.CONFIG_FILE}). Run \`arrival login\` to sign in again.`);
    }
    if (raw) return { res, buffer: Buffer.from(await res.arrayBuffer()) };
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON body */ }
    return { res, json };
}

// The public agent guide (no auth). Tries the configured server first so `--server` / a dev login
// gets the matching guide, then the copy on arrival.space.
async function fetchGuide(cfg) {
    const urls = [config.serverUrl(cfg) + "/api/v1/agents.md", "https://arrival.space/agents.md"];
    let lastErr;
    for (const url of urls) {
        try {
            const res = await fetch(url);
            const text = await res.text();
            if (res.ok && text.startsWith("#")) return { text, url };
            lastErr = new Error(`${url} answered HTTP ${res.status}`);
        } catch (e) { lastErr = e; }
    }
    throw new Error(`Could not fetch the agent guide (${lastErr && lastErr.message}). ` +
        "Docs: https://codex.arrival.space/api/cli");
}

async function listSpaces(cfg, { limit = 100, search } = {}) {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (search) qs.set("search", search);
    const { res, json } = await request(cfg, "GET", `/api/v1/spaces?${qs.toString()}`);
    if (!res.ok) throw new Error((json && json.message) || `Listing spaces failed (${res.status})`);
    // Tolerate wrapper shape variations: { data: { spaces } } | { data: [...] } | { spaces }.
    return (json && json.data && json.data.spaces) || (json && json.spaces) || (json && Array.isArray(json.data) ? json.data : []) || [];
}

// Create a space. The server mints the id (userId_4digits); returns { spaceId, roomId, title }.
async function createSpace(cfg, { title, description, privacy, spaceType } = {}) {
    const body = { title };
    if (description !== undefined) body.description = description;
    if (privacy !== undefined) body.privacy = privacy;
    if (spaceType !== undefined) body.space_type = spaceType;
    const { res, json } = await request(cfg, "POST", "/api/v1/spaces", {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error((json && json.message) || `Create failed (${res.status})`);
    // Tolerate wrapper shape variations: { data: { spaceId } } | { spaceId }.
    const d = (json && json.data) || json || {};
    if (!d.spaceId) throw new Error("Space created but the server returned no spaceId");
    return { spaceId: d.spaceId, roomId: d.roomId, title: d.title || title };
}

async function pull(cfg, spaceId) {
    const { res, buffer } = await request(cfg, "POST", `/api/v1/spaces/${encodeURIComponent(spaceId)}/pull`, { raw: true });
    if (!res.ok) {
        let msg = `Pull failed (${res.status})`;
        try { msg = JSON.parse(buffer.toString("utf8")).message || msg; } catch { /* keep default */ }
        throw new Error(msg);
    }
    return buffer;
}

async function apply(cfg, spaceId, zipBuffer, { dryRun, force } = {}) {
    const qs = [];
    if (dryRun) qs.push("dryRun=1");
    if (force) qs.push("force=1");
    const apiPath = `/api/v1/spaces/${encodeURIComponent(spaceId)}/apply${qs.length ? "?" + qs.join("&") : ""}`;
    const { res, json } = await request(cfg, "POST", apiPath, {
        body: zipBuffer,
        headers: { "Content-Type": "application/zip" },
    });
    return { status: res.status, json: json || {} };
}

// Per-file changeset apply. Sent as application/octet-stream so the backend's global JSON parser
// (100 kb limit) doesn't claim it — the server collects the raw body and parses it.
async function applyChangeset(cfg, spaceId, changeset, { dryRun } = {}) {
    const apiPath = `/api/v1/spaces/${encodeURIComponent(spaceId)}/changeset${dryRun ? "?dryRun=1" : ""}`;
    const { res, json } = await request(cfg, "POST", apiPath, {
        body: Buffer.from(JSON.stringify(changeset), "utf8"),
        headers: { "Content-Type": "application/octet-stream" },
    });
    return { status: res.status, json: json || {} };
}

// Upload a file to the CDN via the presigned flow: the bytes go client -> S3 directly (they
// never pass through user-server). Returns { url, resource_key }. Reuses /files/upload +
// /files/upload-complete (the same flow the editor and MCP use), so no server changes to the
// space pipeline. Handles the async job path (zip/transform) by polling.
async function uploadFile(cfg, filePath) {
    const name = path.basename(filePath);
    const buf = fs.readFileSync(filePath);
    const contentType = mimeFromExt(path.extname(name).toLowerCase());

    const step1 = await request(cfg, "POST", "/api/v1/files/upload", {
        body: JSON.stringify({ file_name: name, file_size: buf.length, content_type: contentType }),
        headers: { "Content-Type": "application/json" },
    });
    if (!step1.res.ok || !step1.json || step1.json.status !== "ok") {
        throw new Error((step1.json && step1.json.message) || `Presign failed (${step1.res.status})`);
    }
    const params = step1.json.data.params;

    // PUT straight to S3 — no Authorization header (the presigned URL carries its own auth).
    const put = await fetch(params.url, { method: params.method || "PUT", headers: params.headers || {}, body: buf });
    if (!put.ok) throw new Error(`Direct-to-S3 upload failed (${put.status})`);
    const fileUrl = params.url.split("?")[0];

    const done = await request(cfg, "POST", "/api/v1/files/upload-complete", {
        body: JSON.stringify({ status: "success", extra_info: { file_url: fileUrl } }),
        headers: { "Content-Type": "application/json" },
    });
    if (done.res.status === 200 && done.json && done.json.status === "confirmed") {
        return { url: done.json.data.url || null, resource_key: done.json.data.resource_key };
    }
    if (done.res.status === 202 && done.json && done.json.data && done.json.data.job_id) {
        const result = await waitForJob(cfg, done.json.data.job_id, { timeoutMs: 5 * 60 * 1000 });
        return { url: result.url || null, resource_key: result.resource_key };
    }
    throw new Error((done.json && done.json.message) || `Upload finalize failed (${done.res.status})`);
}

// Polls GET /api/v1/jobs/:jobId (uploads, renders, collision meshes) -> the finished job's result.
async function waitForJob(cfg, jobId, { pollMs = 2000, timeoutMs } = {}) {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
        await new Promise((r) => setTimeout(r, pollMs));
        const poll = await request(cfg, "GET", `/api/v1/jobs/${encodeURIComponent(jobId)}`);
        const jd = (poll.json && poll.json.data) || {};
        if (!poll.res.ok) throw new Error((poll.json && poll.json.message) || `Job status failed (${poll.res.status})`);
        if (jd.job_status === "completed") return jd.result || {};
        if (jd.job_status === "failed") throw new Error(jd.error || jd.message || "The job failed");
    }
    throw new Error(`Job ${jobId} has not finished yet (GET /api/v1/jobs/${jobId} reports it for an hour)`);
}

// GET /api/v1/jobs/:jobId -> { job_id, job_status, progress, message, result, error, ... }
const getJob = (cfg, jobId) => callJSON(cfg, "GET", `/jobs/${encodeURIComponent(jobId)}`);

// A JSON request whose answer is { status: "ok", data } -> data; anything else throws the server's message.
async function callJSON(cfg, method, apiPath, body) {
    const { res, json } = await request(cfg, method, "/api/v1" + apiPath, body === undefined ? {} : {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok || !json || json.status !== "ok") throw new Error((json && json.message) || `${method} ${apiPath} failed (${res.status})`);
    return json.data;
}

const spacePath = (spaceId) => `/spaces/${encodeURIComponent(spaceId)}`;
const entityPath = (spaceId, entityId) => `${spacePath(spaceId)}/entities/${encodeURIComponent(entityId)}`;

// A fresh picture of the space in the server's inspector browser -> { image_url, load, console, screenshot_set }.
async function renderSpace(cfg, spaceId, opts = {}) {
    const { job_id } = await callJSON(cfg, "POST", `${spacePath(spaceId)}/render`, opts);
    return waitForJob(cfg, job_id, { timeoutMs: 4 * 60 * 1000 });
}

// The editor's processing jobs (backend api/space_processing.js).
const optimizeSplat = (cfg, spaceId, entityId, settings) => callJSON(cfg, "POST", `${entityPath(spaceId, entityId)}/optimize`, settings);
const generateCollision = (cfg, spaceId, entityId, settings) => callJSON(cfg, "POST", `${entityPath(spaceId, entityId)}/collision`, settings);
const videoToSplat = (cfg, spaceId, body) => callJSON(cfg, "POST", `${spacePath(spaceId)}/video-to-splat`, body);
const renderIntroVideo = (cfg, spaceId) => callJSON(cfg, "POST", `${spacePath(spaceId)}/intro-video`, {});

// Space sharing.
const duplicateSpace = (cfg, spaceId, title) => callJSON(cfg, "POST", `${spacePath(spaceId)}/duplicate`, title ? { title } : {});
const listEditors = async (cfg, spaceId) => (await callJSON(cfg, "GET", `${spacePath(spaceId)}/editors`)).editors;
const removeEditor = (cfg, spaceId, userId) => callJSON(cfg, "DELETE", `${spacePath(spaceId)}/editors/${encodeURIComponent(userId)}`);
const searchUsers = async (cfg, query) => (await callJSON(cfg, "GET", `/users/search?q=${encodeURIComponent(query)}`)).users;

// Adds userId with role, or changes the role of someone already on the list (POST would add a second row).
async function setEditor(cfg, spaceId, userId, role) {
    const listed = (await listEditors(cfg, spaceId)).some((e) => String(e.userId) === String(userId));
    return listed
        ? callJSON(cfg, "PATCH", `${spacePath(spaceId)}/editors/${encodeURIComponent(userId)}`, { role })
        : callJSON(cfg, "POST", `${spacePath(spaceId)}/editors`, { userId, role });
}

// Register a Gaussian-splat avatar from uploaded resource keys (POST /api/v1/avatars/splat):
// the rig GLB snapshot the binding was authored against, the splat (.ply/.sog/.spz), the SBA1
// binding sidecar, optionally the fit JSON and a PNG thumbnail; assign makes it the active avatar.
async function createSplatAvatar(cfg, { glb, splat, binding, fit, thumbnail, originalName, assign = false, brightness } = {}) {
    const body = { glb, splat, binding, assign: !!assign };
    if (fit) body.fit = fit;
    if (thumbnail) body.thumbnail = thumbnail;
    if (originalName) body.originalName = originalName;
    if (brightness != null) body.brightness = brightness;
    const r = await request(cfg, "POST", "/api/v1/avatars/splat", {
        body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
    });
    if (!r.res.ok || !r.json || r.json.status !== "ok") {
        throw new Error((r.json && (r.json.message || r.json.msg)) || `Avatar registration failed (${r.res.status})`);
    }
    return r.json.data || {};
}

// The API joins the CDN origin and the stored key with a "/", and some keys start with one:
// "https://ugc…//user_avatars/…", which S3 answers with 403. Collapse it.
function cleanUrl(url) {
    return typeof url === "string" ? url.replace(/^(https?:\/\/[^/]+)\/{2,}/i, "$1/") : url;
}

// The web client's avatar thumbnail (avatar-thumbnail.ts getAvatarThumbnailUrl): next to the GLB,
// .webp for baked modular avatars (user_avatars/v1/), .png for the rest, versioned by created_at.
function avatarThumbnail(glbUrl, createdAt) {
    if (typeof glbUrl !== "string" || !/\.glb$/i.test(glbUrl)) return null;
    const ext = glbUrl.includes("user_avatars/v1/") ? "webp" : "png";
    const v = createdAt ? Date.parse(createdAt) || encodeURIComponent(createdAt) : "1";
    return `${glbUrl.replace(/\.glb$/i, "." + ext)}?v=${v}`;
}

// Your avatars (GET /api/v1/avatars), with usable urls and a thumbnail for each.
async function listAvatars(cfg) {
    const r = await request(cfg, "GET", "/api/v1/avatars");
    if (!r.res.ok || !r.json || r.json.status !== "ok") {
        throw new Error((r.json && r.json.message) || `Listing avatars failed (${r.res.status})`);
    }
    return ((r.json.data && r.json.data.avatars) || []).map((a) => {
        const url = cleanUrl(a.url);
        return { ...a, url, thumbnailUrl: cleanUrl(a.thumbnailUrl) || avatarThumbnail(url, a.created_at) };
    });
}

// Register a finished avatar GLB as a new avatar (POST /api/v1/avatars {glbUrl}) and wait for the
// avatar service: it stores the file as it is and renders its thumbnail. The row only exists once
// a status poll sees the job done.
async function createGlbAvatar(cfg, glbUrl, { gender, pollMs = 2000, timeoutMs = 5 * 60 * 1000 } = {}) {
    const body = { glbUrl };
    if (gender) body.gender = gender;
    const r = await request(cfg, "POST", "/api/v1/avatars", {
        body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
    });
    const jobSeq = r.json && r.json.data && r.json.data.jobSeq;
    if (!r.res.ok || jobSeq == null) {
        throw new Error((r.json && r.json.message) || `Avatar creation failed (${r.res.status})`);
    }
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
        await new Promise((res) => setTimeout(res, pollMs));
        const s = await request(cfg, "GET", `/api/v1/avatars/status/${jobSeq}`);
        if (!s.res.ok) throw new Error((s.json && s.json.message) || `Avatar status failed (${s.res.status})`);
        const d = (s.json && s.json.data) || {};
        if (d.status === "failed") throw new Error("The avatar service couldn't process the GLB");
        if (d.id != null) return { ...d, url: cleanUrl(d.url), thumbnailUrl: cleanUrl(d.thumbnailUrl) || avatarThumbnail(cleanUrl(d.url), d.created_at) };
    }
    throw new Error("Timed out waiting for the avatar service");
}

// chat.arrival.space, as the signed-in user: /api/v1/chats (same routes and answers as the chat app).
async function chatRequest(cfg, method, apiPath, body) {
    const { res, json } = await request(cfg, method, "/api/v1/chats" + apiPath, body === undefined ? {} : {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok || !json || json.status !== "ok") {
        throw new Error((json && (json.msg || json.message)) || `Chat request failed (${res.status})`);
    }
    return json;
}

async function listChats(cfg) {
    return (await chatRequest(cfg, "GET", "")).conversations;
}

// Newest first, as the server pages them; hasMore: older ones exist (pass the oldest id as before).
async function readChat(cfg, chatId, { limit, before } = {}) {
    const qs = new URLSearchParams();
    if (limit) qs.set("limit", String(limit));
    if (before) qs.set("before", String(before));
    const query = qs.toString();
    const json = await chatRequest(cfg, "GET", `/${encodeURIComponent(chatId)}/messages${query ? "?" + query : ""}`);
    return { messages: json.comments, hasMore: json.hasMore };
}

// to: a chat id (dm_… / grp_…) or a user id, whose direct conversation is opened if there is none.
async function postChat(cfg, to, text) {
    let chatId = String(to);
    if (/^\d+$/.test(chatId)) chatId = (await chatRequest(cfg, "POST", `/dm/${chatId}`, {})).spaceId;
    const json = await chatRequest(cfg, "POST", `/${encodeURIComponent(chatId)}/messages`, { text });
    return { chatId, message: json.comment };
}

module.exports = {
    listChats, readChat, postChat, fetchGuide, listSpaces, createSpace, pull, apply, applyChangeset, uploadFile, createSplatAvatar,
    listAvatars, createGlbAvatar, cleanUrl, avatarThumbnail, waitForJob, getJob, renderSpace, optimizeSplat, generateCollision, videoToSplat,
    renderIntroVideo, duplicateSpace, listEditors, setEditor, removeEditor, searchUsers,
};
