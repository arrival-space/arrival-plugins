/// <reference path="../types/arrival.d.ts" />
/**
 * VR Builder - build things in a Space by talking, without leaving VR.
 *
 * Press Talk on the panel and say what you want ("a small campfire with moving flames"). The voice
 * hands the request to an AI model, which writes a complete vibe; the result stands in
 * front of you as a preview. Say what to change, then Keep it (it is saved as a vibe of its own, to
 * move, edit and delete like any other) or Discard it. On a desktop, Type takes the request as text.
 *
 * Features demonstrated:
 * - ArrivalSpace.ai.voiceChat with tools: the conversation starts builds, changes, keeps and discards
 * - this.aiComplete writing code, and one repair round when that code throws
 * - the creator's own AI key: a bigger model, how long its answers may be, and what a visitor and the
 *   whole vibe may spend a day (the server reads model and the ai* params of the placed vibe)
 * - running a vibe from memory: nothing is uploaded or saved until Keep
 * - ArrivalSpace.agent.ask: what a single new object is not (change what stands there, a detailed model,
 *   several things) goes to the person's own Space Agent; it saves its work itself (API 1.51.0, editors)
 * - ArrivalSpace.createPlugin: Keep saves the vibe to the Space (editors only)
 * - a panel of meshes with canvas textures, clicked with the VR ray (onEntityClick) or a mouse
 *
 * Requires ArrivalSpace.VERSION >= 1.29.0 (clicks with the VR ray). Talking needs voice minutes on
 * the Space's plan (Business); Type works everywhere. The voice is AI-generated - its greeting says so.
 */

const CODER = `You write one PlayCanvas v2 script for a 3D space, as an ES module. Answer with the code only: no prose, no markdown fence.

export class MyThing extends ArrivalScript {
  static scriptName = 'My Thing';   // a short name for what it is
  initialize() {}                   // build it here
  update(dt) {}                     // optional, per frame, dt in seconds
  destroy() {}                      // optional
}

Facts:
- pc (PlayCanvas) and ArrivalSpace are globals; never import anything, load no files or URLs.
- Units are metres. this.entity stands on the ground where the user wants the thing: y = 0 is the floor, +Z points to the user. Build at real-world size unless told otherwise.
- Every part is a child: const e = new pc.Entity('leg'); e.addComponent('render', { type: 'box' }); this.entity.addChild(e); then setLocalPosition / setLocalEulerAngles / setLocalScale. Never set this.entity's own transform.
- Primitive types: box, sphere, cylinder, cone, capsule, plane, torus. A primitive is 1 m across (cone, cylinder 1 m tall, capsule 2 m), centred on its origin.
- Other shapes: const mesh = new pc.Mesh(this.app.graphicsDevice); mesh.setPositions(p); mesh.setNormals(pc.calculateNormals(p, i)); mesh.setIndices(i); mesh.update(); e.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, material)] }). Normals are required.
- Materials: const m = new pc.StandardMaterial(); m.diffuse = new pc.Color(r, g, b) (0..1); m.gloss = 0..1; m.useMetalness = true; m.metalness = 0..1; m.emissive = new pc.Color(...); m.emissiveIntensity = n; m.opacity = 0..1 with m.blendType = pc.BLEND_NORMAL; m.update() after every change; e.render.material = m. Share one material between parts of the same colour.
- A light: e.addComponent('light', { type: 'omni', color, intensity, range }). One at most, without shadows.
- It runs in a VR headset: at most about 60 parts, no allocations in update().
- A click or VR trigger on a part: ArrivalSpace.onEntityClick(entity, (ev) => { ev.stopPropagation(); ... }). A sound: ArrivalSpace.playSound('sfx:click').`;

const VOICE = `You help someone build things in the 3D space they are standing in, often in a VR headset. You are an AI voice; say one short sentence at a time, in their language.
First decide which of these it is:
- About something that already stands in the space (paint it, move it, make it bigger, remove it, "the bench", "that tree"), a realistic or detailed model, or several things at once: call agent, if you have that tool, with the whole request in English. It works in the space itself, takes minutes and saves by itself.
- About the preview you just made: call change with what to change.
- One new simple thing: call build with a complete description in English: shape, size, materials, colours, motion, as they said it, filling gaps sensibly.
Do not ask questions first unless you cannot tell what they want.
When they are happy with the preview or ask to save it, call keep. When they do not want it, call discard.
Building takes up to a minute or two. Messages in [square brackets] come from the program, not from them: tell them what happened in your own words.`;

