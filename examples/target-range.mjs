/**
 * Target Range - shoot at targets that fall over and stand up again, with a crosshair and a score.
 *
 * Click to capture the mouse, then click to fire at what the crosshair is on. On a phone, tap. Every target is one
 * line in TARGETS. Everyone in the Space sees each other's shots; targets and score are each visitor's own.
 * Taken from the Space template "Shooter" (https://arrival.space/42485456_9760).
 *
 * Features demonstrated:
 * - Aiming with the view in first and third person: the ray goes through the middle of the screen, but starts level
 *   with the player's chest, so nothing between the camera and the avatar is hit
 * - ArrivalSpace.raycastPhysics() for walls (colliders), and a ray-against-disc test for the targets, which need none
 * - Mouse capture (pointer lock) and touch taps told apart from drags; no shots while the Space is edited
 * - disableClickToWalk(), so a click fires instead of walking the player there
 * - Shots as one-shot messages: ArrivalSpace.net.send() / net.on()
 * - ArrivalSpace.fire("range:shot", ...) tells other vibes in the Space: "Weapon in Hand"
 *   (examples/weapon-in-hand.mjs) kicks on it, and answers where its muzzle is
 */
const vec = (x = 0, y = 0, z = 0) => new pc.Vec3(x, y, z);

// at: [x, y, z] where its foot stands, from the vibe; it faces south (+Z). rail: slides this many metres to and fro.
const TARGETS = [
    { at: [-4, 0, 0] },
    { at: [-1.5, 0, -3] },
    { at: [2, 0, -1] },
    { at: [0, 0, -6], rail: 6, speed: 1.5 },
];
const PLATE = { radius: 0.32, height: 1.35, bull: 0.3 }; // bull: the share of the radius that counts as a bullseye
const FALL = { angle: 84, time: 0.24, rise: 0.45 }; // degrees it tips back, seconds to fall, seconds to stand up
const RANGE = 120; // metres a shot flies
const NET = "TargetRange:shot";

export class TargetRange extends ArrivalScript {
    static scriptName = "Target Range";

    pointsPerHit = 10;
    pointsPerBullseye = 25;
    secondsDown = 3;
    shotsPerSecond = 6;
    sound = true;

    static properties = {
        pointsPerHit: { title: "Points per hit", min: 0, max: 100, step: 1 },
        pointsPerBullseye: { title: "Points per bullseye", min: 0, max: 200, step: 1 },
        secondsDown: { title: "Seconds a target stays down", min: 0.5, max: 20, step: 0.5 },
        shotsPerSecond: { title: "Shots per second", min: 1, max: 15, step: 1 },
        sound: { title: "Sound effects" },
    };

