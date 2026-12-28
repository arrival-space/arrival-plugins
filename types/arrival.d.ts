/**
 * TypeScript definitions for Arrival.Space Plugin Development
 * 
 * These types provide IDE support (autocomplete, error checking) when developing plugins.
 * 
 * Usage in VS Code:
 * Add this to the top of your .mjs file for type hints:
 * /// <reference path="./types/arrival.d.ts" />
 */

// PlayCanvas types (subset used by plugins)
declare namespace pc {
    class Vec3 {
        x: number;
        y: number;
        z: number;
        constructor(x?: number, y?: number, z?: number);
        set(x: number, y: number, z: number): Vec3;
        copy(src: Vec3): Vec3;
        clone(): Vec3;
        add(rhs: Vec3): Vec3;
        sub(rhs: Vec3): Vec3;
        scale(scalar: number): Vec3;
        normalize(): Vec3;
        length(): number;
        distance(rhs: Vec3): number;
    }

    class Quat {
        x: number;
        y: number;
        z: number;
        w: number;
        constructor(x?: number, y?: number, z?: number, w?: number);
        set(x: number, y: number, z: number, w: number): Quat;
        copy(src: Quat): Quat;
        clone(): Quat;
        setFromEulerAngles(x: number, y: number, z: number): Quat;
        normalize(): Quat;
    }

    class Color {
        r: number;
        g: number;
        b: number;
        a: number;
        constructor(r?: number, g?: number, b?: number, a?: number);
        set(r: number, g: number, b: number, a?: number): Color;
    }

    class Entity {
        constructor(name?: string);
        name: string;
        enabled: boolean;
        parent: Entity | null;
        children: Entity[];
        tags: any;
        
        // Transform
        getPosition(): Vec3;
        setPosition(x: number, y: number, z: number): void;
        getLocalPosition(): Vec3;
        setLocalPosition(x: number, y: number, z: number): void;
        getEulerAngles(): Vec3;
        setEulerAngles(x: number, y: number, z: number): void;
        getRotation(): Quat;
        setRotation(x: number | Quat, y?: number, z?: number, w?: number): void;
        getLocalRotation(): Quat;
        setLocalRotation(x: number | Quat, y?: number, z?: number, w?: number): void;
        getLocalEulerAngles(): Vec3;
        setLocalEulerAngles(x: number, y: number, z: number): void;
        getLocalScale(): Vec3;
        setLocalScale(x: number, y: number, z: number): void;
        
        // Rotation helpers
        rotate(x: number, y: number, z: number): void;
        rotateLocal(x: number, y: number, z: number): void;
        lookAt(target: Vec3): void;
        
        // Hierarchy
        addChild(entity: Entity): void;
        removeChild(entity: Entity): void;
        findByName(name: string): Entity | null;
        findByTag(tag: string): Entity[];
        
        // Components
        addComponent(type: string, data?: any): any;
        removeComponent(type: string): void;
        
        // Lifecycle
        destroy(): void;
        
        // Components (when added)
        render?: any;
        collision?: any;
        rigidbody?: any;
        sound?: any;
        script?: any;
        light?: any;
    }

    class Application {
        root: Entity;
        assets: any;
        graphicsDevice: any;
        scene: any;
    }

    class Script {
        app: Application;
        entity: Entity;
        enabled: boolean;
        
        initialize?(): void;
        update?(dt: number): void;
        postUpdate?(dt: number): void;
        
        on(event: string, callback: Function): void;
        off(event: string, callback: Function): void;
        once(event: string, callback: Function): void;
        fire(event: string, ...args: any[]): void;
    }

    class StandardMaterial {
        diffuse: Color;
        emissive: Color;
        emissiveIntensity: number;
        opacity: number;
        metalness: number;
        gloss: number;
        diffuseMap: any;
        normalMap: any;
        emissiveMap: any;
        cull: number;
        blendType: number;
        useLighting: boolean;
        update(): void;
    }

    class Texture {
        width: number;
        height: number;
        mipmaps: boolean;
        anisotropy: number;
        addressU: number;
        addressV: number;
    }

    class Asset {
        id: number;
        name: string;
        type: string;
        resource: any;
    }

    class SoundSlot {
        play(): void;
        stop(): void;
        pause(): void;
        resume(): void;
        once(event: string, callback: Function): void;
    }
}

// =============================================================================
// ATTRIBUTE SYSTEM
// =============================================================================

/**
 * Options for defining an attribute
 */
interface AttributeOptions {
    /** Display name in editor (defaults to property name) */
    title?: string;
    /** Minimum value (for numbers/vec3) */
    min?: number;
    /** Maximum value (for numbers/vec3) */
    max?: number;
    /** Step increment (for numbers/vec3) */
    step?: number;
    /** Show in editor UI (default: true, auto-false if property starts with _) */
    ui?: boolean;
    /** UI grouping/section name */
    group?: string;
    /** UI editor hint (for example: 'asset' for upload-backed string fields) */
    editor?: string;
    /** Optional file picker accept map for asset-backed string fields */
    acceptedFiles?: Record<string, string[]>;
    /** Render as a growable list (only needed when the default isn't already an array) */
    array?: boolean;
    /** Row editor for a list that starts empty */
    itemType?: 'vec3' | 'color' | 'number' | 'boolean' | 'asset' | 'entity' | 'string';
    /** Maximum number of rows in a list */
    maxItems?: number;
    /** Optional editor placeholder */
    placeholder?: string;
    /** Text area instead of a single-line text field */
    multiline?: boolean;
    /** Another parameter's name ('!name' for its opposite): the field is greyed out while it is off */
    enabledBy?: string;
    /** Another parameter's name ('!name' for its opposite): the field is hidden while it is off */
    visibleBy?: string;
    /** Enable network synchronization with automatic late-joiner sync (default: false) */
    sync?: boolean;
    /** Who can modify synced values: 'any' | 'owner' | 'self' (default: 'any') */
    authority?: 'any' | 'owner' | 'self';
    /** Min ms between network updates (default: 100) */
    throttle?: number;
    /** Method name called when value changes */
    onChange?: string;
}

/**
 * Define a plugin attribute with optional UI and sync settings.
 * 
 * @param defaultValue - The default value for this attribute
 * @param options - Attribute options
 * @returns Attribute wrapper (processed during plugin initialization)
 * 
 * @example
 * // Local UI property
 * volume = attribute(0.5, { title: 'Volume', min: 0, max: 1 });
 * 
 * @example
 * // Synced property (late joiners automatically get current value)
 * score = attribute(0, { title: 'Score', sync: true });
 * 
 * @example
 * // Owner-only synced property
 * gameActive = attribute(false, { sync: true, authority: 'owner' });
 * 
 * @example
 * // Per-player synced state (each player has their own copy)
 * isReady = attribute(false, { sync: true, authority: 'self' });
 */
declare function attribute<T>(defaultValue: T, options?: AttributeOptions): T;

// =============================================================================
// ARRIVAL SCRIPT BASE CLASS
// =============================================================================

/**
 * Base class for Arrival.Space plugins.
 * Extend this class to create your plugin.
 */
/**
 * Context passed to {@link ArrivalScript.onInstall}.
 */
/**
 * The event handed to `onEntityClick` handlers and to `onEntityHover`'s `enter`.
 *
 * `stopPropagation()` claims the interaction. Without it the click or hover ALSO reaches
 * whatever is behind your mesh: a plugin mesh has no collider, so the platform's other,
 * raycast-based interaction system cannot see it at all - an NPC gets clicked through it,
 * highlights through it, and the player walks to where you clicked. For a click it also
 * stops the event reaching this entity's ancestors; for hover it does not, because
 * `enter`/`leave` are a pair and must stay balanced.
 */
interface PointerClaimEvent {
    stopPropagation(): void;
    [key: string]: any;
}

interface ArrivalScriptInstallContext {
    /** Always `true` for the first-install trigger (reserved for future triggers). */
    isFirstInstall: boolean;
    /** The placed entity's id. */
    entityId: string;
    /** The current space/room id. */
    spaceId: string;
}

/** A 3D vector accepted by many helpers: a `pc.Vec3`, a plain `{x, y, z}`, or an `[x, y, z]` tuple. */
type ArrivalVec3Like = pc.Vec3 | { x: number; y: number; z: number } | [number, number, number];

declare class ArrivalScript extends pc.Script {
    /** Current space/room */
    readonly space: any;
    
    /** World position (get/set) */
    position: pc.Vec3;
    
    /** Local position (get/set) */
    localPosition: pc.Vec3;
    
    /** Euler rotation in degrees (get/set) */
    rotation: pc.Vec3;
    
    /** Find entity by name in scene */
    find(name: string): pc.Entity | null;
    
    /** Find all entities with tag */
    findByTag(tag: string): pc.Entity[];
    
    /** Find child entity by name */
    findChild(name: string): pc.Entity | null;

    /** True if the current user owns this space. */
    readonly isOwner: boolean;

    /** Entity the local player is currently standing on, or null. */
    readonly standingObject: pc.Entity | null;

    /** True when running on a touch/mobile device. */
    readonly isMobile: boolean;

    /**
     * This vibe's server class (an exported class with `static server = true` in the same file), run once per Space
     * on the platform's server: docs/server-vibes.md. VERSION ≥ 1.49.0; undefined on older clients.
     */
    readonly server: {
        send(type: string, data?: any): void;
        on(type: string, callback: (data: any) => void): () => void;
        readonly state: any | null;
        onState(callback: (state: any) => void): () => void;
        readonly mode: "server" | "none";
        readonly status: { running: boolean; mode: "server" | "none"; reason?: string };
        onStatus(callback: (status: { running: boolean; mode: "server" | "none"; reason?: string }) => void): () => void;
        restart(): void;
        logs(): Promise<string[] | null>;
    };

    // ── Scoped logging (also prints to the console; buffered for remix-agent diagnostics, rate-limited per vibe) ──

    /** Log a message (also `console.log`). */
    log(...args: any[]): void;
    /** Log a warning (also `console.warn`). */
    warn(...args: any[]): void;
    /** Log an error (also `console.error`). */
    error(...args: any[]): void;

    // ── Standing-object subscriptions ──

    /** Subscribe to standing-object changes. Returns an unsubscribe function. */
    onStandingObjectChanged(callback: (entity: pc.Entity | null) => void): () => void;
    /** Subscribe once to the next standing-object change. Returns an unsubscribe function. */
    onceStandingObjectChanged(callback: (entity: pc.Entity | null) => void): () => void;
    /** Remove a standing-object change listener previously added with onStandingObjectChanged. */
    offStandingObjectChanged(callback: (entity: pc.Entity | null) => void): void;

    // ── Input: keys, locking, mobile sticks ──

    /**
     * Listen for a keydown for a key code or key string. Returns an unsubscribe function; auto-cleaned on destroy.
     * `{ consume: true }`: the key is this vibe's - the platform and vibes listening without it don't see it,
     * unless the callback returns `false` for that press (text fields are never taken). VERSION >= 1.31.0.
     */
    onKeyDown(key: number | string, callback: (event?: any) => void | boolean, options?: { consume?: boolean }): () => void;
    /** Listen for a keyup for a key code or key string. Returns an unsubscribe function; auto-cleaned on destroy. `options` as onKeyDown. */
    onKeyUp(key: number | string, callback: (event?: any) => void | boolean, options?: { consume?: boolean }): () => void;
    /**
     * Lock the mouse to this vibe: cursor hidden, each move to `move(dx, dy)`, until Esc or the vibe lets go;
     * the platform's camera leaves the mouse alone meanwhile. Ask from a click or key. `release` is called
     * when the lock ends without the vibe asking. Returns let-go. Auto-released on destroy. VERSION >= 1.31.0.
     */
    requestPointerLock(handlers?: { move?: (dx: number, dy: number, event: MouseEvent) => void; release?: () => void }): () => void;
    /** The cursor over the 3D view while this vibe wants one (any CSS cursor; '' / null gives it back). Auto-cleared on destroy. VERSION >= 1.31.0. */
    setCursor(cursor: string | null): void;
    /**
     * `fn(camera)` every frame once the camera is placed (after every update and postUpdate, before the
     * frame is drawn): place your own camera, or read the final pose. Returns unsubscribe; auto-removed on destroy. VERSION >= 1.31.0.
     */
    onCameraPlaced(fn: (camera: pc.Entity) => void): () => void;
    /**
     * Debug drawing, shown only with `?debug` (or `?debug=scriptName,...`) on the address; no-ops otherwise.
     * Draw each frame what should show that frame. VERSION >= 1.31.0.
     */
    readonly debug: {
        readonly enabled: boolean;
        line(from: pc.Vec3, to: pc.Vec3, color?: string | pc.Color): void;
        cross(at: pc.Vec3, size?: number, color?: string | pc.Color): void;
        text(at: pc.Vec3 | { x: number; y: number }, text: string | number, color?: string): void;
    };
    /**
     * Lock game pointer/scene input (e.g. while hovering plugin UI). createUI does this automatically.
     * Both halves by default; `{ pointerLock: true, sceneTouch: false }` keeps the platform's camera and
     * right-click lock off the mouse while scene clicks still work (VERSION >= 1.31.0).
     */
    lockInput(options?: { pointerLock?: boolean; sceneTouch?: boolean }): void;
    /** Release a previous lockInput(). */
    unlockInput(): void;
    /** Lock keyboard movement (e.g. while typing in a plugin input). createUI does this automatically for inputs. */
    lockKeyboard(): void;
    /** Release a previous lockKeyboard(). */
    unlockKeyboard(): void;
    /** Mobile left virtual-joystick vector (x = strafe, y = forward), each -1..1. `{x:0,y:0}` on desktop. */
    getLeftStick(): { x: number; y: number };
    /** Mobile right virtual-joystick vector, each -1..1. `{x:0,y:0}` on desktop. */
    getRightStick(): { x: number; y: number };

    // ── 2D UI (HTML overlay above the 3D canvas; auto-removed on destroy) ──

