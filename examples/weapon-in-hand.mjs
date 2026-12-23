/**
 * Weapon in Hand - every avatar holds a pistol with both hands and aims it where its player looks.
 *
 * The platform animates the avatars (walking, running, strafing). After that, each frame, this vibe turns the chest
 * onto the aim, puts the weapon in front of the shoulders and bends both arms to it. C crouches. Works in first and
 * third person, and shows the other players' aim too.
 * Taken from the Space template "Shooter" (https://arrival.space/42485456_9760), which adds a rifle and reloading.
 *
 * Features demonstrated:
 * - Posing an avatar's bones on top of its animation: this.onCameraPlaced() runs once the animation and the camera are
 *   done; a bone the animation did not write this frame starts again from the pose it had, or turns would pile up
 * - Two-bone reach (inverse kinematics): shoulder and elbow turned so that the hand lands on a point
 * - An object parented to the RightHand bone, its size in metres whatever the skeleton's own scale
 * - ArrivalSpace.setAvatarFacing("view"): in third person the avatar faces the view and strafes
 * - ArrivalSpace.setAvatarStance("crouch", avatar): the crouched animations. Needs the Space setting "Avatar Locomotion";
 *   speed and view height are the vibe's own. It is not sent to others: who crouches goes along with the aim
 * - ArrivalSpace.net: each player's pitch and stance, four times a second, eased in between
 * - ArrivalSpace.on("range:shot"): kicks with every shot of "Target Range" (examples/target-range.mjs) and gives it
 *   the muzzle's position
 *
 * For avatars with the usual humanoid bone names (Hips, Spine, RightArm, RightForeArm, RightHand, ...); others are left alone.
 * Requires ArrivalSpace.VERSION >= 1.50.0 (setAvatarStance).
 */
const vec = (x = 0, y = 0, z = 0) => new pc.Vec3(x, y, z);
const DEG = 180 / Math.PI;
const NET = "WeaponInHand:aim";
const CROUCH = { speed: 0.5, view: 0.5 }; // share of the walking speed, metres the view sinks
const CARRY = [0.03, -0.07, 0.44]; // the weapon from between the shoulders, metres [right, up, forward along the aim]
const EYE = [0.05, -0.22, -0.06]; // first person: "between the shoulders" from the camera, metres [right, up, forward]
const SUPPORT = [-0.05, -0.11, 0.07]; // where the left hand goes, in the weapon's space
const CHEST = { twist: 75, tilt: 0.3 }; // the chest turns by up to this many degrees, and leans by this share of the pitch

const yawOf = (v) => Math.atan2(v.x, v.z) * DEG;
const between = (a, b) => ((a - b + 540) % 360) - 180; // the shortest way from angle b to a, degrees
const around = (axis, degrees) => new pc.Quat().setFromAxisAngle(axis, degrees);
// The rotation that turns direction a onto b
const onto = (a, b) => {
    const axis = vec().cross(a, b), angle = Math.atan2(axis.length(), a.dot(b));
    return axis.lengthSq() < 1e-12 ? new pc.Quat() : around(axis.normalize(), angle * DEG);
};

// Two-bone reach: turns upper and lower so that end lands on `to`, the middle joint bending towards `pole`.
function reach(upper, lower, end, to, pole) {
    const top = upper.getPosition().clone(), a = top.distance(lower.getPosition()), b = lower.getPosition().distance(end.getPosition());
    const line = to.clone().sub(top), c = pc.math.clamp(line.length(), 0.05, (a + b) * 0.999);
    line.normalize();
    const along = (a * a - b * b + c * c) / (2 * c), out = Math.sqrt(Math.max(0, a * a - along * along));
    const side = pole.clone().sub(line.clone().mulScalar(pole.dot(line))).normalize();
    const joint = top.clone().add(line.clone().mulScalar(along)).add(side.mulScalar(out));
    upper.setRotation(onto(lower.getPosition().clone().sub(top), joint.sub(top)).mul(upper.getRotation()));
    lower.setRotation(onto(end.getPosition().clone().sub(lower.getPosition()), to.clone().sub(lower.getPosition())).mul(lower.getRotation()));
}

