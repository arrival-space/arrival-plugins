/**
 * Presenter Mode — give a guided tour: everyone else in the space sees what you see.
 *
 * Drop it into a space. Whoever may present gets a "Present" button at the top of the screen.
 * While presenting, your camera (position, direction, zoom) is shared about ten times a second.
 * Everyone else follows it smoothly in their own free camera, under a banner naming the presenter,
 * and their avatars are kept near yours so voice chat stays in earshot. A viewer can "Stop
 * following" (or just fly or change the camera mode) and "Follow" again at any time.
 * The presenter can "Gather" everyone next to their avatar and "Stop" the presentation. A presenter who can edit
 * the space also gets a small viewer list (collapsed) that shows who has a mic on, with Mute all and Mute / Remove per viewer.
 *
 * One presentation at a time. Late joiners pick up the running presentation within a second;
 * if the presenter leaves the space or stops sending, viewers get their own camera back.
 *
 * On explore.arrival.space the page's Camera menu has these controls instead (app.presenterControls): the bar is
 * only the viewer's banner, what it would show goes out as "presenterMode:state" and the menu's picks come in as
 * "presenterMode:command". There it runs in every space, this file loaded by the client when the space has none.
 *
 * Features demonstrated:
 * - ArrivalSpace.net.send / on / onPlayerJoin / onPlayerLeave: a pose stream plus a heartbeat,
 *   so no state needs to be stored or cleaned up
 * - ArrivalSpace.setFreeCamPose driven every frame, with exponential smoothing between updates
 * - ArrivalSpace.teleportPlayer: keeping avatars together and gathering them
 * - handing the camera back: restoring the camera mode and field of view the viewer had
 * - ArrivalSpace.net.mutePlayer / kickPlayer and getPlayers()' micOn: host controls, checked by the server
 * - a bar dragged anywhere by its background
 *
 * Requires ArrivalSpace.VERSION >= 1.36.0.
 */
const POSE = "PresenterMode:pose";
const STOP = "PresenterMode:stop";
const GATHER = "PresenterMode:gather";
const TIMEOUT_MS = 3000; // no pose for this long: the presentation is over

export class PresenterMode extends ArrivalScript {
    static scriptName = "presenterMode";

    whoCanPresent = "Editors only";
    keepAvatarsNear = true;
    followSmoothing = 6;

    static properties = {
        whoCanPresent: { title: "Who can present", options: ["Editors only", "Anyone"] },
        keepAvatarsNear: { title: "Keep viewers near presenter" },
        followSmoothing: { title: "Camera follow smoothing (higher: tighter)", min: 1, max: 20, step: 0.5 },
    };

    _presenting = false;
    _since = 0;        // when this client started presenting (tie-break between two presenters)
    _sendT = 0;
    _lastKey = "";
    _remote = null;    // { userID, name, since, lastAt, pos, fwd, fov, avatar } of the presenter we see
    _following = false;
    _optedOut = false; // the viewer left this presentation; don't pull them back in
    _saved = null;     // { mode, fov } the viewer had before this presentation
    _camPos = new pc.Vec3();
    _camFwd = new pc.Vec3();
    _camTaken = false; // the free cam is ours (set after the first pose we drove)
    _lastHop = 0;
    _viewersOpen = false;
    _listT = 0;
    _html = null;      // what the bar shows; null before the first render, which also hides an empty one

    initialize() {
        // Centered, level with the creator badge (top left, 40 px tall). Where the screen is too narrow
        // for both: under the badge and its Follow button, clear of the dock on the right, in smaller type.
        this._narrow = window.innerWidth < 1100;
        this._bar = this.createUI("div", {
            style: {
                position: "fixed",
                ...(this._narrow
                    ? { top: "104px", left: "8px", maxWidth: "calc(100vw - 72px)" }
                    : { top: "8px", left: "0", right: "0", margin: "0 auto", maxWidth: "calc(100vw - 24px)" }),
                width: "fit-content", minHeight: "40px", boxSizing: "border-box",
                display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center",
                gap: "6px", padding: "3px 4px 3px 14px",
                background: "rgba(15, 18, 24, 0.85)", backdropFilter: "blur(8px)",
                border: "1px solid rgba(255,255,255,0.14)", borderRadius: "20px",
                color: "#fff", font: `600 ${this._narrow ? 12 : 14}px 'Segoe UI', sans-serif`, zIndex: "1000",
                userSelect: "none", cursor: "grab", touchAction: "none",
            },
        });
        this._bar.addEventListener("click", (e) => {
            const button = e.target.closest("button");
            if (button?.dataset.act) this[button.dataset.act](button.dataset.user);
        });
        this._makeDraggable();

        this._page = this.app.presenterControls === true;
        const onCommand = (action) => this._command(action);
        this.app.on("presenterMode:command", onCommand);

        this._offs = [
            () => this.app.off("presenterMode:command", onCommand),
            ArrivalSpace.net.on(POSE, (d) => this._onPose(d)),
            ArrivalSpace.net.on(STOP, (d) => String(d.senderId) === this._remote?.userID && this._release()),
            ArrivalSpace.net.on(GATHER, (d) => this._gathered(d)),
            ArrivalSpace.net.onPlayerJoin(() => this._render()),
            ArrivalSpace.net.onPlayerLeave((p) => {
                if (String(p.userID) === this._remote?.userID) this._release();
                else this._render();
            }),
        ];
        this._render();
    }