    /** Get (creating on first call) this script's UI container div. Auto-removed on entity destroy. */
    getUIContainer(): HTMLDivElement;
    /** Create an HTML element in this script's UI container, with optional styles and auto input/keyboard locking. */
    createUI(tagName: string, options?: {
        id?: string;
        className?: string;
        innerHTML?: string;
        style?: Partial<CSSStyleDeclaration> | Record<string, string>;
        /** Enable pointer events (default true). */
        interactive?: boolean;
        /** Lock game input on hover (default true for interactive elements). */
        lockInput?: boolean;
        /** Lock keyboard while a contained input/textarea has focus (default true). */
        lockKeyboard?: boolean;
    }): HTMLElement;
    /** Create a styled panel/card in a screen corner or centered. */
    createPanel(options?: {
        position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
        innerHTML?: string;
        padding?: number;
        background?: string;
        borderRadius?: string;
        style?: Partial<CSSStyleDeclaration> | Record<string, string>;
    }): HTMLDivElement;
    /** Remove this script's UI container and all its contents. Called automatically on destroy. */
    removeUI(): void;
    /** Show or hide this script's UI container. */
    setUIVisible(visible: boolean): void;

    // ── Spawning content owned by this vibe ──

    /**
     * Load a GLB/GLTF into the scene as THIS vibe's model — clicking it in edit mode selects
     * this plugin's entity. Prefer this over `ArrivalSpace.loadGLB` when a plugin spawns its own model.
     * @param url GLB/GLTF URL.
     * @param options Same options as `ArrivalSpace.loadGLB` (parent, name, scale, position, rotation, …).
     */
    createModel(url: string, options?: ArrivalSpace.LoadGLBOptions): Promise<{ entity: pc.Entity; asset: pc.Asset }>;

    /**
     * Draw (or clear) the platform's silhouette outline - the editor's hover highlight,
     * switched on when this vibe decides rather than by the pointer. Defaults to this vibe's
     * own entity; a boolean in the first position is shorthand for it (`this.setOutline(false)`).
     * Idempotent, so it is safe to call from `update()`.
     *
     * Everything outlined this way is cleared when the plugin (or the outlined entity) is
     * destroyed, which is why this is preferred over `ArrivalSpace.setOutline`: a leaked
     * outline keeps the outline post pass attached for every visitor. Colour and thickness
     * are app-wide, not per-entity.
     */
    setOutline(entity?: pc.Entity | boolean, on?: boolean): boolean;

    /** Clear every outline this plugin switched on. Called automatically on destroy. */
    clearOutlines(): number;

    /** Create a controllable NPC. Convenience wrapper for `ArrivalSpace.createNPC(options)`; returns the NPC controller. */
    createNPC(options?: Record<string, any>): Promise<any>;

    /** Run a one-shot LLM completion (see `ArrivalSpace.ai.complete`), auto-filling this entity's id. */
    aiComplete(opts?: {
        system?: string;
        prompt?: string;
        messages?: Array<{ role: 'user' | 'assistant'; content: string; images?: string[] }>;
        /** Images for the model: https or data: URLs, at most 4 (with prompt, or added to the last user turn). */
        images?: string[];
        provider?: 'luna' | 'openai' | 'anthropic' | 'glm';
    }): Promise<{ answer: string; provider: string; model: string; costUsd: number; inputTokens: number; outputTokens: number } | { error: string } | null>;

    // ── Player / physics ──

    /** Set the world physics step rate. @returns true on success. */
    setPhysicsStepRate(stepHz?: number, maxSubSteps?: number): boolean;
    /** Set local player velocity once in world-space m/s. Omitted axes are preserved. Requires API 1.14.0. */
    setPlayerVelocity(velocity: ArrivalSpace.PlayerVelocity): boolean;
    /** Local player's flattened (horizontal) forward direction, or null. */
    getPlayerForward(): pc.Vec3 | null;
    /** Apply a visual-only offset to the local player avatar (no physics effect). Accepts (x, y, z) or a vec3-like. */
    setPlayerAvatarOffset(offsetOrX: ArrivalVec3Like | number, y?: number, z?: number): boolean;

    // ── Camera ──

    /** Set camera mode. */
    setCameraMode(mode: 'free' | 'third' | 'first' | 'orbital'): boolean;
    /** Current camera mode, or null. */
    getCameraMode(): 'free' | 'third' | 'first' | 'orbital' | null;
    /** Set the shared camera target Y offset (first + third person pivots). */
    setCameraTargetHeightOffset(offsetY?: number): boolean;
    /** Get the shared camera target Y offset, or null. */
    getCameraTargetHeightOffset(): number | null;
    /** Set third-person camera distance (clamped to the allowed range). */
    setCameraTargetDistance(distance?: number): boolean;
    /** Position the free camera and optionally aim it at a target (switches to free-cam mode). */
    setFreeCamPose(position: ArrivalVec3Like, lookAt?: ArrivalVec3Like): boolean;
    /** Set the free camera's movement speed and/or raise its max-speed cap. Pass null speed to leave it unchanged. */
    setFreeCamSpeed(speed: number | null, maxSpeed?: number): boolean;
    /** Get the free camera's current movement speed and maximum, or null. */
    getFreeCamSpeed(): { speed: number; maxSpeed: number } | null;

    // ── Lighting / splats ──

    /** Replace the current base room lighting override. Pass null to clear. */
    setLightProbe(config?: any | null): boolean;
    /** Enable the center collision-mesh splat-light material. */
    enableSplatLightMaterial(options?: Record<string, any>): boolean;
    /** Make a light also light splats (moves it to the splat-light layer + enables the splat-light material). */
    addSplatLight(light: pc.Entity | any, options?: Record<string, any>): boolean;
    /** Create a positioned localized light probe. */
    createLocalizedLightProbe(config: any, position: ArrivalVec3Like): any | null;

    /** Override post-effect parameters. Only provided keys are changed; omitted keys keep room defaults. */
    setPostEffects(params: ArrivalSpace.PostEffectsParams): boolean;

    /** Return the current effective post-effect parameters. */
    getPostEffects(): ArrivalSpace.PostEffectsParams | null;

    /**
     * Get the local player's current movement input intent.
     * Works on desktop (W/S/A/D, arrows) and mobile (virtual joystick).
     */
    getMoveInput(): ArrivalSpace.MoveInput;

    /**
     * Persist one of this plugin's editor parameters (the canonical, editor-visible
     * `params` stored on the entity). Use it to pre-set configuration — e.g. from
     * onInstall() — so the value shows in the parameter panel, survives reloads, and is
     * seen by every visitor, exactly as if the user had set it in the editor. Only
     * declared plugin properties are valid names. Updates the live `this[name]` too but
     * does NOT call your own onPropertyChanged(). Persists only when
     * ArrivalSpace.canEditSpace() is true; otherwise resolves false without contacting the server.
     * Values equal to the stored ones resolve true without an upload (unless a persist:false
     * change is still unsaved).
     * Each save uploads the entity's whole data (all params, JSON-encoded), capped at 100 KB
     * (HTTP 413 over it); a JSON string in a param counts with its escaping. ArrivalSpace.fs
     * files take up to 5 MB.
     * @param name A declared plugin property name.
     * @param value The new value.
     * @param options persist:false sets without uploading (batch, then call save()).
     */
    setParam(name: string, value: any, options?: { persist?: boolean }): Promise<boolean>;

    /** Persist several editor parameters at once (one upload). See setParam(). */
    setParams(values: Record<string, any>, options?: { persist?: boolean }): Promise<boolean>;

    /** Persist the current `params` to the server without changing any values. */
    save(): Promise<boolean>;

    /** Tell the host parameter editor to re-read this plugin's schema. @returns true if a host entity was found. */
    refreshParamSchema(): boolean;

    /** Replace the dropdown options for a parameter at runtime. @returns true if the schema was updated. */
    setParamOptions(paramName: string, options: Array<string | number | object> | object, refresh?: boolean): boolean;

    /** Append (deduped) options to a dropdown parameter at runtime. @returns true if the schema was updated. */
    appendParamOptions(paramName: string, optionsToAdd: Array<string | number>, refresh?: boolean): boolean;

    /** Get the current dropdown options array for a parameter. */
    getParamOptions(paramName: string): any[];

    /**
     * Optional lifecycle hook fired once — right after a user adds this vibe to the
     * space in-app (library install, drag-drop, or upload), in the browser where they
     * added it. Use it to run a one-time setup flow (e.g. open your own configuration
     * panel). It is NOT called on reload, for other visitors, or for CLI/MCP deploys —
     * those should configure the vibe via entity `params` at deploy time instead. May
     * be async. Requires `ArrivalSpace.VERSION` >= `1.12.0`.
     * @param ctx Install context.
     */
    onInstall?(ctx: ArrivalScriptInstallContext): void | Promise<void>;

    /**
     * Optional lifecycle hook fired when this vibe's placed entity is moved or rotated
     * in the editor — on transform-gizmo *finish* (gesture end), not continuously during
     * the drag. Children of `this.entity` follow it automatically and need no handling;
     * use this to re-anchor anything you spawned *separately* from the entity (NPCs,
     * detached sub-entities, physics bodies) so it doesn't sit at its old spot until reload.
     * @param position New world position `{x, y, z}`, or `null` if unchanged.
     * @param rotation New Euler rotation in degrees `{x, y, z}`, or `null` if unchanged.
     */
    onEntityMoved?(
        position: { x: number; y: number; z: number } | null,
        rotation: { x: number; y: number; z: number } | null
    ): void;

    /**
     * Optional lifecycle hook fired when this vibe's in-app editor opens or closes for
     * this entity (the user selects / deselects it in the creator UI). Use it to toggle
     * editor-only helpers (gizmos, guides), pause gameplay while editing, etc. Also fired
     * once right after `initialize()` if the vibe loads while already selected, and with
     * `false` when the entity is unloaded mid-edit.
     *
     * The same transitions are mirrored on the plugin event bus (`this.on(...)`):
     * `plugin:editModeChanged` (payload `{ isEditing, entityId, context }`), plus
     * `plugin:editModeEnter` / `plugin:editModeExit`.
     * @param isEditing True while this vibe's editor is open, false when it closes.
     * @param context Editor context object (creator-badge state), or null.
     */
    onEditModeChanged?(isEditing: boolean, context: any | null): void;
}

/**
 * Global utilities for Arrival.Space plugins.
 */
declare namespace ArrivalSpace {
    /** Version string */
    const VERSION: string;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLUGIN EVENT BUS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Fire an event on the plugin event bus.
     * All plugins listening for the event will be notified.
     * @param event - Event name (use namespaced names, e.g. "myPlugin:eventName")
     * @param args - Arguments passed to listeners
     */
    function fire(event: string, ...args: any[]): void;

    /**
     * Listen for an event on the plugin event bus.
     * @param event - Event name
     * @param callback - Handler function
     */
    function on(event: string, callback: Function): void;

    /**
     * Remove an event listener from the plugin event bus.
     * @param event - Event name
     * @param callback - The same handler function passed to on()
     */
    function off(event: string, callback: Function): void;

    /**
     * Listen for an event once on the plugin event bus.
     * The listener is automatically removed after the first call.
     * @param event - Event name
     * @param callback - Handler function
     */
    function once(event: string, callback: Function): void;

    // ═══════════════════════════════════════════════════════════════════════════

    interface LoadGLBOptions {
        /** Parent entity to attach to */
        parent?: pc.Entity;
        /** Entity name */
        name?: string;
        /** Uniform scale */
        scale?: number;
        /** Position offset */
        position?: { x: number; y: number; z: number };
        /** Euler rotation in degrees */
        rotation?: { x: number; y: number; z: number };
        /** Cast shadows */
        castShadows?: boolean;
        /** Receive shadows */
        receiveShadows?: boolean;
        /** Load callback */
        onLoad?: (entity: pc.Entity, asset: pc.Asset) => void;
        /** Error callback */
        onError?: (error: Error) => void;
        /** Progress callback (0-1) */
        onProgress?: (progress: number) => void;
        /** false: every part keeps its own render (default true: a static model of 32+ mesh instances is drawn as one MergedMesh per material, its named nodes without a render component). 1.43.0 */
        mergeMeshes?: boolean;
    }

    interface LoadTextureOptions {
        name?: string;
        mipmaps?: boolean;
        anisotropy?: number;
        addressU?: 'repeat' | 'clamp' | 'mirror';
        addressV?: 'repeat' | 'clamp' | 'mirror';
    }

    interface PlaySoundOptions {
        /** Entity to attach sound to */
        entity?: pc.Entity;
        /** World position (if no entity) */
        position?: { x: number; y: number; z: number };
        /** Volume 0-1 */
        volume?: number;
        /** Loop playback */
        loop?: boolean;
        /** Playback pitch */
        pitch?: number;
        /** 3D falloff start distance */
        refDistance?: number;
        /** 3D falloff max distance */
        maxDistance?: number;
        /** Distance rolloff factor */
        rollOffFactor?: number;
        /** Use 3D positional audio */
        positional?: boolean;
    }

    interface CreateMaterialOptions {
        /** Diffuse/base color */
        diffuse?: { r: number; g: number; b: number };
        /** Emissive/glow color */
        emissive?: { r: number; g: number; b: number };
        /** Emissive intensity */
        emissiveIntensity?: number;
        /** Diffuse texture */
        diffuseMap?: pc.Texture;
        /** Normal map texture */
        normalMap?: pc.Texture;
        /** Emissive texture */
        emissiveMap?: pc.Texture;
        /** Opacity 0-1 */
        opacity?: number;
        /** Enable transparency */
        transparent?: boolean;
        /** Blend type: 'normal', 'additive', 'multiply' */
        blendType?: 'normal' | 'additive' | 'multiply';
        /** Use lighting */
        useLighting?: boolean;
        /** Render both sides */
        doubleSided?: boolean;
        /** Metalness 0-1 */
        metalness?: number;
        /** Glossiness 0-1 */
        gloss?: number;
    }

    interface CreateHTMLPanelOptions {
        /** World position */
        position: { x: number; y: number; z: number };
        /** Panel width in world units */
        width?: number;
        /** Panel height in world units */
        height?: number;
        /** HTML content */
        html?: string;
        /** Simple text content */
        text?: string;
        /** Euler rotation in degrees */
        rotation?: { x: number; y: number; z: number };
        /** Background color */
        backgroundColor?: string;
        /** Text color */
        textColor?: string;
        /** Font size */
        fontSize?: string;
        /** Resolution (pixels per unit) */
        pixelsPerUnit?: number;
        /** Always face camera */
        billboard?: boolean;
        /** Enable click interactions */
        interactive?: boolean;
    }

    interface CreateTexturePanelOptions {
        /** World position */
        position: { x: number; y: number; z: number };
        /** HTML content */
        html: string;
        /** Panel width in world units */
        width?: number;
        /** Panel height in world units */
        height?: number;
        /** Pixels per world unit */
        resolution?: number;
        /** Euler rotation in degrees */
        rotation?: { x: number; y: number; z: number };
        /** Always face camera */
        billboard?: boolean;
        /** Enable transparency (default: false) */
        transparent?: boolean;
        /** Background color when not transparent (default: '#222222') */
        backgroundColor?: string;
        /** Called when an anchor in the panel's HTML is clicked, with its href */
        onClick?: (href: string) => void;
    }

