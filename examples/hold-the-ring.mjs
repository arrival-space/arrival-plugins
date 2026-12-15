/**
 * Hold the Ring — king of the hill, refereed by the Space's server.
 *
 * A glowing ring stands somewhere around the vibe and jumps to a new spot every few seconds. Whoever stands in
 * it collects seconds; after a round the most seconds win, and the Space's record survives everyone leaving.
 * An editor can press N to start the next round at once.
 *
 * Two classes in one file:
 * - HoldTheRing (the browser): draws the ring, shows the scores, tells the server where the vibe stands.
 * - HoldTheRingServer (`static server = true`): runs once per Space for everyone. It moves the ring, counts
 *   seconds from the players' positions (it sees every player's position at each tick, nobody reports their own
 *   score), runs the rounds on its own clock (no host browser that can sleep or leave) and keeps the record with
 *   save() / start(saved).
 *
 * Features demonstrated:
 * - code both halves share: the defaults and inRing(), used by the server to score and by the browser to light
 *   up the ring for you at once
 * - this.players positions in tick(), setState() / this.server.onState() for what everyone sees, broadcast()
 *   for an event, send() to one player in join(), setTimeout / setInterval on the server's clock
 * - the server asks when it needs something from a browser: it has no scene, so join() asks for the vibe's position
 *   until one browser has told it (a browser that only sent it once in initialize() would miss a server class that
 *   restarts later, e.g. after the file changed)
 * - a client's message is a claim: the first origin wins; "next round" only from an editor (player.isEditor,
 *   vouched for by the realtime server)
 * - this.params: the vibe's settings, live on the server too (change the ring size while a round runs)
 * - this.server.onStatus(): what to show while the server is starting, busy or stopped
 *
 * Requires ArrivalSpace.VERSION >= 1.49.0 (this.server). docs/server-vibes.md.
 */

const DEFAULTS = { ringRadius: 2, arenaRadius: 10, roundSeconds: 60, moveSeconds: 12 };

/// Whether a position stands in the ring: 2D distance, and not far above or below it
function inRing(pos, ring, radius) {
    if (!ring) return false;
    const dx = pos.x - ring.x, dz = pos.z - ring.z;
    return dx * dx + dz * dz <= radius * radius && Math.abs(pos.y - ring.y) < 2.5;
}

export class HoldTheRing extends ArrivalScript {
    static scriptName = "holdTheRing";

    ringRadius = DEFAULTS.ringRadius;
    arenaRadius = DEFAULTS.arenaRadius;
    roundSeconds = DEFAULTS.roundSeconds;
    moveSeconds = DEFAULTS.moveSeconds;
    color = "#ffcc33";

    static properties = {
        ringRadius: { title: "Ring radius (m)", min: 0.5, max: 6, step: 0.1 },
        arenaRadius: { title: "Ring moves within (m)", min: 2, max: 50, step: 1 },
        roundSeconds: { title: "Round length (s)", min: 15, max: 600, step: 5 },
        moveSeconds: { title: "Ring moves every (s)", min: 3, max: 60, step: 1 },
        color: { title: "Ring colour" },
    };

    _ring = null;
    _material = null;
    _target = null;
    _banner = "";

    initialize() {
        this._material = ArrivalSpace.createMaterial({ diffuse: pc.Color.BLACK, useLighting: false });
        this._ring = new pc.Entity("ring");
        this._ring.addComponent("render", { meshInstances: [] });
        this._ring.enabled = false;
        this.entity.addChild(this._ring);
        this._applyLook();

        this._hud = this.createPanel({ position: "top-left", padding: 12, background: "rgba(0,0,0,.55)", style: { top: "70px", minWidth: "200px", fontSize: "14px", pointerEvents: "none" } });

        this.server.onState(() => this._render());
        this.server.onStatus(() => this._render());
        this.server.on("roundOver", ({ winner, seconds, record }) => {
            const name = winner ? this._name(winner) : null;
            this._banner = name ? `${name === "You" ? "You win" : name + " wins"} with ${seconds.toFixed(1)} s${record ? " — a new record!" : ""}` : "Nobody held the ring";
            this._render();
        });
        this.server.on("welcome", ({ record, needOrigin }) => {
            // the server has no scene: it learns where the vibe stands from a browser
            if (needOrigin) {
                const p = this.entity.getPosition();
                this.server.send("origin", { x: p.x, y: p.y, z: p.z });
            }
            if (record) this._banner = `Record here: ${record.toFixed(1)} s`;
            this._render();
        });
        this.onKeyDown("n", () => {
            if (ArrivalSpace.canEditSpace()) this.server.send("nextRound");
        });
        this._render();
    }

    onPropertyChanged(name) {
        if (name === "ringRadius" || name === "color") this._applyLook();
    }