    update(dt) {
        if (this._presenting) this._broadcast(dt);
        // the viewer list's mic dots: mics switch on and off without an event
        if (this._viewersOpen && (this._listT += dt) > 1) {
            this._listT = 0;
            this._render();
        }
        if (this._remote && performance.now() - this._remote.lastAt > TIMEOUT_MS) this._release();
        if (this._following) this._follow(dt);
    }

    onPropertyChanged() {
        this._render();
    }

    destroy() {
        this._offs.forEach((off) => off());
        if (this._presenting) ArrivalSpace.net.send(STOP, {});
        if (this._following) this._stopFollowing();
        this.removeUI();
        if (this._page) this.app.fire("presenterMode:state", null, this);
    }

    /** A pick in explore's Camera menu. */
    _command(action) {
        if (action === "present" && !this._presenting && !this._remote) this.startPresenting();
        if (action === "stop" && this._presenting) this.stopPresenting();
        if (action === "gather" && this._presenting) this.gather();
        if (action === "follow" && this._remote && !this._following) this.follow();
        if (action === "unfollow" && this._following) this.stopFollowing();
    }

    // ── Presenter ──────────────────────────────────────────────

    startPresenting() {
        this._presenting = true;
        this._since = Date.now();
        this._sendT = 1; // send the first pose right away
        this._lastKey = "";
        this._render();
    }

    stopPresenting() {
        this._presenting = false;
        this._viewersOpen = false;
        ArrivalSpace.net.send(STOP, {});
        this._render();
    }

    gather() {
        ArrivalSpace.net.send(GATHER, { a: this._vec(ArrivalSpace.getPlayer().getPosition()) });
    }

    // Host controls: the server only carries them out for someone who can edit the space.

    toggleViewers() {
        this._viewersOpen = !this._viewersOpen;
        this._render();
    }

    async muteAll() {
        this._report(await ArrivalSpace.net.mutePlayer("*"));
    }

    async mute(userID) {
        this._report(await ArrivalSpace.net.mutePlayer(this._viewer(userID)?.userID));
    }

    async kick(userID) {
        this._report(await ArrivalSpace.net.kickPlayer(this._viewer(userID)?.userID));
    }

    /** The viewer whose id a button carries (as a string). */
    _viewer(userID) {
        return ArrivalSpace.net.getPlayers().find((p) => String(p.userID) === userID);
    }

    _report(result) {
        if (result.error) this.warn(result.error);
        this._render();
    }

    /** Poses at up to 10 Hz while the view changes, and a heartbeat every second while it doesn't. */
    _broadcast(dt) {
        this._sendT += dt;
        if (this._sendT < 0.1) return;
        const cam = ArrivalSpace.getCamera();
        const pose = {
            p: this._vec(cam.getPosition()),
            f: this._vec(cam.forward),
            fov: Math.round(cam.camera.fov * 10) / 10,
            a: this._vec(ArrivalSpace.getPlayer().getPosition()),
        };
        const key = JSON.stringify(pose);
        if (key === this._lastKey && this._sendT < 1) return;
        this._lastKey = key;
        this._sendT = 0;
        ArrivalSpace.net.send(POSE, { ...pose, since: this._since });
    }

    _vec(v) {
        return [Math.round(v.x * 1000) / 1000, Math.round(v.y * 1000) / 1000, Math.round(v.z * 1000) / 1000];
    }

    // ── Viewer ─────────────────────────────────────────────────