    initialize() {
        this._time = this._cooldown = this._score = this._hits = this._shots = 0;
        this._tracers = [];
        this._mats = {
            face: this._material("#f3f2ef"),
            ring: this._material("#e0482e"),
            metal: this._material("#60646c"),
            tracer: this._material("#000000", "#ffd9a0"),
        };
        this._targets = TARGETS.map((t, i) => this._build(t, i));

        this._hud = this.createUI("div", {
            className: "tr-hud",
            interactive: false,
            innerHTML: `<style>
.tr-hud{position:absolute;inset:0;pointer-events:none;color:#fff;font:600 13px/1.3 system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.5)}
.tr-cross{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-8px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.3)}
.tr-score{position:absolute;left:0;right:0;top:calc(var(--safe-top,0px) + 18px)}
.tr-score b{display:block;font-size:34px;line-height:1}
.tr-pop{position:absolute;left:calc(50% + 20px);top:calc(50% - 26px);font-size:15px;opacity:0}
.tr-pop.tr-go{animation:tr-pop .8s ease-out}
@keyframes tr-pop{0%{opacity:1}100%{opacity:0;transform:translateY(-34px)}}
</style><div class="tr-cross"></div><div class="tr-pop"></div><div class="tr-score"><b>0</b><span>${this.isMobile ? "Tap" : "Click"} to shoot the targets</span></div>`,
        });

        // capture: before the app's own handlers. One AbortController takes all of these listeners off again.
        this._input = new AbortController();
        const opts = { capture: true, signal: this._input.signal }, canvas = this.app.graphicsDevice.canvas;
        window.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || e.target !== canvas || !this._ready || ArrivalSpace.isEditingSpace()) return;
            if (document.pointerLockElement === canvas) this._asked = true;
            else if (e.pointerType === "mouse") canvas.requestPointerLock();
            else this._tap = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
        }, opts);
        window.addEventListener("pointerup", (e) => {
            const t = this._tap;
            if (t?.id !== e.pointerId) return;
            this._tap = null;
            // A finger that moved or stayed was looking around
            if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 8 && performance.now() - t.time < 440) this._asked = true;
        }, opts);

        this._offShot = ArrivalSpace.net.on(NET, (m) => {
            this._tracer(vec(...m.from), vec(...m.to));
            this._play("sfx:shoot", { position: vec(...m.from), positional: true, volume: 0.35, refDistance: 3, maxDistance: 60 });
        });
        // The shot leaves once the camera stands where this frame is drawn from
        this.onCameraPlaced((camera) => {
            const asked = this._asked;
            this._asked = false;
            if (asked && this._cooldown <= 0 && !ArrivalSpace.isEditingSpace()) this._fire(camera);
        });
        this._cancelLoad = ArrivalSpace.onSpaceLoaded(() => {
            this._restoreWalk = ArrivalSpace.disableClickToWalk();
            this._ready = true;
        });
    }

    _fire(camera) {
        this._cooldown = 1 / this.shotsPerSecond;
        this._shots++;
        const eye = camera.getPosition().clone(), view = camera.forward.clone(), player = ArrivalSpace.getPlayer().getPosition();
        const chest = vec(player.x, player.y + 1.25, player.z);
        const start = eye.clone().add(view.clone().mulScalar(Math.max(0.05, chest.clone().sub(eye).dot(view))));
        const wall = ArrivalSpace.raycastPhysics(start, view, RANGE);
        const hit = this._trace(start, view, wall ? wall.distance : RANGE);
        const to = hit?.point ?? wall?.point.clone() ?? start.clone().add(view.clone().mulScalar(RANGE));

        // Another vibe may hold the weapon: it fills in `from` with where its muzzle is
        const shot = { from: chest, to };
        ArrivalSpace.fire("range:shot", shot);
        this._tracer(shot.from, to);
        this._play("sfx:shoot", { positional: false, volume: 0.45 });
        const { from } = shot;
        if (ArrivalSpace.net.getPlayers().length) ArrivalSpace.net.send(NET, { from: [from.x, from.y, from.z], to: [to.x, to.y, to.z] });

        if (hit) {
            const points = hit.bull ? this.pointsPerBullseye : this.pointsPerHit;
            Object.assign(hit.target, { state: "falling", time: 0 });
            this._hits++;
            this._score += points;
            this._play(hit.bull ? "sfx:ding" : "sfx:hit", { positional: false, volume: 0.6 });
            const pop = this._hud.querySelector(".tr-pop");
            pop.textContent = hit.bull ? `+${points} BULLSEYE` : `+${points}`;
            pop.classList.remove("tr-go");
            void pop.offsetWidth; // starts the animation again
            pop.classList.add("tr-go");
        }
        this._hud.querySelector(".tr-score b").textContent = this._score;
        this._hud.querySelector(".tr-score span").textContent = `${this._hits} hits · ${Math.round((100 * this._hits) / this._shots)}% accuracy`;
    }

    // The nearest standing plate the ray meets within max metres: where it crosses the plate's plane, inside its radius.
    _trace(start, dir, max) {
        let best = null;
        for (const target of this._targets) {
            if (target.state !== "up") continue;
            const c = target.plate.getPosition(), n = target.plate.forward.clone().mulScalar(-1), facing = dir.dot(n);
            if (Math.abs(facing) < 1e-4) continue;
            const t = c.clone().sub(start).dot(n) / facing;
            if (t < 0 || t > max || (best && t >= best.t)) continue;
            const point = start.clone().add(dir.clone().mulScalar(t)), off = point.distance(c);
            // facing < 0: from the front, where the bullseye is painted
            if (off <= PLATE.radius) best = { t, point, target, bull: facing < 0 && off <= PLATE.radius * PLATE.bull };
        }
        return best;
    }

    update(dt) {
        this._time += dt;
        this._cooldown -= dt;
        for (const o of this._targets) {
            if (o.rail) o.carriage.setLocalPosition((o.rail / 2) * Math.sin((this._time * o.speed * 2) / o.rail), 0, 0);
            if (o.state === "up") continue;
            o.time += dt;
            let angle = FALL.angle;
            if (o.state === "falling") {
                const k = Math.min(1, o.time / FALL.time);
                angle *= 1 - (1 - k) ** 3;
                if (k >= 1) Object.assign(o, { state: "down", time: 0 });
            } else if (o.state === "down") {
                if (o.time >= this.secondsDown) Object.assign(o, { state: "rising", time: 0 });
            } else {
                const k = Math.min(1, o.time / FALL.rise);
                angle *= 1 - k * k * (3 - 2 * k);
                if (k >= 1) o.state = "up";
            }
            o.hinge.setLocalEulerAngles(-angle, 0, 0);
        }
        for (const o of this._tracers) if (o.enabled && (o.life -= dt) <= 0) o.enabled = false;
    }

    // A streak from the weapon to where the shot landed, for a moment. Twelve boxes are used in turn.
    _tracer(from, to) {
        this._nextTracer = ((this._nextTracer ?? -1) + 1) % 12;
        const e = (this._tracers[this._nextTracer] ??= this._part(this.entity, "Tracer", "box", this._mats.tracer, [0, 0, 0], [1, 1, 1]));
        e.enabled = true;
        e.life = 0.06;
        e.setPosition(vec().lerp(from, to, 0.5));
        e.lookAt(to);
        e.setLocalScale(0.02, 0.02, from.distance(to));
    }

    // A plate on a post, on a hinge at its foot. A cylinder's axis is Y: turned 90° about X, its round face looks south.
    _build({ at, rail = 0, speed = 1 }, i) {
        const m = this._mats, R = PLATE.radius, H = PLATE.height, group = (parent, name, x = 0, y = 0, z = 0) => {
            const e = new pc.Entity(name);
            parent.addChild(e);
            e.setLocalPosition(x, y, z);
            return e;
        };
        const base = group(this.entity, `Target ${i + 1}`, ...at), carriage = group(base, "Carriage");
        if (rail) this._part(base, "Rail", "box", m.metal, [0, 0.03, 0], [rail + 0.5, 0.06, 0.14]);
        this._part(carriage, "Foot", "box", m.metal, [0, 0.08, 0], [0.42, 0.16, 0.3]);
        const hinge = group(carriage, "Hinge", 0, 0.16, 0), plate = group(hinge, "Plate", 0, H - 0.16, 0);
        this._part(hinge, "Post", "box", m.metal, [0, (H - 0.16) / 2, -0.03], [0.05, H - 0.16, 0.04]);
        const disc = (material, across, z) => this._part(plate, "Disc", "cylinder", material, [0, 0, z], [across, 0.02, across]).setLocalEulerAngles(90, 0, 0);
        disc(m.face, 2 * R, 0);
        disc(m.ring, 2 * R * 0.78, 0.002);
        disc(m.face, 2 * R * 0.56, 0.004);
        disc(m.ring, 2 * R * PLATE.bull, 0.006);
        return { carriage, hinge, plate, rail, speed, state: "up", time: 0 };
    }

    _part(parent, name, type, material, position, scale) {
        const e = new pc.Entity(name);
        parent.addChild(e);
        e.setLocalPosition(...position);
        e.setLocalScale(...scale);
        e.addComponent("render", { type, material, castShadows: true });
        return e;
    }

    _material(diffuse, emissive) {
        const m = new pc.StandardMaterial();
        m.diffuse = new pc.Color().fromString(diffuse);
        if (emissive) m.emissive = new pc.Color().fromString(emissive);
        m.gloss = 0.3;
        m.update();
        return m;
    }

    _play(url, options) {
        if (this.sound) ArrivalSpace.playSound(url, options);
    }

    destroy() {
        this._input?.abort();
        this._cancelLoad?.();
        this._restoreWalk?.();
        this._offShot?.();
        for (const m of Object.values(this._mats ?? {})) m.destroy();
    }
}