    update(dt) {
        if (!this._target) return;
        // glide to where the server put the ring
        const pos = this._ring.getPosition();
        this._ring.setPosition(pos.lerp(pos, this._target, Math.min(1, dt * 6)));
        const me = ArrivalSpace.getPlayer()?.getPosition();
        const ring = this.server.state?.ring;
        const inside = !!me && inRing(me, ring, this.ringRadius);
        this._material.emissiveIntensity = inside ? 3 : 1;
        this._material.update();
    }

    _applyLook() {
        // a thin torus at the ring's radius, lying in the XZ plane (scaling the stock torus would thicken its tube too)
        const geometry = new pc.TorusGeometry({ ringRadius: this.ringRadius, tubeRadius: 0.06, segments: 64, sides: 10 });
        this._ring.render.meshInstances = [new pc.MeshInstance(pc.Mesh.fromGeometry(this.app.graphicsDevice, geometry), this._material)];
        this._material.emissive = new pc.Color().fromString(this.color);
        this._material.update();
    }

    _name(socketId) {
        if (socketId === ArrivalSpace.net.getNetworkId()) return "You";
        return ArrivalSpace.net.getPlayers().find((p) => p.socketId === socketId)?.userName || "Someone";
    }

    _render() {
        const status = this.server.status;
        const state = this.server.state;
        if (!status.running) {
            this._ring.enabled = false;
            this._hud.innerHTML = `<b>Hold the Ring</b><br>${status.mode === "none" ? "no server here" : status.reason || "starting…"}`;
            return;
        }
        if (state?.ring) {
            this._target = new pc.Vec3(state.ring.x, state.ring.y + 0.05, state.ring.z);
            if (!this._ring.enabled) this._ring.setPosition(this._target);
            this._ring.enabled = true;
        }
        const rows = Object.entries(state?.scores ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
            .map(([id, s]) => `<div>${this._name(id)}: ${s.toFixed(1)} s</div>`).join("");
        const left = state?.phase === "playing" ? `${Math.max(0, Math.ceil(state.endsIn))} s left` : "next round soon";
        this._hud.innerHTML = `<b>Hold the Ring</b> · ${left}${rows}${this._banner ? `<div style="margin-top:6px;opacity:.8">${this._banner}</div>` : ""}`;
    }

    destroy() {
        this.removeUI();
    }
}

export class HoldTheRingServer {
    static server = true;
    static tickRate = 5;

    start(saved) {
        this.record = saved?.record ?? 0;
        this.origin = null;
        this.newRound();
    }

    get settings() {
        return { ...DEFAULTS, ...this.params };
    }

    newRound() {
        clearTimeout(this.next);
        this.phase = "playing";
        this.endsIn = this.settings.roundSeconds;
        this.scores = {};
        this.ring = null;
        this.moveRing();
        // the ring jumps on the server's clock; a changed moveSeconds applies from the next round
        clearInterval(this.mover);
        this.mover = setInterval(() => this.moveRing(), this.settings.moveSeconds * 1000);
        this.publish();
    }

    moveRing() {
        if (!this.origin) return;
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.sqrt(Math.random()) * this.settings.arenaRadius;
        // engine math works on the server: pc.Vec3, pc.Quat, pc.math
        const spot = new pc.Vec3(Math.cos(angle), 0, Math.sin(angle)).mulScalar(distance).add(this.origin);
        this.ring = { x: spot.x, y: spot.y, z: spot.z };
    }

    join(player) {
        this.send(player.socketId, "welcome", { record: this.record, needOrigin: !this.origin });
    }

    leave(player) {
        delete this.scores[player.socketId];
    }

    message(player, type, data) {
        // what a browser sends is its claim: the first origin wins, later ones (or a changed one) are ignored
        if (type === "origin" && !this.origin && Number.isFinite(data?.x) && Number.isFinite(data?.y) && Number.isFinite(data?.z)) {
            this.origin = new pc.Vec3(data.x, data.y, data.z);
            this.moveRing();
            this.publish();
        }
        if (type === "nextRound" && player.isEditor) this.newRound();
    }

    tick(dt) {
        if (this.phase !== "playing") return;
        const radius = this.settings.ringRadius;
        // positions come from the movement stream: the server decides who stands in the ring, nobody claims it
        for (const player of this.players.values()) {
            if (inRing(player.pos, this.ring, radius)) this.scores[player.socketId] = (this.scores[player.socketId] ?? 0) + dt;
        }
        this.endsIn -= dt;
        if (this.endsIn <= 0) this.roundOver();
        this.publish();
    }

    roundOver() {
        this.phase = "over";
        clearInterval(this.mover);
        const [winner, seconds] = Object.entries(this.scores).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
        const record = seconds > this.record;
        if (record) this.record = seconds;
        this.broadcast("roundOver", { winner, seconds, record });
        this.log("round over:", winner ?? "nobody", seconds.toFixed(1), "s");
        this.next = setTimeout(() => this.newRound(), 8000);
    }

    publish() {
        this.setState({ phase: this.phase, endsIn: this.endsIn, ring: this.ring, scores: this.scores });
    }

    save() {
        return { record: this.record };
    }
}