    _onPose(d) {
        const id = String(d.senderId);
        if (this._presenting) {
            // Two presenters at once: the one who started first keeps presenting.
            const mine = String(ArrivalSpace.getUser().userID);
            if (d.since > this._since || (d.since === this._since && id > mine)) return;
            this._presenting = false;
        }
        const isNew = this._remote?.userID !== id;
        if (isNew) {
            this._remote = { userID: id, name: d.senderName || "Someone", pos: new pc.Vec3(), fwd: new pc.Vec3(), avatar: new pc.Vec3() };
            this._optedOut = false;
        }
        const r = this._remote;
        r.lastAt = performance.now();
        r.pos.set(d.p[0], d.p[1], d.p[2]);
        r.fwd.set(d.f[0], d.f[1], d.f[2]);
        r.avatar.set(d.a[0], d.a[1], d.a[2]);
        r.fov = d.fov;

        if (isNew && !this._following) {
            if (this._optedOut) this._render();
            else this.follow();
        }
        if (this._following && this.keepAvatarsNear && performance.now() - this._lastHop > 2000
            && ArrivalSpace.getPlayer().getPosition().distance(r.avatar) > 8) {
            this._hopNear(r.avatar);
        }
    }

    /** Next to the presenter's avatar, and back in the presentation: a viewer who flew off would only see their
     * avatar move while their free cam stays where it is. */
    _gathered(d) {
        this._hopNear(new pc.Vec3(d.a[0], d.a[1], d.a[2]));
        if (this._remote && !this._following) this.follow();
    }

    follow() {
        const cam = ArrivalSpace.getCamera();
        // Kept for the whole presentation: following again after flying off still ends in the viewer's own mode.
        this._saved ??= { mode: ArrivalSpace.getCameraMode(), fov: cam.camera.fov };
        this._camPos.copy(cam.getPosition());
        this._camFwd.copy(cam.forward);
        this._camTaken = false;
        this._following = true;
        this._optedOut = false;
        this._render();
    }

    stopFollowing() {
        this._stopFollowing();
        this._optedOut = true;
        this._render();
    }

    _stopFollowing() {
        this._following = false;
        const cam = ArrivalSpace.getCamera();
        // Leaving the free cam restores the viewer's own field of view; staying in it doesn't.
        if (this._saved.mode !== "free" && ArrivalSpace.getCameraMode() === "free") ArrivalSpace.setCameraMode(this._saved.mode);
        else cam.camera.fov = this._saved.fov;
    }

    _follow(dt) {
        // The viewer took the camera back: flew, or switched camera mode.
        if (this._camTaken && (ArrivalSpace.getCameraMode() !== "free" || this._hasFlyInput())) {
            this._following = false;
            if (ArrivalSpace.getCameraMode() === "free") ArrivalSpace.getCamera().camera.fov = this._saved.fov;
            this._optedOut = true;
            this._render();
            return;
        }
        const r = this._remote;
        const k = 1 - Math.exp(-this.followSmoothing * dt);
        this._camPos.lerp(this._camPos, r.pos, k);
        this._camFwd.lerp(this._camFwd, r.fwd, k).normalize();
        ArrivalSpace.setFreeCamPose(this._camPos, this._camPos.clone().add(this._camFwd));
        const cam = ArrivalSpace.getCamera().camera;
        cam.fov += (r.fov - cam.fov) * k;
        this._camTaken = true;
    }

    _hasFlyInput() {
        this._freeCam ??= this.app.root.find((n) => n.script?.freeCamView)[0]?.script.freeCamView;
        return !!(this._freeCam && (this._freeCam.forwardValue || this._freeCam.sidewardValue || this._freeCam.upwardValue));
    }

    /** A spot 1.5 m from `center`, its direction fixed per user so a group spreads around it. */
    _hopNear(center) {
        let h = 0;
        for (const c of String(ArrivalSpace.getUser().userID)) h = (h * 31 + c.charCodeAt(0)) | 0;
        const angle = ((h >>> 0) % 360) * pc.math.DEG_TO_RAD;
        const pos = new pc.Vec3(center.x + Math.sin(angle) * 1.5, center.y, center.z + Math.cos(angle) * 1.5);
        ArrivalSpace.teleportPlayer(pos, { forward: { x: center.x - pos.x, y: 0, z: center.z - pos.z } });
        this._lastHop = performance.now();
    }

    _release() {
        if (this._following) this._stopFollowing();
        this._saved = null;
        this._remote = null;
        this._optedOut = false;
        this._render();
    }

    // ── UI ─────────────────────────────────────────────────────

    /** Drag the bar anywhere by its background (buttons still click), for this visit. */
    _makeDraggable() {
        this._bar.addEventListener("pointerdown", (e) => {
            if (e.target.closest("button")) return;
            e.preventDefault();
            const r = this._bar.getBoundingClientRect();
            const dx = e.clientX - r.left, dy = e.clientY - r.top;
            this._bar.setPointerCapture(e.pointerId);
            this._bar.style.cursor = "grabbing";
            const move = (ev) => this._place(ev.clientX - dx, ev.clientY - dy);
            const up = () => {
                this._bar.removeEventListener("pointermove", move);
                this._bar.style.cursor = "grab";
            };
            this._bar.addEventListener("pointermove", move);
            this._bar.addEventListener("pointerup", up, { once: true });
        });
    }