const PANEL_W = 1.1;
const BUTTONS = ["talk", "type", "keep", "discard"];

export class VrBuilder extends ArrivalScript {
    static scriptName = "VR Builder";

    voice = "marin";
    model = ""; // "" = the free platform model; another one runs on the creator's own key
    aiAnswerTokens = 800;
    aiVisitorBudget = 0.5;
    aiDailyBudget = 5;
    effort = "medium";
    distance = 2.5;

    static properties = {
        voice: {
            title: "Voice",
            options: ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"].map((v) => ({ label: v, value: v })),
        },
        model: {
            title: "AI model",
            options: [
                { label: "Arrival Intelligence (free)", value: "" },
                { label: "GPT-6.2 Sol (your OpenAI key)", value: "gpt-6.2-sol" },
                { label: "GPT-6.3 Astra (your OpenAI key)", value: "gpt-6.3-astra" },
                { label: "Sonnet 5.6 (your Anthropic key)", value: "claude-sonnet-5-6" },
                { label: "Opus 5.6 (your Anthropic key)", value: "claude-opus-5-6" },
            ],
        },
        aiAnswerTokens: { title: "Your key: longest answer (tokens)", min: 800, max: 32000, step: 100 },
        aiVisitorBudget: { title: "Your key: $ a day per visitor (0 = only you)", min: 0, max: 50, step: 0.1 },
        aiDailyBudget: { title: "Your key: $ a day in total", min: 0, max: 500, step: 0.5 },
        effort: {
            title: "Build quality",
            options: [
                { label: "Quick", value: "low" },
                { label: "Normal", value: "medium" },
                { label: "Careful (slower)", value: "high" },
            ],
        },
        distance: { title: "Builds appear this far away (m)", min: 1, max: 8, step: 0.5 },
    };

    _chat = null;
    _preview = null; // { code, name, entity, script, position, rotation }
    _abort = null;
    _busy = "";
    _status = "Press Talk and say what to build.";
    _request = "";
    _offs = [];

    initialize() {
        this._buildPanel();
        // entering VR moves the player's view: the panel comes along
        this._offs.push(ArrivalSpace.xr.onStateChange((state) => {
            if (state.active) this._later = setTimeout(() => this._bringPanel(), 1000);
        }));
        this._draw();
    }

    onPropertyChanged(name) {
        if (name !== "model" || !this.model) return;
        // a script does not fit in the short answers an own key gives by default
        if (this.aiAnswerTokens <= 800) this.setParam("aiAnswerTokens", 16000);
        const provider = this._provider();
        ArrivalSpace.ai.keyStatus().then((keys) => {
            if (keys && !keys[provider]) ArrivalSpace.ai.openKeySettings();
        });
    }

    _provider() {
        return !this.model ? "luna" : this.model.startsWith("claude") ? "anthropic" : "openai";
    }

    // ── the panel ────────────────────────────────────────────────────────────────

    _buildPanel() {
        this._panel = new pc.Entity("VrBuilderPanel");
        this.entity.addChild(this._panel);
        this._panel.setLocalPosition(0, 1.35, 0);
        this._screen = this._plane("screen", PANEL_W, 0.5, 1024, 466, 0, 0.12);
        this._buttons = {};
        const w = (PANEL_W - 0.06) / BUTTONS.length;
        BUTTONS.forEach((id, i) => {
            const button = this._plane(id, w, 0.16, 256, 154, -PANEL_W / 2 + w / 2 + i * (w + 0.02), -0.23);
            this._buttons[id] = button;
            this._offs.push(ArrivalSpace.onEntityClick(button.entity, (e) => {
                e.stopPropagation();
                this._press(id);
            }));
            this._offs.push(ArrivalSpace.onEntityHover(button.entity, {
                enter: (e) => { e.stopPropagation(); button.hover = true; this._draw(); },
                leave: () => { button.hover = false; this._draw(); },
            }));
        });
        // a click on the screen itself goes no further (the player would walk there)
        this._offs.push(ArrivalSpace.onEntityClick(this._screen.entity, (e) => e.stopPropagation()));
    }