// The skeleton's rest pose (local rotations by bone name), from the skin's bind matrices.
function restPose(avatar) {
    const world = new Map(), local = new Map();
    for (const render of avatar.findComponents("render")) {
        for (const { skinInstance } of render.meshInstances) {
            skinInstance?.skin.boneNames.forEach((name, i) => world.has(name) || world.set(name, skinInstance.skin.inverseBindPose[i].clone().invert()));
        }
    }
    for (const [name, m] of world) {
        const parent = world.get(avatar.findByName(name)?.parent?.name);
        if (parent) local.set(name, new pc.Quat().setFromMat4(parent.clone().invert().mul(m)));
    }
    return local;
}

export class WeaponInHand extends ArrivalScript {
    static scriptName = "Weapon in Hand";

    weaponSize = 1.1;
    weaponColor = "#2c2f35";
    kick = 7;
    // Where the weapon sits in the right hand: metres and degrees in the hand bone's space.
    gripPosition = { x: 0.005, y: 0.065, z: 0.01 };
    gripRotation = { x: 108, y: 75, z: 20 };

    static properties = {
        weaponSize: { title: "Weapon size", min: 0.5, max: 3, step: 0.05 },
        weaponColor: { title: "Weapon colour" },
        kick: { title: "Kick per shot (degrees)", min: 0, max: 30, step: 1 },
        gripPosition: { title: "Grip position" },
        gripRotation: { title: "Grip rotation" },
    };

    initialize() {
        this._holders = new Map(); // "me" or a player's connection id -> the bones and weapon of that avatar
        this._said = new Map(); // what each other player last sent: { pitch, low }
        this._low = false;
        this._pitch = this._tell = this._dt = 0;
        this._body = this._material(this.weaponColor);
        this._sight = this._material("#ff7a2f");

        this.onKeyDown("c", () => this._crouch(!this._low));
        this._offs = [
            ArrivalSpace.net.on(NET, (m, sender) => this._said.set(sender.socketId, m)),
            ArrivalSpace.net.onPlayerLeave((p) => this._said.delete(p.socketId)),
        ];
        this._onShot = ArrivalSpace.on("range:shot", (shot) => {
            const me = this._holders.get("me");
            if (!me) return;
            shot.from = me.muzzle.getPosition().clone();
            me.kick = Math.min(this.kick * 2.5, me.kick + this.kick);
        });
        this.onCameraPlaced((camera) => this._poseAll(camera));
        this._cancelLoad = ArrivalSpace.onSpaceLoaded(() => {
            ArrivalSpace.setAvatarFacing("view");
            this._ready = true;
        });
    }

    onPropertyChanged(name, value) {
        if (name === "weaponColor") {
            this._body.diffuse = new pc.Color().fromString(value);
            this._body.update();
        } else for (const h of this._holders.values()) this._grip(h);
    }

    _crouch(low) {
        if (!this._ready) return;
        this._low = low;
        ArrivalSpace.setPlayerSpeed(low ? CROUCH.speed : undefined); // undefined: the Space's own speed
        ArrivalSpace.setCameraTargetHeightOffset(low ? -CROUCH.view : 0);
        this._tell = 0;
    }

    update(dt) {
        this._dt = dt;
        if ((this._tell -= dt) > 0 || !this._ready) return;
        this._tell = 0.25;
        if (ArrivalSpace.net.getPlayers().length) ArrivalSpace.net.send(NET, { pitch: Math.round(this._pitch), low: this._low });
    }

    _poseAll(camera) {
        if (!this._ready || ArrivalSpace.isEditingSpace()) return;
        this._pitch = Math.asin(pc.math.clamp(camera.forward.y, -1, 1)) * DEG;
        const seen = new Set(["me"]);
        this._pose("me", ArrivalSpace.getPlayerMesh(), { pitch: this._pitch, low: this._low, camera });
        for (const p of ArrivalSpace.net.getPlayers()) {
            seen.add(p.socketId);
            const said = this._said.get(p.socketId);
            if (said) this._pose(p.socketId, p.entity?.findByName("ReadyPlayerMe") ?? p.entity, said);
        }
        for (const [key, h] of this._holders) if (!seen.has(key)) this._drop(key, h);
    }