    interface DisposeEntityOptions {
        /** Also destroy associated assets */
        destroyAssets?: boolean;
        /** Also dispose children */
        recursive?: boolean;
    }

    /** Static gate information */
    interface StaticGate {
        /** Unique identifier for this gate */
        id: string;
        /** The PlayCanvas entity for this gate */
        entity: pc.Entity;
        /** Gate index (0-6) */
        index: number;
        /** Gate logic script reference (may be null if not loaded) */
        gateLogic: {
            id: string;
            titleText: string;
            category: string;
            link: string;
            description: string;
            copyright: string;
            embeddedEnabled: boolean;
            content360Enabled: boolean;
            desktopEnabled: boolean;
            mobileEnabled: boolean;
            vrEnabled: boolean;
            openAsTab: boolean;
            entity: pc.Entity;
        } | null;
    }

    /** Center asset information */
    interface CenterAssetInfo {
        /** Unique identifier for the center */
        id: string;
        /** The PlayCanvas entity for the center */
        entity: pc.Entity;
        /** Center asset script reference (may be null if not loaded) */
        centerAsset: any | null;
    }

    /** Load a GLB/GLTF 3D model */
    function loadGLB(url: string, options?: LoadGLBOptions): Promise<{ entity: pc.Entity; asset: pc.Asset }>;

    interface LoadSplatOptions {
        /** Parent entity to attach to */
        parent?: pc.Entity;
        /** Entity name */
        name?: string;
        /** Uniform scale */
        scale?: number;
        /** Position offset */
        position?: { x: number; y: number; z: number };
        /** Euler rotation in degrees */
        rotation?: { x: number; y: number; z: number };
        /** Load callback */
        onLoad?: (entity: pc.Entity, asset: pc.Asset) => void;
        /** Error callback */
        onError?: (error: Error) => void;
    }

    /** Load a Gaussian Splat (.ply, .sog, .spz) */
    function loadSplat(url: string, options?: LoadSplatOptions): Promise<{ entity: pc.Entity; asset: pc.Asset }>;

    /** Load a texture/image */
    function loadTexture(url: string, options?: LoadTextureOptions): Promise<{ texture: pc.Texture; asset: pc.Asset }>;

    /** Built-in game sounds for playSound("sfx:<name>") (API 1.37.0). */
    type SoundEffect = "sfx:coin" | "sfx:jump" | "sfx:shoot" | "sfx:hit" | "sfx:explosion" | "sfx:click" | "sfx:pop" | "sfx:ding" | "sfx:success" | "sfx:fail" | "sfx:powerup" | "sfx:whoosh";

    /** Play a 3D positional sound: an audio file's URL, or a built-in "sfx:<name>" game sound */
    function playSound(url: SoundEffect | (string & {}), options?: PlaySoundOptions): Promise<{ entity: pc.Entity; slot: pc.SoundSlot }>;

    /**
     * Speak text with an AI voice, streamed: playback starts while the rest is generated
     * (~0.5-2 s for a new line, ~0.4 s for a line spoken before). Any language. Positional when
     * given an entity (follows it, stops when it is destroyed; an NPC's entity moves its mouth) or a position. done resolves true
     * when spoken to the end, false when stopped or failed (error says why); never throws.
     * level is the current loudness 0..1. Requires VERSION >= 1.23.0.
     */
    function speak(
        text: string,
        options?: {
            voice?: "alloy" | "ash" | "ballad" | "coral" | "echo" | "fable" | "onyx" | "nova" | "sage" | "shimmer" | "verse" | "marin" | "cedar";
            instructions?: string;
            speed?: number;
            entity?: pc.Entity;
            position?: { x: number; y: number; z: number };
            volume?: number;
            refDistance?: number;
            maxDistance?: number;
            rollOffFactor?: number;
            positional?: boolean;
        },
    ): { done: Promise<boolean>; stop(): void; readonly playing: boolean; readonly level: number; readonly error: string | null };

    /** Create a material */
    function createMaterial(options?: CreateMaterialOptions): pc.StandardMaterial;

    /** Create an HTML panel (opaque background) */
    function createHTMLPanel(options: CreateHTMLPanelOptions): pc.Entity;

    /** Create a texture panel (supports transparency) */
    function createTexturePanel(options: CreateTexturePanelOptions): Promise<pc.Entity | null>;

    /**
     * Make a 3D entity clickable. Mesh-accurate framebuffer picking - no per-frame raycast
     * and no collider needed. Bubbles, so binding a host entity catches clicks on its child
     * meshes. Prefer this over `rigidbody.raycastFirst` from an unprojected mouse position,
     * which returns the first collider along the ray (usually the room shell or a splat).
     * @returns Unsubscribe; called automatically when the entity is destroyed.
     */
    function onEntityClick(
        entity: pc.Entity,
        handler: (event: PointerClaimEvent) => void,
    ): () => void;

    /**
     * Highlight a 3D entity on hover, using the same picking as {@link onEntityClick}.
     * `leave` also fires if picking is switched off while hovered, so a highlight cannot
     * get stuck on.
     * @returns Unsubscribe; called automatically when the entity is destroyed.
     */
    function onEntityHover(
        entity: pc.Entity,
        handlers: { enter?: (event: PointerClaimEvent) => void; leave?: () => void },
    ): () => void;

    /**
     * Drag a 3D entity: `start` on a press on it (picked like onEntityClick), `move` while it is held
     * (`dx`/`dy` since the last move, CSS px of the canvas), `end` on release. The camera stays still
     * for the drag; a press that never moves is still a drag and its click is consumed.
     * @returns Unsubscribe; called automatically when the entity is destroyed. VERSION >= 1.31.0.
     */
    function onEntityDrag(
        entity: pc.Entity,
        handlers: {
            start?: (e: { x: number; y: number }) => void;
            move?: (e: { x: number; y: number; dx: number; dy: number; startX: number; startY: number }) => void;
            end?: (e: { x: number; y: number }) => void;
        },
    ): () => void;

    /**
     * Where a world point is on the screen (CSS px of the canvas), as the camera sees it now. `inFront`: ahead
     * of the camera (x/y mean nothing otherwise); `onScreen`: also inside the canvas. null without a camera.
     * Safer than the engine's camera.worldToScreen (that projects points behind the camera, and is wrong given
     * the same vector in and out). VERSION >= 1.31.0.
     */
    function worldToScreen(point: pc.Vec3): { x: number; y: number; inFront: boolean; onScreen: boolean } | null;

    /**
     * Draw (or clear) the platform's silhouette outline on an entity - the editor's hover
     * highlight, switched on when you decide rather than by the pointer. Covers descendants
     * with a `render` component. Colour and thickness are app-wide, not per-entity.
     *
     * Prefer `this.setOutline(...)` inside a plugin: the outline system refcounts outlined
     * entities and detaches its post pass at zero, so an outline left on keeps that pass
     * running for every visitor, and the instance method clears its own on destroy.
     */
    function setOutline(entity: pc.Entity, on?: boolean): boolean;

    /**
     * The surface the player SEES at a screen position (CSS pixels, as in mouse events): splats,
     * meshes, vibe objects - no collider needed. One depth render, async (about a frame); calls
     * in the same frame share it. Skips the local player unless includePlayer. No normal: a
     * splat's per-pixel depth is too grainy. null where nothing is drawn. minSplatOpacity
     * (default the scene's 0.3): Gaussians fainter than this are seen through; another value
     * waits one more render and applies to splat shadows during it.
     */
    function raycastScreen(
        x: number,
        y: number,
        options?: { ignore?: pc.Entity[]; includePlayer?: boolean; resolution?: number; minSplatOpacity?: number },
    ): Promise<{ point: pc.Vec3; distance: number; entity: pc.Entity | null; isSplat: boolean } | null>;

    /**
     * What is DRAWN along a 3D ray (splats, meshes, vibe objects), e.g. the visible ground under
     * an object. A narrow (5 degree) camera renders from the origin: async, about 30-80 ms, rays
     * run one at a time. minSplatOpacity defaults to 0.1 - from angles a splat was not captured
     * from, surfaces are often a blend of faint Gaussians; lower values also hit faint floaters.
     * Skips the local player unless includePlayer. null where nothing is within maxDistance (50).
     */
    function raycastVisual(
        origin: { x: number; y: number; z: number },
        direction: { x: number; y: number; z: number },
        maxDistance?: number,
        options?: { ignore?: pc.Entity[]; includePlayer?: boolean; minSplatOpacity?: number },
    ): Promise<{ point: pc.Vec3; distance: number; entity: pc.Entity | null; isSplat: boolean } | null>;

    /**
     * Where the COLOR the player sees at a screen point (CSS px) comes from in the gaussian
     * splats: composites the pixel like the renderer and returns the point where half of it has
     * built up - the middle of the layer of faint Gaussians a splat surface is, where
     * raycastScreen lands at its front. spread: ray length of the middle half of that color
     * (centimeters on a crisp surface, meters on foliage or a grazing view); opacity: how much of
     * the pixel splats cover. Splats only (SOG, LOD and single-file), no meshes. The first call
     * reaching a splat reads it back from the GPU (~0.2-0.3 s per million splats), then ~10 ms.
     * null where no splat covers the pixel. (API 1.30.0)
     */
    function raycastSplats(
        x: number,
        y: number,
        options?: { ignore?: pc.Entity[] },
    ): Promise<{ point: pc.Vec3; distance: number; spread: number; opacity: number; entity: pc.Entity } | null>;

    /**
     * A ray against COLLIDERS (ground boxes, collision meshes, rigidbodies). Synchronous, well
     * under a millisecond. Does not see what is drawn: a mesh without a collider is passed
     * through, and on a splat it hits the collision mesh or ground box. Skips the player's
     * capsule and the free camera unless includePlayer.
     */
    function raycastPhysics(
        origin: { x: number; y: number; z: number },
        direction: { x: number; y: number; z: number },
        maxDistance?: number,
        options?: { ignore?: pc.Entity[]; includePlayer?: boolean },
    ): { point: pc.Vec3; normal: pc.Vec3; distance: number; entity: pc.Entity } | null;

    /**
     * Stop clicks/taps on the ground from walking the player there; camera orbit and movement
     * keys keep working. Several callers can hold it. @returns release function.
     */
    function disableClickToWalk(): () => void;

    /**
     * VR: the right thumbstick stops snap-turning the player (e.g. while it steers a vehicle);
     * its axes stay readable from the XR input source. Several callers can hold it.
     * @returns release function.
     */
    function disableXrTurn(): () => void;

    /** VR: hide the controller models drawn at the hands (rays, buttons, tracking keep working). Returns release. VERSION ≥ 1.29.0 */
    function hideXrControllers(): () => void;
    /** Hide avatar name tags on this screen only: no entity = every tag (players, NPCs, later joiners), else that avatar's. Returns the release. VERSION ≥ 1.35.0 */
    function hideNameTags(entity?: pc.Entity): () => void;

    /** Safely dispose an entity and its resources */
    function disposeEntity(entity: pc.Entity, options?: DisposeEntityOptions): void;

    /**
     * Get all static gates in the current space.
     * Static gates are the 7 predefined gates (0-6) that persist across sessions.
     * 
     * @returns Array of gate objects with id, entity, index, and gateLogic
     * 
     * @example
     * const gates = ArrivalSpace.getStaticGates();
     * const firstGatePos = gates[0].entity.getPosition();
     */
    function getStaticGates(): StaticGate[];

    /**
     * Get a specific static gate by index (0-6).
     * 
     * @param index - Gate index (0-6)
     * @returns Gate object or null if not found
     * 
     * @example
     * const gate = ArrivalSpace.getStaticGate(2);
     * if (gate) {
     *     myEntity.setPosition(gate.entity.getPosition());
     * }
     */
    function getStaticGate(index: number): StaticGate | null;
    /** Place a new gate to another space (link = space id; front faces local +Z). Saved for everyone only when canEditSpace(), else this client until reload. null without a link. VERSION ≥ 1.35.0 */
    function createGate(options: { link: string; title?: string; position?: { x: number; y: number; z: number }; rotation?: { x: number; y: number; z: number } }): Promise<{ id: string; entity: pc.Entity; persisted: boolean } | null>;
    /** Relink, retitle or move a gate (static gates: link/title only). True once saved (canEditSpace()). VERSION ≥ 1.35.0 */
    function updateGate(id: string, changes: { link?: string; title?: string; position?: { x: number; y: number; z: number }; rotation?: { x: number; y: number; z: number } }): Promise<boolean>;
    /** Delete a placed gate. True once deleted on the server (canEditSpace()), else removed in this client only. VERSION ≥ 1.35.0 */
    function removeGate(id: string): Promise<boolean>;

    /**
     * Get the center asset entity of the current space.
     * The center asset is the main 3D content in the room's center.
     * 
     * @returns Center asset object or null if not found
     * 
     * @example
     * const center = ArrivalSpace.getCenterAsset();
     * if (center) {
     *     const pos = center.entity.getPosition();
     * }
     */
    function getCenterAsset(): CenterAssetInfo | null;

    // ═══════════════════════════════════════════════════════════════════════════
    // POST EFFECTS
    // ═══════════════════════════════════════════════════════════════════════════

    /** Post-effect parameters. Only provided keys override room defaults. */
    interface PostEffectsParams {
        hdrEnabled?: boolean;
        /** Tone mapping algorithm (0–4) */
        toneMapping?: number;
        saturation?: number;
        contrast?: number;
        brightness?: number;
        sharpness?: number;
        bloomEnabled?: boolean;
        bloomIntensity?: number;
        bloomThreshold?: number;
        bloomBlurLevel?: number;
        gamma?: number;
        /** Ambient occlusion (HDR only) */
        ssaoType?: "none" | "lighting" | "combine";
        ssaoIntensity?: number;
        ssaoRadius?: number;
        ssaoPower?: number;
        ssaoSamples?: number;
        ssaoBlur?: boolean;
    }

    /** Override post-effect parameters. Only provided keys are changed; omitted keys keep room defaults. */
    function setPostEffects(params: PostEffectsParams): boolean;

    /** Return the current effective post-effect parameters. */
    function getPostEffects(): PostEffectsParams | null;