    // a flat mesh facing +Z that shows a canvas
    _plane(name, width, height, pxWidth, pxHeight, x, y) {
        const canvas = document.createElement("canvas");
        canvas.width = pxWidth;
        canvas.height = pxHeight;
        const texture = new pc.Texture(this.app.graphicsDevice, {
            width: pxWidth, height: pxHeight, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 8,
            addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE,
        });
        const material = new pc.StandardMaterial();
        material.useLighting = false;
        material.useFog = false;
        material.diffuse = new pc.Color(0, 0, 0);
        material.emissive = new pc.Color(1, 1, 1);
        material.emissiveMap = texture;
        material.update();
        const entity = new pc.Entity(name);
        entity.addComponent("render", { type: "plane", material, castShadows: false, receiveShadows: false });
        entity.setLocalPosition(x, y, 0);
        entity.setLocalEulerAngles(90, 0, 0);
        entity.setLocalScale(width, 1, height);
        this._panel.addChild(entity);
        return { entity, canvas, texture, material, hover: false };
    }

    // Beside the view, at chest height, facing the player: what they build stands straight ahead
    _bringPanel() {
        const view = this._view();
        const yaw = view.yaw + 38;
        const back = new pc.Vec3(Math.sin(yaw * pc.math.DEG_TO_RAD), 0, Math.cos(yaw * pc.math.DEG_TO_RAD));
        const p = view.eye.clone().sub(back.mulScalar(1.3));
        this._panel.setPosition(p.x, view.eye.y - 0.25, p.z);
        this._panel.setEulerAngles(0, yaw, 0);
    }

    // Where the player looks, level: the eye, a horizontal direction, and the yaw that faces back at them.
    // On a screen the camera may stand behind the avatar: the avatar's own eyes count there.
    _view() {
        const camera = ArrivalSpace.getCamera();
        const forward = camera.forward.clone();
        forward.y = 0;
        if (forward.length() < 0.01) forward.set(0, 0, -1);
        forward.normalize();
        const eye = this.app.xr.active ? camera.getPosition().clone() : ArrivalSpace.getPlayer().getPosition().clone().add(new pc.Vec3(0, 1.6, 0));
        return { eye, forward, yaw: Math.atan2(-forward.x, -forward.z) * pc.math.RAD_TO_DEG };
    }