    // The bones and the weapon of an avatar, made again when the player changes avatar. null without the usual bones.
    _holder(key, avatar) {
        let h = this._holders.get(key);
        if (h?.avatar === avatar && h.weapon.parent) return h;
        if (h) this._drop(key, h);
        const names = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "RightArm", "RightForeArm", "RightHand", "LeftArm", "LeftForeArm", "LeftHand"];
        const b = Object.fromEntries(names.map((name) => [name, avatar.findByName(name)]));
        if (names.some((name) => !b[name])) return null;

        h = { avatar, b, bones: Object.values(b), wrote: new Map(), rest: restPose(avatar), pitch: 0, kick: 0 };
        h.weapon = new pc.Entity("Weapon");
        b.RightHand.addChild(h.weapon);
        const box = (material, position, scale) => {
            const e = new pc.Entity("Part");
            h.weapon.addChild(e);
            e.setLocalPosition(...position);
            e.setLocalScale(...scale);
            e.addComponent("render", { type: "box", material, castShadows: true });
            return e;
        };
        // It points along -Z, the grip around its origin: slide, frame, front sight, grip
        box(this._body, [0, 0.112, -0.1], [0.034, 0.045, 0.19]);
        box(this._body, [0, 0.08, -0.08], [0.03, 0.03, 0.13]);
        box(this._sight, [0, 0.139, -0.18], [0.006, 0.01, 0.012]);
        box(this._body, [0, 0.02, -0.035], [0.036, 0.12, 0.05]).setLocalEulerAngles(-14, 0, 0);
        h.support = new pc.Entity("Support");
        h.muzzle = new pc.Entity("Muzzle");
        h.weapon.addChild(h.support);
        h.weapon.addChild(h.muzzle);
        h.support.setLocalPosition(SUPPORT[0], SUPPORT[1] + 0.1, SUPPORT[2] - 0.07);
        h.muzzle.setLocalPosition(0, 0.112, -0.2);
        this._holders.set(key, h);
        this._grip(h);
        return h;
    }

    _grip(h) {
        const p = this.gripPosition, r = this.gripRotation, size = this.weaponSize / h.b.RightHand.getWorldTransform().getScale().x;
        h.weapon.setLocalPosition(p.x, p.y, p.z);
        h.weapon.setLocalEulerAngles(r.x, r.y, r.z);
        h.weapon.setLocalScale(size, size, size);
    }

    // One avatar, after its animation. camera: only for the visitor's own, whose aim follows the view at once.
    _pose(key, avatar, { pitch, low, camera }) {
        const h = avatar && this._holder(key, avatar);
        if (!h) return;
        const { b } = h, first = camera && ArrivalSpace.getCameraMode() !== "third";
        ArrivalSpace.setAvatarStance(low ? "crouch" : null, avatar);
        h.pitch = camera ? pitch : h.pitch + (pitch - h.pitch) * Math.min(1, this._dt * 12);
        h.kick *= Math.exp(-this._dt * 9);

        // Where the animation did not write a bone this frame, it still holds last frame's result: back to what the animation gave.
        for (const bone of h.bones) {
            const w = h.wrote.get(bone);
            if (w && bone.getLocalRotation().equals(w.after)) bone.setLocalRotation(w.before);
            h.wrote.set(bone, { before: bone.getLocalRotation().clone() });
        }

        // The aim: level direction from the avatar (it faces +Z) or the view, tilted by the pitch and the kick
        const flat = avatar.getRotation().transformVector(vec(0, 0, 1));
        flat.y = 0;
        flat.normalize();
        if (camera) {
            const view = vec(camera.forward.x, 0, camera.forward.z).normalize();
            if (view.dot(flat) > 0.5) flat.copy(view); // not while the avatar is still turning round
        }
        const tilt = (h.pitch + h.kick) / DEG;
        const dir = flat.clone().mulScalar(Math.cos(tilt)).add(vec(0, Math.sin(tilt), 0));
        const right = vec().cross(dir, pc.Vec3.UP).normalize(), up = vec().cross(right, dir);

        // Chest: what it is off the aim, shared by the three spine bones; what is more than it can twist turns the hips
        const chest = () => yawOf(vec().cross(pc.Vec3.UP, b.RightArm.getPosition().clone().sub(b.LeftArm.getPosition())));
        const off = between(yawOf(flat), chest()), twist = pc.math.clamp(off, -CHEST.twist, CHEST.twist);
        if (off !== twist) b.Hips.setRotation(around(pc.Vec3.UP, off - twist).mul(b.Hips.getRotation()));
        const turn = around(pc.Vec3.UP, twist / 3).mul(around(right, (h.pitch * CHEST.tilt) / 3));
        for (const bone of [b.Spine, b.Spine1, b.Spine2]) bone.setRotation(turn.clone().mul(bone.getRotation()));

        // Head: up and down with the aim
        if (!first) {
            const nod = around(right, pc.math.clamp(h.pitch * (0.8 - CHEST.tilt), -35, 45) / 2);
            for (const bone of [b.Neck, b.Head]) bone.setRotation(nod.clone().mul(bone.getRotation()));
        }

        // The weapon along the aim, the right hand on its grip, the left hand below it
        const at = (origin, [x, y, z]) => origin.add(right.clone().mulScalar(x)).add(up.clone().mulScalar(y)).add(dir.clone().mulScalar(z));
        const shoulders = first ? at(camera.getPosition().clone(), EYE) : vec().lerp(b.LeftArm.getPosition(), b.RightArm.getPosition(), 0.5);
        const grip = at(shoulders, CARRY);
        const aim = new pc.Quat().setFromMat4(new pc.Mat4().setLookAt(pc.Vec3.ZERO, dir, pc.Vec3.UP));
        const hand = aim.mul(h.weapon.getLocalRotation().clone().invert());
        const relax = (...arm) => arm.forEach((bone) => h.rest.has(bone.name) && bone.setLocalRotation(h.rest.get(bone.name)));

        relax(b.RightArm, b.RightForeArm);
        b.RightHand.setRotation(hand);
        const wrist = grip.sub(h.weapon.getPosition().clone().sub(b.RightHand.getPosition()));
        reach(b.RightArm, b.RightForeArm, b.RightHand, wrist, right.clone().mulScalar(0.55).sub(up).sub(dir.clone().mulScalar(0.2)));
        b.RightHand.setRotation(hand);
        relax(b.LeftArm, b.LeftForeArm);
        reach(b.LeftArm, b.LeftForeArm, b.LeftHand, h.support.getPosition().clone(), right.clone().mulScalar(-0.7).sub(up));

        for (const bone of h.bones) h.wrote.get(bone).after = bone.getLocalRotation().clone();
    }

    // An avatar without the weapon again: its bones as the animation gave them.
    _drop(key, h) {
        this._holders.delete(key);
        h.weapon.destroy();
        if (!h.avatar.parent) return;
        ArrivalSpace.setAvatarStance(null, h.avatar);
        for (const [bone, w] of h.wrote) if (bone.parent) bone.setLocalRotation(w.before);
    }

    _material(hex) {
        const m = new pc.StandardMaterial();
        m.diffuse = new pc.Color().fromString(hex);
        m.useMetalness = true;
        m.metalness = 0.4;
        m.gloss = 0.5;
        m.update();
        return m;
    }

    destroy() {
        this._cancelLoad?.();
        for (const off of this._offs ?? []) off();
        this._onShot?.off();
        for (const [key, h] of this._holders ?? []) this._drop(key, h);
        ArrivalSpace.setAvatarFacing("movement");
        ArrivalSpace.setPlayerSpeed(undefined);
        ArrivalSpace.setCameraTargetHeightOffset(0);
        this._body?.destroy();
        this._sight?.destroy();
    }
}