    /**
     * Hide (true) or show (false) the skybox's backdrop while the plugin runs — the sky still lights
     * the scene. null: the room's own setting again. Not saved into the room. (1.27.0)
     */
    function setSkyboxHidden(hidden: boolean | null): boolean;

    /** Whether the skybox is hidden: setSkyboxHidden's override, else the room's setting. (1.27.0) */
    function getSkyboxHidden(): boolean;

    /**
     * Change and save the space's own settings (what its settings panel edits — keys of
     * getRoom().roomData); applied at once and shown in the panel. framePosteffectParams is merged.
     * Only for a user who can edit the space, else resolves false and nothing changes;
     * roomPrivacy can't be set. (1.27.0)
     */
    function setRoomSettings(changes: Record<string, any> & { framePosteffectParams?: PostEffectsParams; skyboxHidden?: boolean }): Promise<boolean>;

    // ═══════════════════════════════════════════════════════════════════════════
    // SCENE UTILITIES (available to all plugins)
    // ═══════════════════════════════════════════════════════════════════════════

    /** Room information */
    interface RoomInfo {
        roomId: string | undefined;
        roomName: string | undefined;
        roomData: any;
        owner: string | undefined;
    }

    /** Entity summary for listing */
    interface EntitySummary {
        name: string;
        enabled: boolean;
        pos: string;
        children: number;
    }

    /** Entity inspection result */
    interface InspectResult {
        info: {
            name: string;
            enabled: boolean;
            position: { x: number; y: number; z: number };
            rotation: { x: number; y: number; z: number };
            scale: { x: number; y: number; z: number };
            parent: string | undefined;
            children: string[];
            scripts: string[];
        };
        entity: pc.Entity;
    }

    /** User profile data */
    interface UserInfo {
        userID: string | undefined;
        userName: string | undefined;
        uniqueName: string | undefined;
        avatar: string | undefined;
        /** false for a guest (no sign-in); a guest's userID belongs to that temporary account only. API 1.18.0 */
        isRegistered: boolean;
    }

    /**
     * Get current room info
     * @example
     * const room = ArrivalSpace.getRoom();
     * console.log('Current room:', room.roomId);
     */
    function getRoom(): RoomInfo;

    /**
     * List all entities in the scene
     * @param logTable - Whether to log as console table
     * @example
     * const entities = ArrivalSpace.getEntities();
     * ArrivalSpace.getEntities(true); // logs to console
     */
    function getEntities(logTable?: boolean): EntitySummary[];

    /**
     * Find entity by name
     * @example
     * const gate = ArrivalSpace.findEntity('Gate_0');
     */
    function findEntity(name: string): pc.Entity | null;

    /**
     * Find entities by tag
     * @example
     * const interactables = ArrivalSpace.findByTag('interactable');
     */
    function findByTag(tag: string): pc.Entity[];

    /**
     * Inspect an entity in detail
     * @example
     * const result = ArrivalSpace.inspectEntity('Camera');
     * console.log(result.info.position);
     */
    function inspectEntity(nameOrEntity: string | pc.Entity): InspectResult | null;

    /**
     * Print scene tree to console
     * @param name - Root entity name (null for entire scene)
     * @example
     * ArrivalSpace.printTree(); // whole scene
     * ArrivalSpace.printTree('CharacterController'); // subtree
     */
    function printTree(name?: string | null): pc.Entity | null;

    /**
     * Move entity to position
     * @example
     * ArrivalSpace.moveEntity('MyObject', 0, 2, -5);
     */
    function moveEntity(nameOrEntity: string | pc.Entity, x: number, y: number, z: number): boolean;

    /**
     * Rotate entity (Euler angles in degrees)
     * @example
     * ArrivalSpace.rotateEntity('MyObject', 0, 90, 0);
     */
    function rotateEntity(nameOrEntity: string | pc.Entity, x: number, y: number, z: number): boolean;

    /**
     * Scale entity uniformly
     * @example
     * ArrivalSpace.scaleEntity('MyObject', 2);
     */
    function scaleEntity(nameOrEntity: string | pc.Entity, s: number): boolean;

    /**
     * Get player entity (CharacterController)
     * @example
     * const player = ArrivalSpace.getPlayer();
     * const pos = player?.getPosition();
     */
    function getPlayer(): pc.Entity | null;

    /** At least one axis is required. Zero stops an axis; omitted/undefined axes retain their velocity. */
    type PlayerVelocity =
        | { x: number; y?: number; z?: number }
        | { x?: number; y: number; z?: number }
        | { x?: number; y?: number; z: number };

    /**
     * Set local world-space velocity once in m/s, preserving omitted axes.
     * Handles takeoff damping; normal physics/input continue. Returns false without changes
     * for invalid input or an unavailable player. Requires API 1.14.0.
     * @example
     * ArrivalSpace.setPlayerVelocity({ y: 10 });
     */
    function setPlayerVelocity(velocity: PlayerVelocity): boolean;

    /** Local player movement input intent (from keyboard, joystick, or gamepad). */
    interface MoveInput {
        /** -1..+1. > 0 = forward (W / up / joystick up), < 0 = back. */
        forward: number;
        /** -1..+1. > 0 = right (D / joystick right), < 0 = left. */
        strafe: number;
        /** True while the jump action is held. */
        jump: boolean;
    }

    /**
     * Get the local player's current movement input intent.
     * Works on desktop (W/S/A/D, arrows) and mobile (virtual joystick).
     * @example
     * const move = ArrivalSpace.getMoveInput();
     * if (move.forward > 0.1) { ... }
     */
    function getMoveInput(): MoveInput;

    /**
     * Get camera entity
     * @example
     * const camera = ArrivalSpace.getCamera();
     */
    function getCamera(): pc.Entity | null;

    /**
     * Set camera mode.
     * @example
     * ArrivalSpace.setCameraMode("free");
     * ArrivalSpace.setCameraMode("third");
     */
    function setCameraMode(mode: "free" | "third" | "first" | "orbital"): boolean;

    /**
     * Get the current camera mode.
     * @example
     * const mode = ArrivalSpace.getCameraMode(); // "third"
     */
    function getCameraMode(): "free" | "third" | "first" | "orbital" | null;

    /**
     * Position the free camera and optionally aim it at a target.
     * Switches to free cam mode first if it is not already active.
     * The horizon is kept level (roll = 0).
     * @example
     * // Jump the free cam to a viewpoint framing an entity
     * const target = entity.getPosition();
     * ArrivalSpace.setFreeCamPose({ x: target.x + 4, y: target.y + 2, z: target.z + 4 }, target);
     */
    function setFreeCamPose(
        position: pc.Vec3 | { x: number; y: number; z: number },
        lookAt?: pc.Vec3 | { x: number; y: number; z: number }
    ): boolean;

    /**
     * Get the cutscene script attached to a cutscene entity.
     * @example
     * const cutscene = ArrivalSpace.getCutsceneScript(cutsceneEntityId);
     * cutscene?.playCutscene();
     */
    function getCutsceneScript(entityId: string): CutsceneScript | null;

    /**
     * Set the free camera's movement speed and/or raise its max speed cap.
     * The scroll-wheel speed adjustment clamps to the max (default 50 m/s) —
     * raise it for large streamed worlds. Requires free cam mode to be active.
     * @param speed - New current speed in m/s, or null to leave unchanged
     * @param maxSpeed - New maximum for the scroll-wheel speed clamp
     * @example
     * ArrivalSpace.setCameraMode("free");
     * ArrivalSpace.setFreeCamSpeed(200, 2000); // 200 m/s now, scroll up to 2 km/s
     */
    function setFreeCamSpeed(speed: number | null, maxSpeed?: number): boolean;

    /**
     * Get the free camera's current movement speed and maximum.
     * Lets plugins that drive the speed (e.g. altitude-proportional flying)
     * detect the user's scroll-wheel adjustments instead of stomping them.
     * Returns null if the free cam is not available (not in free cam mode yet).
     */
    function getFreeCamSpeed(): { speed: number; maxSpeed: number } | null;

    /**
     * Get current user profile data
     * @example
     * const user = ArrivalSpace.getUser();
     * console.log('Logged in as:', user.userName);
     */
    function getUser(): UserInfo;

    // ═══════════════════════════════════════════════════════════════════════════
    // CAPTURE / SCREENSHOT
    // ═══════════════════════════════════════════════════════════════════════════

    /** Result from captureView */
    interface CaptureViewResult {
        /** Whether the capture succeeded */
        success: boolean;
        /** URL of the uploaded screenshot (if successful) */
        url?: string;
        /** Error message (if failed) */
        error?: string;
    }

    /**
     * Capture the current user view (what the camera sees) and upload it.
     * Returns the URL of the uploaded screenshot.
     * 
     * @param width - Width of the captured image (default: 1024)
     * @param height - Height of the captured image (default: 768)
     * @example
     * const result = await ArrivalSpace.captureView();
     * if (result.success) {
     *     console.log('Screenshot URL:', result.url);
     * }
     * 
     * @example
     * // Capture with custom dimensions
     * const result = await ArrivalSpace.captureView(1920, 1080);
     */
    function captureView(width?: number, height?: number): Promise<CaptureViewResult>;

    /** `{ avg, p50, p95, max }` over the sampled frames */
    interface ProfileSummary { avg: number; p50: number; p95: number; max: number }

    /** Result from profile */
    interface ProfileResult {
        seconds: number;
        frames: number;
        fps: number;
        /** gpu: the browser's name for the GPU ("SwiftShader" / "llvmpipe" = software renderer) */
        device: { renderer: "webgpu" | "webgl2"; gpu: string; canvas: string; pixelRatio: number };
        frameMs: ProfileSummary | null;
        /** Avg ms per frame: scriptUpdate, scriptPostUpdate, animUpdate, physics, render, gsplatSort */
        cpuMs: Record<string, number> | null;
        /** null without GPU timer queries */
        gpuMs: ProfileSummary | null;
        /** Avg GPU ms per render pass (Forward, ShadowMap2D_DEPTH, Ssao, Compose, …); WebGL: GpuFrame only */
        gpuPassMs: Record<string, number> | null;
        drawCalls: ProfileSummary | null;
        /** Most splats drawn in one frame */
        gsplats: number;
        vramMB: { textures: number; geometry: number; buffers: number };
        /** Time inside each vibe's update/postUpdate per frame, slowest first */
        vibes: Array<{ entityId: string; script: string; avgMs: number; maxMs: number }>;
    }

    /**
     * Measure this page's frames for `seconds` (0.5-30): fps, frame time, CPU per category, GPU per
     * render pass, draw calls, VRAM, each vibe's update/postUpdate. This device's numbers only.
     * `?profiler` on the address shows the live overlay. VERSION ≥ 1.41.0
     * @example
     * const r = await ArrivalSpace.profile(5);
     * console.log(r.fps, r.frameMs.p95, r.vibes[0]);
     */
    function profile(seconds?: number): Promise<ProfileResult>;

