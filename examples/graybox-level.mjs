/**
 * Graybox Level - a walkable level of plain blocks, ramps and stairs, built from one table.
 *
 * Every piece is one line in PIECES: move, resize, add or delete lines to change the level. All pieces share one
 * grid texture laid out in world metres (a line every metre, a stronger one every 4 m), so sizes read at a glance.
 * Taken from the Space template "Shooter" (https://arrival.space/42485456_9760).
 *
 * Features demonstrated:
 * - Meshes made in code: positions, normals, UVs and indices of many boxes baked into one pc.Mesh per colour
 *   (five draw calls for the whole level instead of one per piece)
 * - A texture drawn on a canvas, repeated, with the UVs projected in metres so it lines up from piece to piece
 * - Colliders beside the drawn mesh: a box per piece, and one smooth slope for ramps and stairs
 * - The "walkable" tag, which lets a click on the ground walk the player there
 * - Colours as vibe properties, changed on the live materials
 */
const vec = (x = 0, y = 0, z = 0) => new pc.Vec3(x, y, z);

// at: [x, z] the middle of the piece on the ground, from the vibe (x east, z south)
// size: [width, height, depth] in metres. y: where its bottom is (default 0). turn: degrees around the vertical.
// shape: "box" (default), "ramp" (rises over its depth towards the north before turning) or "stairs" (the same, in steps).
// look: which colour, one of the vibe's colour properties (default "block").
const PIECES = [
    // The ground, its top at the vibe's height
    { at: [0, 0], y: -0.5, size: [24, 0.5, 24], look: "floor" },
    // A platform with a ramp from the south, stairs from the west and a parapet on two sides
    { at: [0, -5], size: [8, 2, 6] },
    { at: [0, 1], size: [3, 2, 6], shape: "ramp" },
    { at: [-5.5, -5], size: [3, 2, 3], shape: "stairs", turn: -90 },
    { at: [0, -7.8], y: 2, size: [8, 0.9, 0.4], look: "wall" },
    { at: [3.8, -5], y: 2, size: [0.4, 0.9, 5.2], look: "wall" },
    // A gate: two pillars and a beam
    { at: [6, 5], size: [0.6, 3, 0.6], look: "dark" },
    { at: [9, 5], size: [0.6, 3, 0.6], look: "dark" },
    { at: [7.5, 5], y: 3, size: [3.6, 0.5, 0.6], look: "dark" },
    // Cover
    { at: [-6, 5], size: [2.4, 1, 1.2], look: "accent" },
    { at: [-8, 2], size: [1.2, 1.2, 1.2], turn: 20 },
];

const GRID = 4; // metres one texture tile covers
const COLLIDER = 0.4; // how thick a ramp's collider is (m)

export class GrayboxLevel extends ArrivalScript {
    static scriptName = "Graybox Level";

    floor = "#777b82";
    block = "#c0c3c8";
    wall = "#959aa1";
    dark = "#4f535a";
    accent = "#e5793d";

    static properties = {
        floor: { title: "Floor" },
        block: { title: "Blocks" },
        wall: { title: "Walls" },
        dark: { title: "Pillars" },
        accent: { title: "Accent" },
    };