    /** Top-left corner at (x, y), kept inside the window. */
    _place(x, y) {
        this._dragged = true;
        // its own width, not what is left right of x: near an edge it moves instead of wrapping
        this._bar.style.width = "max-content";
        const r = this._bar.getBoundingClientRect();
        Object.assign(this._bar.style, {
            left: `${Math.max(0, Math.min(x, window.innerWidth - r.width))}px`,
            top: `${Math.max(0, Math.min(y, window.innerHeight - r.height))}px`,
            right: "auto", margin: "0",
        });
    }

    _render() {
        const canEdit = ArrivalSpace.canEditSpace();
        const canPresent = this.whoCanPresent === "Anyone" || canEdit;
        const btn = (act, label, primary) => `<button data-act="${act}" style="
            padding: 6px ${this._narrow ? 10 : 14}px; border-radius: 999px; border: none; cursor: pointer; font: inherit; white-space: nowrap;
            color: #fff; background: ${primary ? "#e5484d" : "rgba(255,255,255,0.14)"};">${label}</button>`;
        // the host controls: small, out of the way
        const mini = (act, label, title, user = "") => `<button data-act="${act}" data-user="${user}" title="${title}" style="
            padding: 2px 7px; border-radius: 6px; border: none; cursor: pointer; font: 500 11px 'Segoe UI', sans-serif; white-space: nowrap;
            color: rgba(255,255,255,0.85); background: rgba(255,255,255,0.1);">${label}</button>`;
        const dot = `<span style="flex:none;width:9px;height:9px;border-radius:50%;background:#e5484d;box-shadow:0 0 8px #e5484d"></span>`;
        const esc = (s) => String(s || "").replace(/[<>&"]/g, "");
        const name = esc(this._remote?.name);
        if (this._page) this._tellPage(canPresent);
        let html = "";
        if (this._presenting) {
            if (this._page) return this._show("");
            const viewers = ArrivalSpace.net.getPlayers();
            const n = viewers.length;
            html = `${dot}<span>Presenting to ${n} ${n === 1 ? "viewer" : "viewers"}</span>`
                + (canEdit ? mini("toggleViewers", this._viewersOpen ? "▴" : "▾", "Viewers: mute or remove") : "")
                + btn("gather", "Gather") + btn("stopPresenting", "Stop", true);
            if (canEdit && this._viewersOpen) {
                const rows = viewers.map((p) => `<div style="display:flex;align-items:center;gap:5px">
                    <span title="${p.micOn ? "Mic on" : "Mic off"}" style="flex:none;width:6px;height:6px;border-radius:50%;background:${p.micOn ? "#30a46c" : "rgba(255,255,255,0.25)"}"></span>
                    <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.userName)}</span>
                    ${p.micOn ? mini("mute", "Mute", "Switch their mic off", esc(p.userID)) : ""}${mini("kick", "Remove", "Remove from this space", esc(p.userID))}</div>`).join("");
                html += `<div style="flex-basis:100%;display:flex;flex-direction:column;gap:3px;max-height:30vh;overflow:auto;
                    padding:2px 10px 5px 0;font:400 12px 'Segoe UI', sans-serif">
                    ${n ? `<div style="display:flex;justify-content:flex-end">${mini("muteAll", "Mute all", "Switch every viewer's mic off")}</div>` + rows : "No viewers yet"}</div>`;
            }
        } else if (this._remote) {
            html = this._following
                ? `${dot}<span>${name} is presenting</span>` + btn("stopFollowing", "Stop following")
                : `<span>${name} is presenting</span>` + btn("follow", "Follow", true);
        } else if (canPresent && !this._page) {
            html = `<span>Presenter mode</span>` + btn("startPresenting", "Present", true);
        }
        this._show(html);
    }

    /** explore's Camera menu shows what the bar would: whether this visitor may present and to whom, who presents. */
    _tellPage(canPresent) {
        const state = {
            canPresent,
            others: ArrivalSpace.net.getPlayers().length,
            presenting: this._presenting,
            presenter: this._presenting ? null : this._remote?.name ?? null,
            following: this._following,
        };
        const key = JSON.stringify(state);
        if (key === this._stateKey) return;
        this._stateKey = key;
        this.app.fire("presenterMode:state", state, this);
    }

    _show(html) {
        // unchanged: keep the buttons, a click may be under way
        if (html === this._html) return;
        this._html = html;
        this._bar.innerHTML = html;
        this._bar.style.display = html ? "flex" : "none";
        // moved by the user and grown since (the list opened): still inside the window
        if (this._dragged && html) {
            const r = this._bar.getBoundingClientRect();
            this._place(r.left, r.top);
        }
    }
}