    _draw() {
        const { canvas, texture } = this._screen;
        const c = canvas.getContext("2d");
        c.fillStyle = "#10141c";
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.fillStyle = this._busy ? "#f5b942" : this._chat ? "#4cd07d" : "#5b6b85";
        c.beginPath();
        c.arc(52, 56, 14, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#ffffff";
        c.font = "600 40px system-ui, sans-serif";
        c.textBaseline = "middle";
        c.fillText("VR Builder", 84, 58);
        c.textBaseline = "top";
        c.font = "36px system-ui, sans-serif";
        const y = this._wrap(c, this._status, 40, 112, canvas.width - 80, 46, 4);
        c.fillStyle = "#93a1b8";
        c.font = "30px system-ui, sans-serif";
        if (this._request) this._wrap(c, this._request, 40, y + 20, canvas.width - 80, 38, 3);
        texture.setSource(canvas);

        const canKeep = !!this._preview && !this._busy;
        this._button("talk", this._chat ? "Stop" : "Talk", true, this._chat ? "#b8433f" : "#2f7d4f");
        this._button("type", "Type", !this.app.xr.active, "#33415c");
        this._button("keep", "Keep", canKeep, "#2b62c4");
        this._button("discard", this._busy ? "Cancel" : "Discard", canKeep || !!this._busy, "#5a4a4a");
    }

    _button(id, label, on, color) {
        const button = this._buttons[id];
        button.on = on;
        const { canvas, texture } = button;
        const c = canvas.getContext("2d");
        c.fillStyle = on ? color : "#1d2330";
        c.fillRect(0, 0, canvas.width, canvas.height);
        if (on && button.hover) {
            c.strokeStyle = "#ffffff";
            c.lineWidth = 10;
            c.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
        }
        c.fillStyle = on ? "#ffffff" : "#556075";
        c.font = "600 52px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(label, canvas.width / 2, canvas.height / 2);
        texture.setSource(canvas);
    }

    // Draws `text` in at most `lines` lines and returns the y below it
    _wrap(c, text, x, y, width, lineHeight, lines) {
        const words = String(text).split(/\s+/);
        let line = "";
        const rtl = /[\u0590-\u08ff]/.test(text);
        c.textAlign = rtl ? "right" : "left";
        const put = (s) => { c.fillText(s, rtl ? x + width : x, y); y += lineHeight; lines--; };
        for (const word of words) {
            const next = line ? `${line} ${word}` : word;
            if (line && c.measureText(next).width > width) {
                if (lines === 1) { put(`${line} ...`); return y; }
                put(line);
                line = word;
            } else line = next;
        }
        if (line) put(line);
        c.textAlign = "left";
        return y;
    }

    _say(status, request) {
        this._status = status;
        if (request !== undefined) this._request = request;
        this._draw();
    }

    _press(id) {
        if (!this._buttons[id].on) return;
        if (id === "talk") this._chat ? this._chat.stop() : this._talk();
        else if (id === "type") this._openInput();
        else if (id === "keep") this._keep();
        else this._discard();
    }

    // ── asking ───────────────────────────────────────────────────────────────────

    _talk() {
        const text = (name, description) => ({ type: "object", properties: { [name]: { type: "string", description } }, required: [name] });
        // the page asks an editor once whether vibes may use their agent; in VR it could not
        if (!this.app.xr.active) void ArrivalSpace.agent?.requestAccess();
        const chat = ArrivalSpace.ai.voiceChat({
            instructions: VOICE,
            voice: this.voice,
            greeting: "Hi, I'm an AI voice. What should we build?",
            entity: this.entity,
            tools: [
                {
                    name: "build", description: "Makes ONE NEW simple object in front of them, as an unsaved preview. Never for a thing that is already in the space.",
                    parameters: text("description", "The complete thing to make, in English"),
                    run: ({ description }) => this._start(description, false),
                },
                {
                    name: "change", description: "Changes the unsaved preview made with build. Not for other things in the space.",
                    parameters: text("change", "What to change, in English"),
                    run: ({ change }) => this._start(change, true),
                },
                ...(ArrivalSpace.agent && ArrivalSpace.canEditSpace() ? [{
                    name: "agent", description: "Their Space Agent works on the space itself: use it to change, paint, move or remove anything that is already there, and for detailed models or several things at once.",
                    parameters: text("request", "The whole request, in English"),
                    run: ({ request }) => this._askAgent(request),
                }] : []),
                { name: "keep", description: "Saves the preview to the space.", run: () => this._keep() },
                { name: "discard", description: "Removes the preview, or cancels the build under way.", run: () => this._discard() },
            ],
            onUserText: (said) => this._say(this._status, said),
            onStateChange: (state) => {
                if (state === "connecting") this._say("Connecting the voice...", "");
                else if (state === "listening" && !this._busy && !this._preview) this._say("I'm listening. What should we build?");
            },
        });
        this._chat = chat;
        this._draw();
        chat.done.then(() => {
            if (this._chat !== chat) return;
            this._chat = null;
            if (chat.error) this._say(chat.error);
            else if (!this._busy && !this._preview) this._say("Press Talk and say what to build.", "");
            else this._draw();
        });
    }

    _openInput() {
        if (this._input) return;
        this._input = this.createUI("input", {
            style: {
                position: "fixed", left: "50%", bottom: "90px", transform: "translateX(-50%)", width: "min(520px, 80vw)",
                padding: "12px 16px", borderRadius: "12px", border: "none", background: "#10141cee", color: "#fff", fontSize: "16px",
            },
        });
        this._input.placeholder = this._preview ? "What should be different? (start with \"new\" for another thing)" : "What should I build?";
        const close = () => {
            this._input?.remove();
            this._input = null;
            this.unlockInput();
        };
        this.lockInput();
        this._input.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Escape") close();
            if (e.key !== "Enter") return;
            const said = this._input.value.trim();
            close();
            if (said) this._start(said, !!this._preview && !/^new\b/i.test(said));
        });
        this._input.focus();
    }

    // Starts a build and answers at once, for the voice; the outcome goes to it with _tell
    _start(request, change) {
        if (this._busy) return "Still busy with the last one. They can cancel it.";
        if (change && !this._preview) return "There is nothing in front of them to change. Use build.";
        this._make(request, change);
        return { silent: false, result: "Started. It takes up to a minute or two; you will be told when it is there." };
    }

    // (once it has finished its sentence: it takes nothing in while it speaks)
    async _tell(text) {
        const chat = this._chat;
        while (chat?.state === "speaking") await new Promise((resolve) => setTimeout(resolve, 200));
        if (chat && chat.state !== "ended") chat.say(`[${text}]`);
    }

    // ── bigger jobs: the person's Space Agent ─────────────────────────────────────

    _askAgent(request) {
        if (this._busy) return "Still busy with the last one. They can cancel it.";
        const abort = this._abort = new AbortController();
        this._busy = "The Space Agent is working";
        this._say(`${this._busy}...`, request);
        ArrivalSpace.agent.ask(request, { signal: abort.signal, onProgress: (step) => this._say(`${step}...`) }).then((result) => {
            if (this._gone) return;
            if (this._abort === abort) this._abort = null;
            this._busy = "";
            const inVr = result.code === "not_allowed" && this.app.xr.active;
            const text = inVr ? "Leave VR and press Talk there once: the page has to ask you first." : result.answer ?? result.error;
            this._say(text);
            this._tell(result.answer ? `Their Space Agent is done: ${text}` : `The Space Agent did not do it: ${text}`);
        });
        return "Started. It can take a few minutes; you will be told when it is done.";
    }

    // ── building ─────────────────────────────────────────────────────────────────

    async _make(request, change) {
        const old = this._preview;
        const abort = this._abort = new AbortController();
        const began = Date.now();
        this._busy = change ? "Changing it" : "Building";
        this._say(`${this._busy}...`, request);
        const clock = setInterval(() => this._say(`${this._busy}... ${Math.round((Date.now() - began) / 1000)} s`), 1000);

        const place = change ? { position: old.position, rotation: old.rotation } : this._place();
        const messages = change
            ? [{ role: "user", content: `This is the current script:\n\n${old.code}\n\nChange it: ${request}\n\nAnswer with the whole new script.` }]
            : [{ role: "user", content: `Make: ${request}` }];
        let problem = null, made = null;
        // two tries: the second gets the error of the first
        for (let round = 0; round < 2 && !made; round++) {
            const answer = await this.aiComplete({ provider: this._provider(), system: CODER, messages, effort: this.effort, signal: abort.signal });
            if (abort.signal.aborted) break;
            if (!answer?.answer) { problem = answer?.error || "The AI could not be reached."; break; }
            const code = answer.answer.replace(/^\s*```\w*\n/, "").replace(/\n```\s*$/, "");
            this.log(`${answer.model}: ${code.length} characters, ${answer.outputTokens} tokens, $${answer.costUsd}, ${Math.round((Date.now() - began) / 1000)} s`);
            if (change && this._preview === old) this._removePreview();
            else if (!change) this._removePreview();
            try {
                made = await this._run(code, place);
            } catch (e) {
                problem = e.message || String(e);
                this.warn("the script failed:", problem);
                this._busy = "Fixing a mistake";
                messages.push({ role: "assistant", content: code }, { role: "user", content: `It threw: ${problem}\n\nAnswer with the whole corrected script.` });
            }
        }
        clearInterval(clock);
        if (this._gone) { made?.entity.destroy(); return; }
        if (this._abort === abort) this._abort = null;
        this._busy = "";
        if (made) {
            this._preview = made;
            this._say(`${made.name} is ready. Keep it, or say what to change.`);
            this._tell(`The preview "${made.name}" now stands in front of them. It is not saved yet.`);
            return;
        }
        // a change that failed: what stood there before comes back
        if (change && !this._preview) this._preview = await this._run(old.code, place).catch(() => null);
        if (abort.signal.aborted) { this._say("Cancelled.", ""); return; }
        this._say(problem);
        this._tell(`That did not work: ${problem}`);
    }

    // On the ground in front of the player, turned to them
    _place() {
        const view = this._view();
        const p = view.eye.clone().add(view.forward.clone().mulScalar(this.distance));
        const hit = ArrivalSpace.raycastPhysics(p, new pc.Vec3(0, -1, 0), 20);
        const floor = hit?.point?.y ?? ArrivalSpace.getPlayer().getPosition().y;
        return { position: { x: p.x, y: floor, z: p.z }, rotation: { x: 0, y: view.yaw, z: 0 } };
    }

    // Runs a vibe's source from memory, the way the client runs one from its file. Throws what the script throws.
    async _run(code, { position, rotation }) {
        const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        let module;
        try {
            module = await import(url);
        } finally {
            URL.revokeObjectURL(url);
        }
        const Script = Object.values(module).find((v) => typeof v === "function" && v.prototype instanceof ArrivalScript);
        if (!Script) throw new Error("no exported class extends ArrivalScript");
        const key = `vrBuilderPreview${VrBuilder._count = (VrBuilder._count || 0) + 1}`;
        const name = Script.scriptName || "New thing";
        pc.registerScript(Script, key);

        const entity = new pc.Entity(`Preview ${name}`);
        this.app.root.addChild(entity); // the vibe's own entity can be moved and turned: the preview stays where it was made
        entity.setPosition(position.x, position.y, position.z);
        entity.setEulerAngles(rotation.x, rotation.y, rotation.z);
        entity.addComponent("script");
        const script = entity.script.create(key, { preloading: true });
        let started = false;
        script.on("destroy", () => {
            script._arrivalCleanupManagedState?.();
            if (started) script.destroy?.();
            this.app.scripts.remove(key);
        });
        try {
            await script.initialize?.();
        } catch (e) {
            entity.destroy();
            throw e;
        }
        started = script._initialized = script._postInitialized = true;
        // the first frames run here, so a mistake in update() is found while it can still be fixed
        const update = script.update;
        if (update) {
            try {
                for (let i = 0; i < 3; i++) update.call(script, 1 / 60);
            } catch (e) {
                entity.destroy();
                throw e;
            }
            script.update = (dt) => {
                try {
                    update.call(script, dt);
                } catch (e) {
                    script.update = () => {};
                    this.warn(`${name} stopped:`, e.message);
                }
            };
        }
        return { code, name, entity, script, position, rotation };
    }

    _removePreview() {
        this._preview?.entity.destroy();
        this._preview = null;
    }

    async _keep() {
        const preview = this._preview;
        if (!preview || this._busy) return "There is nothing to save.";
        if (!ArrivalSpace.canEditSpace()) {
            this._say("Only people who can edit this Space can keep things.");
            return "They cannot edit this space, so it was not saved. The preview is still there.";
        }
        this._busy = "Saving";
        this._say("Saving...");
        const saved = await ArrivalSpace.createPlugin(preview.code, { name: preview.name, position: preview.position, rotation: preview.rotation });
        this._busy = "";
        if (!saved.success) {
            // (on the Space's page an owner has editing rights only after Edit there)
            this._say("Not saved. Leave VR, press Edit on the page, then Keep again.");
            return `Saving failed (${saved.error}). They have to press Edit on the page first; the preview is still there.`;
        }
        this._removePreview();
        this._say(`${preview.name} is saved in this Space. What's next?`, "");
        return `"${preview.name}" is saved in the space.`;
    }

    _discard() {
        if (this._abort) {
            this._abort.abort();
            return "Cancelled.";
        }
        if (!this._preview) return "There is nothing to remove.";
        this._removePreview();
        this._say("Removed. What should we build?", "");
        return "Removed.";
    }

    destroy() {
        this._gone = true;
        clearTimeout(this._later);
        this._abort?.abort();
        this._chat?.stop();
        this._removePreview();
        this._offs.forEach((off) => off?.());
        this.removeUI();
        for (const plane of [this._screen, ...Object.values(this._buttons || {})]) {
            plane?.texture.destroy();
            plane?.material.destroy();
        }
    }
}