    initialize() {
        this._texture = this._gridTexture();
        this._materials = {};
        this._meshes = [];

        // One batch of triangles per colour
        const batches = new Map();
        for (const piece of PIECES) {
            const look = piece.look ?? "block";
            if (!batches.has(look)) batches.set(look, { p: [], n: [], uv: [], i: [] });
            this._add(batches.get(look), piece);
        }
        for (const [look, data] of batches) {
            const mesh = new pc.Mesh(this.app.graphicsDevice);
            mesh.setPositions(data.p);
            mesh.setNormals(data.n);
            mesh.setUvs(0, data.uv);
            mesh.setIndices(data.i);
            mesh.update();
            this._meshes.push(mesh);

            const material = new pc.StandardMaterial();
            material.diffuse = new pc.Color().fromString(this[look]);
            material.diffuseMap = this._texture;
            material.gloss = 0.22;
            material.update();
            this._materials[look] = material;

            const e = new pc.Entity(`Level · ${look}`);
            e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material)], castShadows: true, receiveShadows: true });
            this.entity.addChild(e);
        }
    }

    onPropertyChanged(name, value) {
        const material = this._materials[name];
        if (!material) return;
        material.diffuse = new pc.Color().fromString(value);
        material.update();
    }

    // The triangles of one piece, and its collider.
    _add(batch, { at: [x, z], y = 0, size: [w, h, d], turn = 0, shape = "box" }) {
        const centre = vec(x, y + h / 2, z), q = new pc.Quat().setFromAxisAngle(pc.Vec3.UP, turn);
        const place = (lx, ly, lz) => q.transformVector(vec(lx, ly, lz)).add(centre);
        const box = (cx, cy, cz, bw, bh, bd) => {
            const c = [];
            for (let i = 0; i < 8; i++) c.push(place(cx + (i & 1 ? bw : -bw) / 2, cy + (i & 2 ? bh : -bh) / 2, cz + (i & 4 ? bd : -bd) / 2));
            const inside = place(cx, cy, cz);
            for (const f of [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]) this._face(batch, f.map((k) => c[k]), inside);
        };
        if (shape === "box") {
            box(0, 0, 0, w, h, d);
            this._collider(centre, q, vec(w / 2, h / 2, d / 2));
            return;
        }
        if (shape === "ramp") {
            // A wedge: its foot on the south side, its top edge on the north side
            const [A, B, C, D, E, F] = [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1], [1, 1, -1], [-1, 1, -1]].map(([a, b, c]) => place((a * w) / 2, (b * h) / 2, (c * d) / 2));
            const inside = place(0, -h / 6, -d / 6);
            for (const f of [[A, B, C, D], [D, C, E, F], [A, B, E, F], [A, D, F], [B, C, E]]) this._face(batch, f, inside);
        } else {
            // Stairs: a step every ~0.2 m, each a block from the ground up
            const steps = Math.max(2, Math.round(h / 0.2)), run = d / steps;
            for (let k = 1; k <= steps; k++) {
                const top = (k * h) / steps;
                box(0, -h / 2 + top / 2, d / 2 - (k - 0.5) * run, w, top, run);
            }
        }
        // Ramps and stairs are walked on as one slope: a slab whose top runs from the foot to the top edge. A collider
        // per step would make the player hop.
        const angle = Math.atan2(h, d), slope = q.clone().mul(new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, (angle * 180) / Math.PI));
        const lift = vec(0, Math.cos(angle), Math.sin(angle)).mulScalar(-COLLIDER / 2);
        this._collider(place(lift.x, lift.y, lift.z), slope, vec(w / 2, COLLIDER / 2, Math.hypot(h, d) / 2));
    }

    // One flat face (3 or 4 corners in order around it) facing away from `inside`. The grid is projected along the
    // axis the face looks most along, in metres.
    _face(batch, corners, inside) {
        let pts = corners;
        const n = vec().cross(pts[1].clone().sub(pts[0]), pts[2].clone().sub(pts[0])).normalize();
        const mid = pts.reduce((a, p) => a.add(p), vec()).mulScalar(1 / pts.length);
        if (n.dot(mid.sub(inside)) < 0) {
            pts = [...pts].reverse();
            n.mulScalar(-1);
        }
        const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), first = batch.p.length / 3, shift = 0.5 / GRID;
        for (const p of pts) {
            batch.p.push(p.x, p.y, p.z);
            batch.n.push(n.x, n.y, n.z);
            const [u, v] = ay >= ax && ay >= az ? [p.x, p.z] : ax >= az ? [p.z, p.y] : [p.x, p.y];
            batch.uv.push(u / GRID + shift, v / GRID + shift);
        }
        batch.i.push(first, first + 1, first + 2);
        if (pts.length === 4) batch.i.push(first, first + 2, first + 3);
    }

    _collider(position, rotation, half) {
        const e = new pc.Entity("Collider");
        this.entity.addChild(e);
        e.setLocalPosition(position);
        e.setLocalRotation(rotation);
        e.tags.add("walkable");
        e.addComponent("collision", { type: "box", halfExtents: half });
        e.addComponent("rigidbody", { type: "static", friction: 0.65, restitution: 0 });
    }

    // A 4 x 4 m tile: a line every metre, a stronger one at the tile's edge.
    _gridTexture() {
        const size = 512, m = size / GRID, canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const g = canvas.getContext("2d");
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, size, size);
        for (let i = 0; i < GRID; i++) {
            const width = i === 0 ? 5 : 2;
            g.fillStyle = i === 0 ? "rgba(0,0,0,0.26)" : "rgba(0,0,0,0.13)";
            // The lines sit in the middle of a metre of texture; the UVs are shifted to put them on whole metres
            g.fillRect(i * m + m / 2 - width / 2, 0, width, size);
            g.fillRect(0, i * m + m / 2 - width / 2, size, width);
        }
        const texture = new pc.Texture(this.app.graphicsDevice, {
            name: "Graybox grid",
            width: size,
            height: size,
            format: pc.PIXELFORMAT_SRGBA8,
            mipmaps: true,
            anisotropy: 8,
            addressU: pc.ADDRESS_REPEAT,
            addressV: pc.ADDRESS_REPEAT,
        });
        texture.setSource(canvas);
        return texture;
    }

    destroy() {
        // The entities go with the vibe; what was made on the graphics device does not
        for (const mesh of this._meshes ?? []) mesh.destroy();
        for (const material of Object.values(this._materials ?? {})) material.destroy();
        this._texture?.destroy();
    }
}