    // ═══════════════════════════════════════════════════════════════════════════
    // SPACE LOADING
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Load a space by URL or username. A full URL's `?gate=<gate entity id>` arrives at that gate (no
     * intro cutscene); its other query params stay in the destination's URL (location.search).
     * @example
     * await ArrivalSpace.loadSpace('johndoe');
     * await ArrivalSpace.loadSpace('https://live.arrival.space/johndoe/gallery');
     */
    function loadSpace(urlOrId: string): Promise<any>;

    /**
     * Load a user's home space by user ID
     * @example
     * await ArrivalSpace.loadUserSpace('abc123');
     */
    function loadUserSpace(userId: string): Promise<any>;

    /**
     * Reload current space
     * @example
     * await ArrivalSpace.reloadSpace();
     */
    function reloadSpace(): Promise<any>;

    // ═══════════════════════════════════════════════════════════════════════════
    // SPACE MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════════

    /** Options for createSpace */
    interface CreateSpaceOptions {
        /** Space title (default: 'Untitled') */
        title?: string;
        /** Space description */
        description?: string;
        /** Privacy: 'Open', 'Closed', or 'Link Only' (default: 'Closed') */
        privacy?: 'Open' | 'Closed' | 'Link Only';
        /** Environment: 'hub' for full architecture, 'gallery' for minimal (default: 'hub') */
        environment?: 'hub' | 'gallery';
        /** Load the space after creation (default: true) */
        loadAfterCreate?: boolean;
    }

    /** Result from createSpace */
    interface CreateSpaceResult {
        /** Whether the operation succeeded */
        success: boolean;
        /** The room ID (if successful) */
        roomId?: string;
        /** The full room name (if successful) */
        roomName?: string;
        /** The space title (if successful) */
        title?: string;
        /** Error message (if failed) */
        error?: string;
    }

    /** Space info returned by listSpaces */
    interface SpaceInfo {
        /** Space/room ID */
        id: string;
        /** Space title */
        title: string;
        /** Privacy setting */
        privacy: string;
    }

    /**
     * Create a new space and optionally load it
     * @example
     * // Create and load a new private space
     * const result = await ArrivalSpace.createSpace({ title: 'My New Space' });
     * if (result.success) {
     *     console.log('Created space:', result.roomId);
     * }
     * 
     * @example
     * // Create a gallery-style space without loading
     * const result = await ArrivalSpace.createSpace({
     *     title: 'My Gallery',
     *     environment: 'gallery',
     *     privacy: 'Open',
     *     loadAfterCreate: false
     * });
     */
    function createSpace(options?: CreateSpaceOptions): Promise<CreateSpaceResult>;

    /**
     * Get list of user's spaces
     * @param userId - User ID (default: current user)
     * @example
     * const spaces = await ArrivalSpace.listSpaces();
     * spaces.forEach(s => console.log(s.title, s.privacy));
     */
    function listSpaces(userId?: string): Promise<SpaceInfo[]>;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLUGIN MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════════

    /** Plugin info returned by getPlugins */
    interface PluginInfo {
        /** Entity ID */
        id: string;
        /** Plugin URL on server */
        url: string;
        /** The PlayCanvas entity */
        entity: pc.Entity;
        /** Plugin name */
        name: string;
    }

    /** Options for createPlugin */
    interface CreatePluginOptions {
        /** Plugin name (auto-generated if not provided) */
        name?: string;
        /** Position in world space */
        position?: { x: number; y: number; z: number };
        /** Rotation in Euler angles (degrees) */
        rotation?: { x: number; y: number; z: number };
        /** Uniform scale */
        scale?: number;
        /** Save to server (default: true) */
        persist?: boolean;
    }

    /** Result from createPlugin */
    interface CreatePluginResult {
        /** Whether the operation succeeded */
        success: boolean;
        /** The created entity (if successful) */
        entity?: pc.Entity;
        /** The entity ID (if successful) */
        id?: string;
        /** The plugin URL on server (if successful) */
        url?: string;
        /** The plugin name (if successful) */
        name?: string;
        /** Error message (if failed) */
        error?: string;
    }

    /**
     * Get all plugins in the current space
     * @example
     * const plugins = ArrivalSpace.getPlugins();
     * console.log(`${plugins.length} plugins loaded`);
     * plugins.forEach(p => console.log(p.name, p.url));
     */
    function getPlugins(): PluginInfo[];

    /**
     * Create and deploy a plugin from JavaScript code.
     * Uploads the code to the server and loads it in the current space.
     * 
     * @param code - ES module JavaScript code
     * @param options - Plugin options
     * @example
     * const result = await ArrivalSpace.createPlugin(`
     *   const MyPlugin = pc.createScript('myPlugin');
     *   MyPlugin.prototype.initialize = function() {
     *     console.log('Hello from plugin!');
     *   };
     *   export { MyPlugin };
     * `, { name: 'hello-plugin' });
     * 
     * if (result.success) {
     *   console.log('Plugin created:', result.id);
     * }
     */
    function createPlugin(code: string, options?: CreatePluginOptions): Promise<CreatePluginResult>;

    /**
     * Remove a plugin from the current space
     * @param pluginId - The plugin entity ID
     * @param deleteFromServer - Also delete from server (default: true)
     * @example
     * await ArrivalSpace.removePlugin('plugin-abc123');
     */
    function removePlugin(pluginId: string, deleteFromServer?: boolean): Promise<boolean>;

    /**
     * Hot-reload a plugin with new code
     * Preserves the plugin's position, rotation, and scale.
     * 
     * @param pluginId - The plugin entity ID
     * @param newCode - The new plugin code
     * @example
     * const plugins = ArrivalSpace.getPlugins();
     * const myPlugin = plugins.find(p => p.name.includes('hello'));
     * if (myPlugin) {
     *   await ArrivalSpace.reloadPlugin(myPlugin.id, newCode);
     * }
     */
    function reloadPlugin(pluginId: string, newCode: string): Promise<CreatePluginResult>;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLUGIN KEY-VALUE STORE
    // ═══════════════════════════════════════════════════════════════════════════

    interface PluginStoreEntry {
        userId: string;
        value: string;
        numval: number | null;
        updatedAt: string;
    }

    interface PluginStorePushOptions {
        /** Numeric value for sorting and min/max modes */
        numval?: number;
        /** Write mode: "unique" (default), "min", "max", or "append" */
        mode?: "unique" | "min" | "max" | "append";
        /** Override space ID (defaults to current space) */
        spaceId?: string;
    }

    interface PluginStoreGetOptions {
        /** Sort order by numval: "asc" (default) or "desc" */
        sort?: "asc" | "desc";
        /** Max entries to return (default 10, max 100) */
        limit?: number;
        /** Override space ID (defaults to current space) */
        spaceId?: string;
    }

    interface PluginStoreDeleteOptions {
        /** Override space ID (defaults to current space) */
        spaceId?: string;
    }

    /** Shape of {@link pluginStore}. */
    interface PluginStore {
        /**
         * Push a value to the store.
         *
         * @example
         * // Save best time (keep lowest)
         * await ArrivalSpace.pluginStore.push("best-time", playerName, { numval: 12.3, mode: "min" });
         *
         * // Save a setting (overwrite)
         * await ArrivalSpace.pluginStore.push("my-setting", "dark-mode");
         */
        push(key: string, value: string, options?: PluginStorePushOptions): Promise<object | false>;

        /**
         * Get entries for a key in the current space.
         *
         * @example
         * // Leaderboard: top 10 fastest times
         * const board = await ArrivalSpace.pluginStore.get("best-time", { sort: "asc", limit: 10 });
         */
        get(key: string, options?: PluginStoreGetOptions): Promise<PluginStoreEntry[] | false>;

        /**
         * Delete own entry for a key.
         */
        delete(key: string, options?: PluginStoreDeleteOptions): Promise<boolean>;

        /**
         * Add to a counter, atomically: concurrent increments all count. A new counter starts at 0. `shared`: one
         * counter for the whole space instead of the visitor's own. With `min` / `max` a step past them is not taken
         * (applied false). Resolves the counter's value after it. VERSION >= 1.45.0
         * @example
         * // a rock 10 hits can deplete: every hit counts once, whoever hits it
         * const r = await ArrivalSpace.pluginStore.increment("rock-7", 1, { shared: true, max: 10 });
         * if (r && r.applied) giveOre();
         */
        increment(key: string, by?: number, options?: { shared?: boolean; min?: number; max?: number; spaceId?: string }): Promise<{ applied: boolean; value: number } | false>;

        /**
         * Claim a key until it expires (default 60 s, at most 3600): one owner at a time, e.g. a seat or a game slot.
         * The owner's claim again renews it. `owner` is the user id holding it, `expiresAt` in ms. VERSION >= 1.45.0
         */
        claim(key: string, options?: { seconds?: number; spaceId?: string }): Promise<{ mine: boolean; owner: string; expiresAt: number } | false>;

        /** Free the visitor's own claim on a key. VERSION >= 1.45.0 */
        release(key: string, options?: { spaceId?: string }): Promise<boolean>;
    }

    /**
     * Simple key-value store for plugins, scoped per space + user.
     */
    const pluginStore: PluginStore;

    /** Shape of {@link userData}. */
    interface UserData {
        /**
         * Store a value for the current user. Objects/arrays are auto-JSON-stringified.
         * @param namespace - Access key / namespace (e.g. your space ID)
         * @param key - Data key (max 64 chars)
         * @param value - Any JSON-serialisable value
         * @returns true on success, false on error
         */
        set(namespace: string, key: string, value: any): Promise<boolean>;

        /**
         * Read a value. Returns the parsed value, null if not found, or false on error.
         * @param namespace - Access key / namespace
         * @param key - Data key
         * @param options.userId - Read another user's data
         * @param options.raw - Return raw string instead of auto-parsing JSON
         */
        get(namespace: string, key: string, options?: { userId?: string; raw?: boolean }): Promise<any | null | false>;

        /**
         * Delete a key for the current user.
         * @param namespace - Access key / namespace
         * @param key - Data key
         */
        delete(namespace: string, key: string): Promise<boolean>;

        /**
         * List keys for the current user (or another user).
         * @param namespace - Access key / namespace
         * @param options.prefix - Filter keys by prefix
         * @param options.userId - List another user's keys
         * @param options.limit - Max keys to return (default 100)
         */
        keys(namespace: string, options?: { prefix?: string; userId?: string; limit?: number }): Promise<string[] | false>;
    }

    /**
     * Per-user persistent key-value storage, accessible across spaces.
     * Data is scoped by `namespace` (typically the plugin author's space ID).
     * Only code that knows the namespace can read/write the data.
     *
     * @example
     * const NS = "45637586_1234"; // your space ID = your namespace
     *
     * // Save
     * await ArrivalSpace.userData.set(NS, 'inventory', { items: ['sword'], gold: 100 });
     *
     * // Load (auto-parses JSON)
     * const inv = await ArrivalSpace.userData.get(NS, 'inventory');
     *
     * // List keys
     * const keys = await ArrivalSpace.userData.keys(NS, { prefix: 'inv/' });
     *
     * // Read another user's data
     * const other = await ArrivalSpace.userData.get(NS, 'inventory', { userId: '12345678' });
     */
    const userData: UserData;

    /** Errors from {@link fs} carry Node's fs codes. */
    interface SpaceFsError extends Error {
        code: "ENOENT" | "EACCES" | "EISDIR" | "ENOTDIR" | "ENOTEMPTY" | "EINVAL" | "EFBIG" | "EDQUOT" | "EAGAIN" | "ECONFLICT" | "EIO" | "ENOSYS";
        errno?: number;
        syscall?: string;
        path?: string;
    }

    interface SpaceFsStats {
        size: number;
        mtime: Date;
        mtimeMs: number;
        /** Increments on every save; pass to writeFile's `ifVersion`. Undefined for folders. */
        version?: number;
        mime?: string;
        isFile(): boolean;
        isDirectory(): boolean;
        isSymbolicLink(): boolean;
    }

    interface SpaceFsDirent {
        name: string;
        parentPath: string;
        isFile(): boolean;
        isDirectory(): boolean;
        isSymbolicLink(): boolean;
    }

    type SpaceFsData = string | Uint8Array | ArrayBuffer | ArrayBufferView | Blob;

    /** Shape of {@link fs}. Mirrors Node's `fs/promises`. */
    interface SpaceFs {
        readFile(path: string): Promise<Uint8Array>;
        readFile(path: string, encoding: "utf8" | "utf-8" | "base64" | { encoding: "utf8" | "utf-8" | "base64" }): Promise<string>;
        /** Creates or replaces. `ifVersion` rejects with ECONFLICT when the file changed since (0 = must not exist). */
        writeFile(path: string, data: SpaceFsData, options?: string | { encoding?: string; ifVersion?: number }): Promise<void>;
        appendFile(path: string, data: SpaceFsData, options?: string | { encoding?: string }): Promise<void>;
        /** `''` is the space root. */
        readdir(path?: string, options?: { recursive?: boolean }): Promise<string[]>;
        readdir(path: string, options: { withFileTypes: true; recursive?: boolean }): Promise<SpaceFsDirent[]>;
        stat(path: string): Promise<SpaceFsStats>;
        lstat(path: string): Promise<SpaceFsStats>;
        access(path: string): Promise<void>;
        unlink(path: string): Promise<void>;
        rm(path: string, options?: { recursive?: boolean; force?: boolean }): Promise<void>;
        rmdir(path: string, options?: { recursive?: boolean }): Promise<void>;
        /** No-op: folders appear with their first file. */
        mkdir(path: string, options?: { recursive?: boolean }): Promise<undefined>;
        copyFile(src: string, dest: string): Promise<void>;
        /** Files only. */
        rename(oldPath: string, newPath: string): Promise<void>;
        /** Fires for saves by anyone (other clients within ~10 s). A folder path watches everything below it. */
        watch(path: string, listener: (eventType: "change" | "rename", filename: string) => void): { close(): void };
        watch(path: string, options: object, listener: (eventType: "change" | "rename", filename: string) => void): { close(): void };
        /** Not in Node: CDN URL of the file's current version, for <img src>, loaders, fetch. */
        url(path: string): Promise<string>;
        /** Like os.homedir(): the current user's own folder, `visitors/<userId>`. */
        homedir(): string;
    }

    /**
     * Files of the current space, like Node's `fs/promises` (every vibe in the space sees the
     * same files; folders are just path prefixes). Everyone can read; users who can edit the
     * space can write anywhere ({@link canEditSpace}). Logged-in visitors can write only inside
     * their own `fs.homedir()` folder (`visitors/<userId>`, 1 MB per file), and only when the
     * space allows visitor files (`allowVisitorFiles` in room.json); anything else rejects with
     * EACCES. Requires VERSION ≥ 1.17.0.
     *
     * @example
     * // Editor data, with a default when nothing was saved yet
     * let course;
     * try { course = JSON.parse(await ArrivalSpace.fs.readFile('golf/course.json', 'utf8')); }
     * catch (e) { if (e.code === 'ENOENT') course = { holes: [] }; else throw e; }
     * if (ArrivalSpace.canEditSpace()) await ArrivalSpace.fs.writeFile('golf/course.json', JSON.stringify(course));
     *
     * // A visitor's own data
     * await ArrivalSpace.fs.writeFile(`${ArrivalSpace.fs.homedir()}/score.json`, JSON.stringify(score));
     */
    const fs: SpaceFs;

    /**
     * General one-shot LLM completion for plugins — build an NPC, a text tool,
     * a classifier, anything. The plugin supplies its own system prompt and
     * messages. Free platform model (GPT-6 Luna) by default — no API key needed;
     * entity owners can optionally store their own
     * OpenAI/Anthropic/GLM key server-side (never exposed to plugins or
     * visitors), spent only through a placed vibe entity they own.
     *
     * @example
     * const res = await ArrivalSpace.ai.complete({ prompt: 'Who are you?' });
     * if (res?.answer) showBubble(res.answer);
     */
    /** The Space Agent, asked by a vibe (API 1.51.0): runs as the person in the Space, on their AI usage. */
    namespace agent {
        type AgentResult =
            | { answer: string; changed: boolean; questions?: Array<{ question: string; options: string[]; multiSelect: boolean }> }
            | { error: string; code: 'not_allowed' | 'limit' | 'busy' | 'reload' | 'aborted' | 'ai_off' | 'failed' };

        /**
         * Ask it to build or change something in this Space, or a question about it. An editor is asked once per
         * Space whether vibes may use their agent; a visitor gets answers only. Never rejects.
         */
        function ask(prompt: string, options?: { onProgress?: (text: string) => void; signal?: AbortSignal }): Promise<AgentResult>;

        /** Asks an editor for the permission now (not in VR); true when vibes may ask. */
        function requestAccess(): Promise<boolean>;
    }

    namespace ai {
        /**
         * Run a one-shot completion. Provide EITHER `prompt` (one user turn, no
         * history) OR `messages` (a chat, including prior turns).
         * @param opts.system - System prompt / instructions (max 4000 chars)
         * @param opts.prompt - A single user message (sugar for messages)
         * @param opts.messages - Turns, last 20 kept; a user turn may carry `images`
         * @param opts.images - Images for the model: https or data: URLs, at most 4 per request
         * @param opts.provider - 'luna' (free, default) | 'openai' | 'anthropic' | 'glm' (owner key)
         * @param opts.entityId - Placed vibe entity ID; required to spend the owner's paid key
         * @returns {answer, provider, model, costUsd, inputTokens, outputTokens};
         *   {error} on a server error response; null on network failure
         */
        function complete(opts: {
            system?: string;
            prompt?: string;
            messages?: Array<{ role: 'user' | 'assistant'; content: string; images?: string[] }>;
            images?: string[];
            provider?: 'luna' | 'openai' | 'anthropic' | 'glm';
            entityId?: string;
        }): Promise<{ answer: string; provider: string; model: string; costUsd: number; inputTokens: number; outputTokens: number } | { error: string } | null>;

        /** Which providers have a stored key for the current user (never the keys). */
        function keyStatus(): Promise<{ openai: boolean; anthropic: boolean; glm: boolean } | null>;

        /**
         * Open the native account settings at the profile section
         * (Settings → Profile → AI Keys) so the creator can enter a key.
         * @returns whether the settings screen could be opened
         */
        function openKeySettings(): boolean;

        /**
         * Talk with an AI voice in realtime: the visitor speaks into the microphone, it answers
         * aloud (~0.5 s after they stop; they can interrupt). Asks for the microphone on first use.
         * The local visitor's alone; ends after 10 min, on stop(), or when `entity` is destroyed; an NPC's
         * entity moves its mouth with the voice. Every conversation (instructions and transcript) is kept for
         * review by the arrival.space team.
         * Plays like a call, not positionally. done resolves when it ends; error says why it ended
         * early, in words for the visitor (sign up to talk, the space owner's plan or voice minutes, the
         * visitor's conversations today, connection lost). Never throws. A Business feature paid by the
         * space owner: 300 voice minutes a month (Business), 450 (Business Plus). Without a microphone (none, or
         * refused) it still connects: the visitor types with sendText (1.26.0), it answers aloud.
         * Requires VERSION >= 1.24.0.
         */
        function voiceChat(opts?: {
            instructions?: string;
            voice?: "alloy" | "ash" | "ballad" | "coral" | "echo" | "sage" | "shimmer" | "verse" | "marin" | "cedar";
            /** 'high': the larger voice model, about three times the cost */
            quality?: "standard" | "high";
            greeting?: string;
            /** Actions it calls while talking; run's return value goes back to it as the result (an object with silent: true: no answer asked for, 1.33.0). */
            tools?: Array<{ name: string; description: string; parameters?: object; run: (args: any) => unknown }>;
            /** Push to talk: the microphone open only between talk(true) and talk(false); the turn ends at talk(false) (1.33.0) */
            pushToTalk?: boolean;
            entity?: pc.Entity;
            volume?: number;
            /** What the visitor said (transcribed) or typed with sendText */
            onUserText?: (text: string) => void;
            onReply?: (text: string) => void;
            onStateChange?: (state: "connecting" | "listening" | "speaking" | "ended") => void;
        }): {
            done: Promise<void>;
            stop(): void;
            /** The plugin's own words in the conversation: an event, a hint, what the visitor clicked */
            say(text: string): void;
            /** The visitor typing instead of speaking (1.26.0) */
            sendText(text: string): void;
            setMicMuted(muted: boolean): void;
            /** Push to talk: pressed (true), let go (false); with pushToTalk the visitor's turn ends at let go (1.33.0) */
            talk(down: boolean): void;
            /** false without a microphone (none, or access refused); null until known (1.26.0) */
            readonly hasMicrophone: boolean | null;
            readonly state: "connecting" | "listening" | "speaking" | "ended";
            readonly level: number;
            readonly error: string | null;
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MULTIPLAYER / NETWORK API
    // ═══════════════════════════════════════════════════════════════════════════

    /** Player information */
    interface PlayerInfo {
        /** User ID */
        userID: string | null;
        /** Display name */
        userName: string;
        /** Avatar URL */
        avatar: string | null;
        /** Whether this player is the room owner */
        isOwner: boolean;
        /** The player's avatar entity (if in room) */
        entity: pc.Entity | null;
        /** Socket ID (internal) */
        socketId: string | null;
        /** The space the sender's client is in, on messages sent with net.sendToSpace (set by the server; anyone in that space can send) */
        fromSpaceId?: string;
        /**
         * On a received message: true when the realtime server, not the message, names the sender (its connection
         * was vouched for with the user's login), so userID / isOwner can't be forged. VERSION >= 1.45.0
         */
        verified?: boolean;
    }

    /** Send options for net.send() */
    interface SendOptions {
        /** Use reliable delivery (default: true) */
        reliable?: boolean;
    }

    /** Message callback type */
    type MessageCallback = (data: any, sender: PlayerInfo) => void;

    /**
     * Multiplayer/Network API for real-time communication
     */
    namespace net {
        /** Whether the network is currently connected */
        const isConnected: boolean;

        /**
         * Send a message to all other players in the room.
         * Note: You will NOT receive your own message back.
         * 
         * @param type - Message type/channel (e.g., 'Chat:message')
         * @param data - Message payload (must be JSON-serializable)
         * @param options - Send options
         * 
         * @example
         * ArrivalSpace.net.send('Chat:message', { text: 'Hello!' });
         */
        function send(type: string, data?: object, options?: SendOptions): void;

        /**
         * Send a message to a specific player (direct/private message): every connection of that user in this space.
         *
         * @param targetUserId - The target player's user ID
         * @param type - Message type/channel
         * @param data - Message payload (must be JSON-serializable)
         * 
         * @example
         * // Send chat history only to a specific player
         * ArrivalSpace.net.sendTo(player.userID, 'Chat:history', { messages });
         * 
         * @example
         * // Private game invite
         * ArrivalSpace.net.sendTo(player.userID, 'Game:invite', { gameId: '123' });
         */
        function sendTo(targetUserId: string, type: string, data?: object): void;

        /** The visitor's own microphone in voice chat is on (as the mic button shows it). VERSION >= 1.45.0 */
        const micOn: boolean;

        /**
         * The mic button's press: turns the visitor's microphone on or off. On only from the visitor's own click or
         * key press (call it in a click handler). `false` when this Space has no voice chat for the visitor (voice
         * off, incognito) or when switching on without a click or key press. VERSION >= 1.45.0
         */
        function toggleMic(): boolean;

        /** cb(on) whenever the visitor's microphone goes on or off. Returns a function that stops it. VERSION >= 1.45.0 */
        function onMicChanged(cb: (on: boolean) => void): () => void;

        /**
         * Send a message to the players in another space of the same creator as this space ('*': all of them);
         * any space when the visitor is an admin. Only players there at that moment get it. Receivers use on(type);
         * their sender has fromSpaceId. At most 20 messages per 10 s leave a visitor's space (shared with sendTo). (1.28.0)
         *
         * @param spaceId - Target space id (as in arrival.space/<spaceId>) or '*'
         * @returns { spaces } - spaces with players that got it - or { error }
         *
         * @example
         * await ArrivalSpace.net.sendToSpace('42485456_1371', 'Door:open', { by: 'lever' });
         */
        function sendToSpace(spaceId: string, type: string, data?: object): Promise<{ spaces: number } | { error: string }>;

        /** Switch a player's mic off ('*': everyone here who can't edit the space); only when canEditSpace() (checked by the server). At most 20 per 10 s. (1.36.0) */
        function mutePlayer(userId: string): Promise<{ ok: true; players: number } | { error: string }>;
        /** Send a player to their own space with a message; they may come back by link. Only when canEditSpace(); editors are never a target. (1.36.0) */
        function kickPlayer(userId: string): Promise<{ ok: true; players: number } | { error: string }>;

        /**
         * Subscribe to messages of a specific type.
         * 
         * @param type - Message type to listen for
         * @param callback - Called with (data, sender) when message received
         * @returns Unsubscribe function
         * 
         * @example
         * const unsub = ArrivalSpace.net.on('Chat:message', (data, sender) => {
         *     console.log(`${sender.userName}: ${data.text}`);
         * });
         * // Later: unsub();
         */
        function on(type: string, callback: MessageCallback): () => void;

        /**
         * Subscribe to a message type once (auto-unsubscribes after first message)
         * 
         * @param type - Message type to listen for
         * @param callback - Called with (data, sender)
         * @returns Unsubscribe function (to cancel before receiving)
         */
        function once(type: string, callback: MessageCallback): () => void;

        /**
         * Unsubscribe from a message type
         * 
         * @param type - Message type
         * @param callback - Specific callback to remove (if omitted, removes all)
         */
        function off(type: string, callback?: MessageCallback): void;

        /**
         * Get all players currently in the room
         * 
         * @returns Array of player info objects
         * 
         * @example
         * const players = ArrivalSpace.net.getPlayers();
         * console.log(`${players.length} players in room`);
         */
        function getPlayers(): PlayerInfo[];

        /**
         * Subscribe to player join events
         * 
         * @param callback - Called with (playerInfo) when a player joins
         * @returns Unsubscribe function
         */
        function onPlayerJoin(callback: (player: PlayerInfo) => void): () => void;

        /**
         * Subscribe to player leave events
         * 
         * @param callback - Called with (playerInfo) when a player leaves
         * @returns Unsubscribe function
         */
        function onPlayerLeave(callback: (player: PlayerInfo) => void): () => void;

        /**
         * Subscribe to connection events
         * 
         * @param callback - Called when connected to multiplayer
         * @returns Unsubscribe function
         */
        function onConnect(callback: () => void): () => void;

        /**
         * Subscribe to disconnection events
         * 
         * @param callback - Called when disconnected from multiplayer
         * @returns Unsubscribe function
         */
        function onDisconnect(callback: () => void): () => void;

        /**
         * This client's socket id (one per open tab — two tabs of one user have two),
         * or null before the first connection. A client that lost its connection keeps its last
         * id until it reconnects.
         */
        function getNetworkId(): string | null;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // SEQUENCE PLAYER
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Sequence data types used by the SequencePlayer for keyframe animation,
     * cutscenes, and camera fly-throughs.
     */

    interface SequenceVec3 { x: number; y: number; z: number; }
    interface SequenceQuat { x: number; y: number; z: number; w: number; }
    type SequenceKeyframeData = SequenceVec3 | SequenceQuat | number;

    interface SequenceKeyframe {
        id: string;
        frameNumber: number;
        keyframeData: SequenceKeyframeData;
    }

    interface SequenceMarker {
        id: string;
        frameNumber: number;
        label: string;
        color: string;
        event?: string | null;
        payload?: Record<string, any> | null;
    }

    interface SequenceProperty {
        id?: string;
        label: string;
        type: "vec3" | "quat" | "number";
        keyframes: SequenceKeyframe[];
        minValue?: number | null;
        maxValue?: number | null;
    }

    interface SequenceEntityProperties {
        [propertyKey: string]: SequenceProperty;
    }

    interface SequenceData {
        fps: number;
        entities: Record<string, SequenceEntityProperties>;
        markers: SequenceMarker[];
        /** Legacy single-entity shape still understood by the runtime. */
        properties?: Record<string, SequenceProperty>;
    }

    interface Sequence {
        id: string;
        disabled?: boolean;
        name?: string;
        description?: string;
        data: SequenceData;
    }

    interface SequencePlayerAdapterOptions {
        entityId?: string | null;
        type?: "vec3" | "quat" | "number" | string | null;
        label?: string | null;
        minValue?: number | null;
        maxValue?: number | null;
    }

    interface SequencePlayerGetterOptions {
        entityId?: string | null;
    }

    interface SequencePlayerAdapterDescriptor {
        type?: "vec3" | "quat" | "number" | string | null;
        label: string;
        minValue?: number | null;
        maxValue?: number | null;
    }

    interface SequencePlayerAdapter {
        applyFn: (value: SequenceKeyframeData) => void;
        type?: "vec3" | "quat" | "number" | string | null;
        label?: string | null;
        entityId?: string | null;
        minValue?: number | null;
        maxValue?: number | null;
    }

    /**
     * Built-in PlayCanvas script for playing keyframe sequences.
     *
     * Create on any entity: `entity.script.create("sequencePlayer")`
     *
     * See docs/sequences.md for the usage guide. Cutscenes are usually authored
     * in the visual Sequence Editor and reached via `getCutsceneScript(id)` — see
     * examples/firework-marker-fx.mjs and examples/floating-cutscene-button.mjs.
     */
    interface SequencePlayer {
        /** Restart from the start frame instead of stopping at the end. Editor attribute. */
        loop: boolean;

        /** Begin playback automatically once a sequence is loaded. Editor attribute. */
        autoplay: boolean;

        /**
         * Play from the last keyframe back to the first. Editor attribute, read
         * every frame — set it before `playSequence()` / `resumeSequence()`.
         * When set, `playSequence()` starts at the last frame, playback settles
         * (or loops) at the first frame, `endSequence()` lands on the first
         * frame, and markers fire from high frame numbers to low.
         */
        reverse: boolean;

        /** Load a sequence without starting playback. */
        setSequence(sequence: Sequence): void;

        /** Set and start playing a sequence from its first keyframe (or the last when `reverse` is set). */
        playSequence(sequence: Sequence): void;

        /** Pause at the current frame. */
        pauseSequence(): void;

        /** Resume playback. Restarts from the directional start if at the directional end frame. */
        resumeSequence(): void;

        /**
         * Jump to the directional end frame (last, or first when `reverse` is
         * set), apply it, and fire completion. Use for skip/cancel.
         */
        endSequence(): void;

        /** Set the playhead to a specific frame. Applies adapters if `apply` is true (default). */
        setFrame(frame: number, apply?: boolean): void;

        /** Whether the sequence is currently playing. */
        isPlaying(): boolean;

        /**
         * Register an adapter — called each frame with the interpolated value
         * for the given property key.
         */
        setAdapter(
            propertyKey: string,
            applyFn: (value: SequenceKeyframeData) => void,
            options?: SequencePlayerAdapterOptions,
        ): void;

        /** Remove a previously registered adapter. */
        removeAdapter(propertyKey: string, entityId?: string | null): void;

        /** Read a previously registered adapter. */
        getAdapter(propertyKey: string, entityId?: string | null): SequencePlayerAdapter | null;

        /** Adapter metadata exposed to the Sequence Editor. */
        getAdapterDescriptors(entityId?: string | null): Record<string, SequencePlayerAdapterDescriptor>;

        /**
         * Register a getter — returns the current live value for a property.
         * Used by the Sequence Editor to read back state when recording keyframes.
         */
        setGetter(propertyKey: string, getFn: () => SequenceKeyframeData, options?: SequencePlayerGetterOptions): void;

        /** Remove a previously registered getter. */
        removeGetter(propertyKey: string, entityId?: string | null): void;

        /** Get the current value for one or all properties via registered getters. */
        getCurrentKeyframeData(
            propertyKey?: string,
            entityId?: string | null,
        ): SequenceKeyframeData | Record<string, SequenceKeyframeData> | null;

        /** Clear all adapters and getters. */
        clearAdaptersAndGetters(): void;

        /** Set or read the primary target entity associated with the loaded sequence. */
        setTargetEntity(entity: pc.Entity | null): void;
        getTargetEntity(): pc.Entity | null;

        /** Debug helpers for visualizing the selected entity position path. */
        showPath(options?: { color?: pc.Color | null; samplesPerFrame?: number }): void;
        hidePath(): void;
        isPathActive(): boolean;
        setSelectedEntity(options: { entityId?: string | null; color?: pc.Color | null }): void;

        /** Set a callback for when the sequence finishes or endSequence() is called. */
        setOnComplete(callback: () => void): void;

        /**
         * Listen for sequence events.
         * - `"sequence:marker"` — `{ marker: SequenceMarker, sequence: Sequence }`
         * - `"sequence:complete"` — no payload
         * - `"sequencePlayerScript:currentFrameChange"` — current frame number
         */
        on(event: "sequence:marker", callback: (data: { marker: SequenceMarker; sequence: Sequence }) => void, scope?: any): { off(): void };
        on(event: "sequence:complete", callback: () => void, scope?: any): { off(): void };
        on(event: "sequencePlayerScript:currentFrameChange", callback: (frame: number) => void, scope?: any): { off(): void };

        /** Remove an event listener. */
        off(event: string, callback: Function, scope?: any): void;

        /** Fire an event. */
        fire(event: string, ...args: any[]): void;
    }

    interface CutsceneCompleteEvent {
        /** The sequence that just played. */
        sequence: Sequence;
        /** True if this run played backwards. */
        reverse: boolean;
        /** True if the viewer skipped it (Skip button / key / skipIntroCutscene()). */
        skipped: boolean;
    }

    interface CutscenePlaybackOptions {
        /** Marks this run as the auto-playing intro (skips the seamless "in" keyframe). */
        isIntro?: boolean;
        /** Called once when the cutscene finishes or is skipped. */
        onComplete?: () => void;
    }

    /**
     * Cutscene controller attached to a cutscene entity (`cutsceneScript`).
     *
     * Cutscenes are authored in the visual Sequence Editor and saved on an
     * entity. Resolve the controller with `ArrivalSpace.getCutsceneScript(id)`
     * — typically from an `editor: "entity"` property with
     * `filterTypes: ["cutscene"]` — then start playback or react to markers.
     *
     * See docs/sequences.md and examples/floating-cutscene-button.mjs /
     * examples/firework-marker-fx.mjs.
     */
    interface CutsceneScript {
        /** Play from the start. No-op if the cutscene has no keyframes or is disabled. */
        playCutscene(options?: CutscenePlaybackOptions): void;

        /** Open the visual Sequence Editor for this cutscene (desktop only). */
        editCutscene(options?: CutscenePlaybackOptions): void;

        /** Play in render/recording mode with the editor open. */
        renderCutscene(options?: CutscenePlaybackOptions): void;

        /** Skip the running cutscene with a short fade. */
        skipIntroCutscene(): void;

        /** Merge partial config (e.g. `{ loop, triggerWithPosition }`) into the cutscene. */
        setData(data: Record<string, any>): void;

        /** Retarget the sequence's primary entity track. */
        setTarget(targetEntityId: string, entityIndex?: number): void;

        /** Whether the cutscene is set to loop. */
        getLoop(): boolean;

        /** Whether the cutscene is set to play in reverse. */
        getReverse(): boolean;

        /**
         * Hold the running cutscene on its current frame. With `duration` (seconds)
         * it resumes automatically; calling again while held replaces the hold.
         * Returns false if no cutscene is running. Requires `ArrivalSpace.VERSION` >= 1.19.0.
         */
        pauseCutscene(options?: { duration?: number }): boolean;

        /** Continue a paused cutscene from its held frame. Returns false if there is no paused cutscene. */
        resumeCutscene(): boolean;

        /** A playback run is active and advancing. */
        isCutscenePlaying(): boolean;

        /** A playback run is active but held by pauseCutscene(). */
        isCutscenePaused(): boolean;

        /**
         * Subscribe to the cutscene's timeline markers. The controller re-fires
         * each `sequence:marker` from its SequencePlayer as `{ marker, sequence }`.
         * Unsubscribe with `off(...)` in `destroy()`.
         */
        on(event: "sequence:marker", callback: (data: { marker: SequenceMarker; sequence: Sequence }) => void, scope?: any): { off(): void } | void;
        /**
         * Fires once when a run finishes or is skipped, whoever started it
         * (autoplay intro, position trigger, another plugin). Never fires while
         * looping. Requires `ArrivalSpace.VERSION` >= 1.19.0.
         */
        on(event: "sequence:complete", callback: (data: CutsceneCompleteEvent) => void, scope?: any): { off(): void } | void;
        /** Fires when pauseCutscene() holds the run. `duration` is null for an open-ended hold. */
        on(event: "sequence:pause", callback: (data: { sequence: Sequence; frame: number; duration: number | null }) => void, scope?: any): { off(): void } | void;
        /** Fires when a held run continues (resumeCutscene() or a timed hold ending). */
        on(event: "sequence:resume", callback: (data: { sequence: Sequence; frame: number }) => void, scope?: any): { off(): void } | void;
        on(event: string, callback: Function, scope?: any): { off(): void } | void;
        off(event: string, callback: Function, scope?: any): void;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // DEBUG API (localhost only - for code execution)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Remote debug API - only available on localhost
     * Contains only exec() for security-sensitive code execution
     */
    const debug: {
        /** Execute arbitrary code (security sensitive, localhost only) */
        exec(code: string): any;
        /** Show help */
        help(): void;
    } | undefined;

    // ═══════════════════════════════════════════════════════════════════════════
    // SPACE / OWNERSHIP
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * True if the current user owns the current space.
     * @example
     * if (ArrivalSpace.isOwner()) showOwnerControls();
     */
    function isOwner(): boolean;

    /**
     * True if the current user can edit the current space — the owner, a site admin, a team or
     * per-space editor, or a seat holder (decided by the server when the space loads). Plugin-code
     * writes (setParam/setParams/save, createPlugin/reloadPlugin/removePlugin) persist only when true.
     * Requires VERSION ≥ 1.16.0.
     * @example
     * editButton.style.display = ArrivalSpace.canEditSpace() ? '' : 'none';
     */
    function canEditSpace(): boolean;

    /** Whether the space editor is open (any entity selected); always false for visitors. VERSION ≥ 1.29.0 */
    function isEditingSpace(): boolean;

    /** callback(isEditing) each time the space editor opens or closes. Returns unsubscribe. VERSION ≥ 1.29.0 */
    function onSpaceEditModeChanged(callback: (isEditing: boolean) => void): () => void;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLAYER — movement, physics, body
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Teleport the local player to a world position, optionally facing a direction.
     * Same path as the platform's own spawn/teleport (no physics sweep in between).
     * Returns false when there is no local player or the position is not finite.
     * @example
     * ArrivalSpace.teleportPlayer({ x: 0, y: 1, z: 5 }, { forward: { x: 0, y: 0, z: -1 } });
     */
    /** The space's content as the editor's Content panel lists it; getEntity(id) is the scene entity, data.hidden its eye. VERSION ≥ 1.37.0 */
    function getSpaceContent(): Array<{ id: string; type: string; name: string; folderId: string | null; data: Record<string, any> }>;
    /** The scene entity of a space entity (getSpaceContent, an `editor: "entity"` param), hidden ones too; null while there is none. VERSION ≥ 1.40.0 */
    function getEntity(id: string): pc.Entity | null;
    /** Show or hide a space entity in this client for this visit (not saved, not seen by others). A hidden entity loads when shown; a hidden folder still hides it. VERSION ≥ 1.40.0 */
    function setEntityVisible(id: string, visible: boolean): void;
    /** Something entering or leaving a space entity's trigger (collision shape without rigidbody); the local player is getPlayer(). Returns the unsubscribe. VERSION ≥ 1.40.0 */
    function onEntityTrigger(entity: pc.Entity, handlers: { enter?: (other: pc.Entity) => void; leave?: (other: pc.Entity) => void }): () => void;
    /** The content folders; a hidden folder hides its contents and sub-folders. VERSION ≥ 1.37.0 */
    function getContentFolders(): Array<{ id: string; name: string; parentId: string | null; hidden: boolean; order?: number }>;
    /** The annotations (the editor's info markers): text = what the popup shows; open/close in this client only (API 1.37.0). */
    function getAnnotations(): Array<{ id: string; text: string; position: { x: number; y: number; z: number }; folderId: string | null; entity: pc.Entity; readonly isOpen: boolean; open(): void; close(): void }>;

    /** The sound entities: one plays in range unless data.autoplay is false; play/pause/stop end range control for this visit, this client only. VERSION ≥ 1.37.0 */
    function getSounds(): Array<{ id: string; name: string; url: string; folderId: string | null; readonly playing: boolean; play(): Promise<void>; pause(): void; stop(): void; setVolume(volume: number): void }>;

    interface ScreenShare { gateId: string | null; kind: "screen" | "camera"; userName: string; socketId: string; isLocal: boolean; stream: MediaStream }
    /** The screen and camera shares live on the space's screen-share gates (DynamicGate, data.dynamicGate.screenShare); stream for the vibe's own muted <video> - the gate keeps showing it and playing its sound. VERSION ≥ 1.39.0 */
    function getScreenShares(): ScreenShare[];
    /** callback(getScreenShares()) whenever a share starts, ends, moves gate or gets a new stream (also possibly without a change). Returns the unsubscribe. VERSION ≥ 1.39.0 */
    function onScreenSharesChanged(callback: (shares: ScreenShare[]) => void): () => void;
    /** Share the local player's screen or camera to a screen-share gate, as clicking it does (call from a click: the browser asks). True once live; false when refused, cancelled or gateId is no screen-share gate. VERSION ≥ 1.39.0 */
    function startScreenShare(gateId: string, kind?: "screen" | "camera"): Promise<boolean>;
    /** End the local player's share of one kind, or all of them without a kind. VERSION ≥ 1.39.0 */
    function stopScreenShare(kind?: "screen" | "camera"): Promise<void>;

    /** Run callback once the space has finished loading (models, splats, colliders in, loading screen gone), on the next tick if it already has. Returns a cancel function. VERSION ≥ 1.37.0 */
    function onSpaceLoaded(callback: () => void): () => void;

    /** Where a player lands entering without a gate (default spawn point, else scene start); null before load. VERSION ≥ 1.29.0 */
    function getDefaultSpawnPoint(): { position: { x: number; y: number; z: number }; forward: { x: number; y: number; z: number } } | null;

    /** Teleport the local player to getDefaultSpawnPoint(), facing its direction. VERSION ≥ 1.29.0 */
    function teleportToSpawn(): boolean;

    /** A SpawnPoint entity's data (position on the ground; rotation {x: pitch, y: yaw} in degrees, yaw 0 faces -Z). */
    interface SpawnPointData {
        position: { x: number; y: number; z: number };
        rotation?: { x: number; y: number; z: number };
        isDefaultThirdPerson?: boolean;
        isDefaultFreeCam?: boolean;
        alwaysSnapBack?: boolean;
        hidden?: boolean;
        displayName?: string;
    }
    /** Add a spawn point; a default role set true moves from the others. Saved only when canEditSpace(), else this client until reload. VERSION ≥ 1.37.0 */
    function createSpawnPoint(options: SpawnPointData): Promise<{ id: string; entity: any; persisted: boolean } | null>;
    /** Change a spawn point; true once saved. VERSION ≥ 1.37.0 */
    function updateSpawnPoint(id: string, changes: Partial<SpawnPointData>): Promise<boolean>;
    /** Remove a spawn point; true once deleted on the server. VERSION ≥ 1.37.0 */
    function removeSpawnPoint(id: string): Promise<boolean>;

    /**
     * Raise or lower the floor the player walks on where the space has none of its own (a splat or a map
     * world: the invisible ground at height 0). A world Y, or `(x, z) => y` asked under the player every
     * frame so the floor follows the plugin's terrain; null: back to 0. A space with its own floor
     * collision is not changed. Last call wins. Returns release (the floor back at 0 unless replaced
     * since): call it in destroy(). VERSION ≥ 1.34.0
     * @example
     * this._releaseGround = ArrivalSpace.setGroundHeight((x, z) => this.terrainHeight(x, z));
     */
    function setGroundHeight(height: number | ((x: number, z: number) => number) | null): () => void;

    function teleportPlayer(
        position: ArrivalVec3Like,
        options?: {
            /** Horizontal look direction after the jump (Y ignored). */
            forward?: ArrivalVec3Like;
            /** Look direction in degrees (firstPersonView convention); alternative to `forward`. */
            azimuth?: number;
            /** Camera pitch in degrees, + looks up, clamped to -80..70. API 1.19.0 */
            elevation?: number;
        },
    ): boolean;

    /**
     * Set the physics world gravity. Default `{x: 0, y: -9.81, z: 0}`; a bare number sets the
     * vertical component only. Affects every dynamic body including the player — restore it
     * in `destroy()`.
     * @example
     * ArrivalSpace.setGravity(-1.62);  // Moon
     */
    function setGravity(gravity: number | ArrivalVec3Like): boolean;

    /** Get the physics world gravity. */
    function getGravity(): { x: number; y: number; z: number } | null;

    /** Jump height multiplier (1.0 = the room's default); scales the jump impulse. */
    function setPlayerJumpHeight(multiplier: number): void;

    /** The player's horizontal forward vector, from the avatar mesh facing (Y zeroed). */
    function getPlayerForward(): pc.Vec3 | null;

    /** The player's avatar mesh entity ("ReadyPlayerMe"), which carries the anim component. */
    function getPlayerMesh(): pc.Entity | null;

    /**
     * Enable or disable the player's collision capsule. Useful when the player is seated in a
     * vehicle and the capsule would interfere.
     */
    function setPlayerCollision(enabled: boolean): void;

    /**
     * Visually offset the player's avatar mesh without affecting physics — for animations that
     * sit too high or too low. Accepts `(x, y, z)` or a single Vec3-like. Pass `0, 0, 0` to reset.
     */
    function setPlayerAvatarOffset(offsetOrX: number | ArrivalVec3Like, y?: number, z?: number): boolean;

    /**
     * Set the global physics step rate for the whole world (not just this plugin).
     * Latest call wins.
     * @param stepHz Physics tick rate in Hz (e.g. 60, 120, 180). Default 60.
     * @param maxSubSteps Maximum Bullet substeps per frame; never below stepHz (one second of steps per frame).
     */
    function setPhysicsStepRate(stepHz?: number, maxSubSteps?: number): boolean;

    /**
     * Enable Bullet continuous collision detection on an entity's rigidbody, to stop fast
     * movers tunnelling through geometry. Requires a rigidbody with a backing Ammo body;
     * `radius` / `motionThreshold` default from the collision shape.
     */
    function enableContinuousCollisionDetection(
        entity: pc.Entity,
        options?: { radius?: number; motionThreshold?: number },
    ): boolean;

    // ═══════════════════════════════════════════════════════════════════════════
    // STANDING OBJECT
    // ═══════════════════════════════════════════════════════════════════════════

    /** The entity the player is currently standing on. */
    function getStandingObject(): pc.Entity | null;

    /**
     * Subscribe to standing-object changes. Returns an unsubscribe function.
     * Prefer `this.onStandingObjectChanged(...)` inside a vibe — that form auto-unsubscribes
     * when the vibe unloads.
     */
    function onStandingObjectChanged(
        callback: (current: pc.Entity | null, previous: pc.Entity | null) => void,
        scope?: any,
    ): () => void;

    /** Subscribe once to the next standing-object change. Returns a cancel function. */
    function onceStandingObjectChanged(
        callback: (current: pc.Entity | null, previous: pc.Entity | null) => void,
        scope?: any,
    ): () => void;

    /** Remove a standing-object listener registered with the same callback and scope. */
    function offStandingObjectChanged(
        callback: (current: pc.Entity | null, previous: pc.Entity | null) => void,
        scope?: any,
    ): void;

    // ═══════════════════════════════════════════════════════════════════════════
    // CAMERA TARGET
    // ═══════════════════════════════════════════════════════════════════════════

    /** Shared Y offset for first- and third-person camera targets. Call on state changes, not per frame. */
    function setCameraTargetHeightOffset(offsetY?: number): boolean;

    /** Third-person camera distance in world units, clamped to the current min/max zoom. */
    function setCameraTargetDistance(distance?: number): boolean;

    /** The current shared camera target Y offset. */
    function getCameraTargetHeightOffset(): number | null;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLAYER ANIMATION
    // ═══════════════════════════════════════════════════════════════════════════

    /** Animation states that can be overridden. */
    type PlayerAnimState = "Idle" | "Forward" | "Jumping" | "Signature1" | "Signature2" | "Signature3" | "Signature4";

    /**
     * Replace a character animation state by loading a GLB (or an avatar-catalog entry).
     * Persists across avatar reloads until cleared by passing `null`.
     * @example
     * await ArrivalSpace.setPlayerAnimation("Idle", "dancing.glb");
     * await ArrivalSpace.setPlayerAnimation("Idle", null); // restore
     */
    function setPlayerAnimation(
        state: PlayerAnimState | string,
        animationRef: string | null,
        options?: {
            /** Strip root-bone movement so the animation plays in place. Default true. */
            inPlace?: boolean;
            inPlaceBoneName?: string;
            inPlaceBoneTargetLocalPosition?: ArrivalVec3Like;
            /** Catalog gender override when `animationRef` is not a full URL. */
            gender?: string;
            /** Start the animation at this offset in seconds. Default 0. */
            startTime?: number;
        },
    ): Promise<boolean>;

    /**
     * Animation-speed multiplier for one state (multiplies the system's computed speed).
     * Pass null/undefined to delete the override.
     */
    function setPlayerAnimSpeed(state: PlayerAnimState | string, speed: number): void;

    /** Character movement speed multiplier (1.0 = default). Scales physics and walk animation together. */
    function setPlayerSpeed(multiplier: number): void;

    /**
     * Third person: the visitor's avatar faces where it walks ("movement", the default) or where the camera looks
     * ("view": it strafes). Other players see it. Set it back to "movement" in destroy(). API 1.50.0.
     */
    function setAvatarFacing(mode: "movement" | "view"): boolean;

    /**
     * Crouch ("crouch") or stand (null) an avatar on the Space's avatar locomotion (the Space setting "Avatar
     * Locomotion"). The animation only, and not sent to other players. API 1.50.0.
     * @param avatar a player's entity from net.getPlayers(); default the visitor's own
     * @returns true when the Space's animation set has that stance and plays it
     */
    function setAvatarStance(stance: "crouch" | null, avatar?: pc.Entity): boolean;

    // ═══════════════════════════════════════════════════════════════════════════
    // AVATAR
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Create a lightweight controllable NPC (avatar + animation + locomotion helpers).
     * Prefer `this.createNPC(...)` inside a vibe. Throws if the multiplayer remote-player
     * template is unavailable.
     */
    function createNPC(options?: Record<string, any>): Promise<any>;

    /** The avatar parts catalog (body, head, hair, top, bottom, footwear, …). */
    function getAvatarCatalog(gender?: "male" | "female"): Promise<{ baseUrl: string; categories: Record<string, any> } | null>;

    /** Available avatar animation file paths for a gender. */
    function getAvatarAnimationCatalog(gender?: "male" | "female"): Promise<string[] | null>;

    /** The current avatar's modular parts config. Null if the avatar is not parts-based (e.g. VRM). */
    function getAvatarConfig(): Promise<{ parts: Record<string, any>; tints: Record<string, any>; gender: string } | null>;

    /**
     * Change one or more avatar parts and re-render. Temporary (visual only) — does NOT save to
     * the user's profile — and local: other players keep seeing the saved avatar. Part ids come
     * from the catalog; set a part to null to remove it.
     * Call `resetAvatar()` in `destroy()` to undo.
     * @example
     * await ArrivalSpace.setAvatarParts({ headwear: "headwear-5.glb" });
     */
    function setAvatarParts(
        partsToSet: Record<string, string | null>,
        options?: { tints?: Record<string, any>; gender?: string },
    ): Promise<{ ok: boolean; error?: string }>;

    /**
     * Save a GLB avatar the vibe made (a combined outfit, a generated character) to the visitor's own
     * avatars, where they can wear it in any space: kept on its own skeleton, or none. The visitor is
     * asked first. Signed-in visitors only. `error`: "not signed in", "not a GLB", "declined", or the
     * upload's. Requires `ArrivalSpace.VERSION >= 1.45.0`.
     */
    /**
     * Another space's card, as a gate to it shows it: title, owner, visits and screenshot (null until it has one).
     * `space`: its id, link or a user's unique name. Null when there is no such space. VERSION >= 1.45.0
     */
    function getSpaceInfo(space: string): Promise<{
        spaceId: string; title: string; description: string; ownerId: string; ownerName: string;
        visits: number; screenshotUrl: string | null;
    } | null>;

    function saveAvatar(
        glb: ArrayBuffer | Uint8Array | Blob,
        options?: { name?: string },
    ): Promise<{ ok: boolean; avatarURL?: string; error?: string }>;

    /**
     * Show the local player as the avatar file at `url` to everyone in the space (later joiners
     * too) until `resetAvatar()`, a space switch or a change of the saved avatar. Not saved to the
     * profile. A whole avatar: a .glb with the platform's humanoid rig (Mixamo names are mapped)
     * plays the stock animations, other bone names don't animate; a URL ending in .vrm loads as VRM.
     * `fs.url()` URLs have no extension, so they load as .glb. Resolves false if the file did not
     * load (the saved avatar comes back). Requires `ArrivalSpace.VERSION >= 1.32.0`.
     * @example
     * ArrivalSpace.onEntityClick(this.entity, () => ArrivalSpace.setPlayerAvatar(ArrivalSpace.fs.url("assets/knight.glb")));
     */
    function setPlayerAvatar(url: string): Promise<boolean>;

    /**
     * Reset the avatar to the user's saved state. Call in `destroy()` after any temporary change.
     * After `setPlayerAvatar` the other players see the saved avatar again too.
     */
    function resetAvatar(): Promise<boolean>;

    // ═══════════════════════════════════════════════════════════════════════════
    // APP UI
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Show or hide the app's built-in UI ("UI Game Overlay" — HUD, overlays, name tags) for
     * immersive viewports.
     */
    function setAppUIVisible(visible: boolean, keepMobileControls?: boolean, options?: { restoreButton?: boolean }): void;

    // ═══════════════════════════════════════════════════════════════════════════
    // LIGHTING — splat lighting and probes
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Enable the center collision-mesh splat-light material so plugins can light splats from
     * the collision mesh. Also forces HDR post-effects.
     */
    function enableSplatLightMaterial(options?: Record<string, any>): boolean;

    /** A PlayCanvas light component, or an entity that owns one. */
    type LightLike = pc.Entity | { enabled?: boolean; layers?: number[]; [key: string]: any };

    /**
     * Wire a light so it also lights splats (adds the "AfterSplat" layer and enables the
     * splat-light material on it). Prefer this over wiring layers by hand.
     * @example
     * ArrivalSpace.addSplatLight(lightEntity.light);
     */
    function addSplatLight(light: LightLike, options?: Record<string, any>): boolean;


    /** Lighting payload used by `setLightProbe()` and localized probes. */
    interface LightProbeConfig {
        enabled?: boolean;
        priority?: number;
        primaryLight?: {
            direction?: ArrivalVec3Like;
            color?: string | ArrivalVec3Like;
            intensity?: number;
            shadowIntensity?: number;
        };
        environment?: {
            hdrUrl?: string | null;
            hdrEncoding?: "linear" | "rgbm" | "rgbp";
            rotation?: number;
            intensity?: number;
        };
        postEffects?: {
            saturation?: number;
            contrast?: number;
            brightness?: number;
            sharpness?: number;
            bloomIntensity?: number;
            bloomThreshold?: number;
        };
    }

    /** Handle returned by `createLocalizedLightProbe()`. */
    interface LocalizedLightProbe {
        update(config: LightProbeConfig): boolean;
        setPosition(position: ArrivalVec3Like): boolean;
        getPosition(): pc.Vec3 | null;
        setEnabled(enabled: boolean): boolean;
        destroy(): boolean;
    }

    /** Replace the base room lighting override. Pass null to clear and fall back to room lighting. */
    function setLightProbe(config?: LightProbeConfig | null): boolean;

    /** Create a positioned localized light probe. */
    function createLocalizedLightProbe(
        config: LightProbeConfig,
        position: ArrivalVec3Like,
    ): LocalizedLightProbe | null;

    // ═══════════════════════════════════════════════════════════════════════════
    // USER FILES  (stored under "plugins/<fileName>")
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Save a file to the current user's storage. Returns the uploaded URL, or false.
     * @example
     * const url = await ArrivalSpace.saveUserFile('my-plugin/settings.json', JSON.stringify(data));
     */
    function saveUserFile(fileName: string, data: string | ArrayBuffer | Blob, mimeType?: string): Promise<string | false>;

    /**
     * Load a file from the current user's storage (or another user's).
     * @example
     * const resp = await ArrivalSpace.loadUserFile('my-plugin/settings.json');
     * if (resp) { const data = await resp.json(); }
     */
    function loadUserFile(fileName: string, userId?: string): Promise<Response | false>;

    /** Delete a file from the current user's storage. */
    function deletePluginFile(fileName: string): Promise<boolean>;

    /** The public URL for a user file. */
    function getPluginFileURL(fileName: string, userId?: string): string | false;

    // ═══════════════════════════════════════════════════════════════════════════
    // PLAYER ATTACHMENT  (vehicles / mounts)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Attach the local player to an entity for multiplayer riding (vehicles, mounts). Handles
     * collision, camera, animations, mount broadcast and a sideband for the entity quaternion.
     * Only one local attachment at a time — returns null if already attached. Call the returned
     * `detach()` to restore collision/camera/animations. Every frame (after physics) the local
     * player is teleported to the seat and its avatar mesh takes the entity's rotation (times
     * meshEuler, smoothed by meshRotationLag). Remote clients track one rider per entity: a second
     * rider's mount replaces the first in onEntityAttachChanged, and any rider's dismount reports null.
     */
    function attachPlayerToEntity(
        entity: pc.Entity,
        options?: {
            /** Seat offset in entity local space. */
            offset?: ArrivalVec3Like;
            /** Animation overrides, e.g. `{ Idle: url, Forward: url }`. */
            animations?: Record<string, string>;
            disableCollision?: boolean;
            camera?: { heightOffset?: number; distance?: number };
            /** Sideband broadcast rate in Hz. Default 20. */
            rate?: number;
            /** Returns extra per-tick data, e.g. `{ steer, spd }`. */
            extra?: () => Record<string, any>;
            /** Returns a local visual mesh euler offset. */
            meshEuler?: () => { x: number; y: number; z: number };
            /** Visual mesh follow lag in seconds; 0 = instant. */
            meshRotationLag?: number | (() => number);
        },
    ): { detach: () => void } | null;

    /** The local player's current attachment state entry, if riding an entity. */
    function getLocalPlayerAttachment(): any | null;

    /** The entity the local player is currently riding, if any. */
    function getLocalAttachedEntity(): pc.Entity | null;

    /**
     * Listen for remote players mounting/dismounting an entity. The callback gets an info
     * object when mounted, or null when dismounted. Returns an unsubscribe function.
     */
    function onEntityAttachChanged(entity: pc.Entity, callback: (info: any | null) => void): () => void;

    // ═══════════════════════════════════════════════════════════════════════════
    // XR / PASSTHROUGH
    // ═══════════════════════════════════════════════════════════════════════════

    /** XR / passthrough controls. See the XR section of api-reference.md. */
    const xr: {
        /** True while an XR session is active. */
        readonly active: boolean;
        getState(): any;
        isAvailable(mode?: string): Promise<boolean>;
        enter(options?: Record<string, any>): Promise<boolean>;
        exit(): Promise<boolean>;
        onStateChange(callback: (state: any) => void): () => void;
        /** The VR laser's look; returns the release. A later call's keys win. VERSION >= 1.46.0 */
        setLaser(options: { color?: XrColor; cursorColor?: XrColor; width?: number; visible?: boolean }): () => void;
        /** The tracked hands' look, or a GLB in their place (bones named and turned like the WebXR joints); returns the release. VERSION >= 1.46.0 */
        setHands(options: { color?: XrColor; opacity?: number; model?: string | { left?: string; right?: string }; visible?: boolean }): () => void;
        /** The controller models, or a GLB at the grip in their place; returns the release. VERSION >= 1.46.0 */
        setControllers(options: { model?: string | { left?: string; right?: string }; visible?: boolean }): () => void;
    };

    /** '#rrggbb', { r, g, b } (0..1) or a pc.Color */
    type XrColor = string | { r: number; g: number; b: number } | pc.Color;

    // ═══════════════════════════════════════════════════════════════════════════
    // DIAGNOSTICS
    // ═══════════════════════════════════════════════════════════════════════════

    /** The buffered vibe log lines (what `this.log/warn/error` write). */
    function getVibeLogs(): any[];

    /** Clear the buffered vibe log lines. */
    function clearVibeLogs(): void;

}
