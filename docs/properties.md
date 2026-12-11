# Properties

Properties are values on your plugin that appear in the Arrival.Space editor UI.

## Basic Usage

Simply declare class properties with default values:

```javascript
export class MyPlugin extends ArrivalScript {
    
    speed = 5;              // number → slider/input
    isEnabled = true;       // boolean → toggle
    label = "Hello";        // string → text field
}
```

The UI automatically detects the type from the default value.

## Supported Types

| Type | Default Value | UI Component |
|------|---------------|--------------|
| `number` | `5` | Numeric input with drag |
| `boolean` | `true` | Toggle switch |
| `string` | `"text"` | Text field |
| `color` | `"#ff0000"` | Color picker (hex format) |
| `vec3` | `{ x: 0, y: 1, z: 0 }` | X/Y/Z numeric inputs with drag |

### Color Values

String values in hex color format are automatically shown as color pickers:

```javascript
export class MyPlugin extends ArrivalScript {
    
    color = "#ff0000";           // → Color picker (red)
    tint = "#00ff00";            // → Color picker (green)
    background = "#ffffff80";    // → Color picker with alpha
}
```

Supported formats:
- `#rgb` - Short format (e.g., `"#f00"` for red)
- `#rrggbb` - Standard format (e.g., `"#ff0000"`)
- `#rrggbbaa` - With alpha (e.g., `"#ff000080"` for 50% transparent red)

### Vec3 Values

Objects with `x`, `y`, `z` number properties are shown as vec3 inputs:

```javascript
export class MyPlugin extends ArrivalScript {
    
    rotation = { x: 0, y: 45, z: 0 };    // → X/Y/Z inputs
    offset = { x: 0, y: 1, z: 0 };       // → X/Y/Z inputs
}
```

You can drag on the X/Y/Z labels to scrub values quickly.

## Property Schema (Optional)

For more control, add a `static properties` object with hints:

```javascript
export class MyPlugin extends ArrivalScript {
    
    speed = 45;
    height = 1.0;
    label = "Hello";
    
    // Optional: UI hints
    static properties = {
        speed: { 
            title: 'Rotation Speed',    // Display name
            min: 0,                      // Minimum value
            max: 360,                    // Maximum value
        },
        height: { 
            title: 'Bounce Height',
            min: 0, 
            max: 10 
        },
        label: {
            title: 'Display Text'
        }
    };
}
```

## Schema Options

### For Numbers

```javascript
static properties = {
    speed: {
        title: 'Speed',           // Display name in UI
        min: 0,                   // Minimum allowed value
        max: 100,                 // Maximum allowed value
        step: 0.5,                // Increment while dragging (default: 0.01)
    }
};
```

### For Strings

```javascript
static properties = {
    mode: {
        title: 'Mode',
        options: ['off', 'low', 'high'], // dropdown
    }
};
```

You can also use labeled options:

```javascript
static properties = {
    lightType: {
        title: 'Light Type',
        options: [
            { label: 'Cone', value: 'cone' },
            { label: 'Point', value: 'point' },
        ],
    }
};
```

`multiline: true` shows a text area instead of a single line (a value that already
holds a line break gets one too):

```javascript
static properties = {
    message: { title: 'Message', multiline: true },
};
```

### For Booleans

```javascript
static properties = {
    isEnabled: {
        title: 'Enable Effect',
    }
};
```

### For File Uploads

Set `editor: 'asset'` on a string property to render an upload field in the
editor instead of a plain text input. The stored value is the CDN URL of the
uploaded file. Use this for GLB models, textures, audio, etc.

```javascript
export class MyPlugin extends ArrivalScript {

    modelUrl = '';
    textureUrl = '';

    static properties = {
        modelUrl:   { title: 'Model (GLB)', editor: 'asset' },
        textureUrl: { title: 'Texture',     editor: 'asset' },
    };
}
```

The user can either upload a file or paste an external URL. See
`examples/glb-model.mjs` and `examples/cloth-physics.mjs` for full plugins
that load GLBs and textures from `editor: 'asset'` URLs at runtime.

#### Restricting file types

Add an `accept` declaration of file extensions to limit which files the upload
picker offers. Without it, the picker accepts any supported asset type (models,
splats, images, audio, video, documents). Extensions are case-insensitive and
the leading dot is optional. `accept` may be an array, or a single/comma-
separated string.

```javascript
static properties = {
    modelUrl:  { title: 'Model', editor: 'asset', accept: ['.glb', '.gltf'] },
    splatUrl:  { title: 'Splat', editor: 'asset', accept: ['.ply', '.sog', '.spz'] },
    audioUrl:  { title: 'MP3 File', editor: 'asset', accept: '.mp3' },
};
```

This only filters the file picker / drag-and-drop in the editor — pasting an
external URL is still allowed, so validate the URL at runtime if it matters.

### For Entity References

Set `editor: 'entity'` on a string property to render an **entity picker**. The
stored value is the picked entity's id, which you resolve to a live entity at
runtime (e.g. `ArrivalSpace.getEntity(id)`, or `ArrivalSpace.getCutsceneScript(id)`).
Restrict the list with `filterTypes`:

```javascript
cutsceneEntityId = "";
soundEntityId = "";

static properties = {
    cutsceneEntityId: { title: "Cutscene", editor: "entity", filterTypes: ["cutscene"] },
    soundEntityId:    { title: "Sound",    editor: "entity", filterTypes: ["custom-sound-entity"] },
};
```

`filterTypes` accepts a single string or an array — combine several to allow
more than one kind. Valid values:

- `"all"` — every pickable entity. This is the default, and also the fallback
  if every value you pass is unrecognized.
- Model (`UserModelEntity`) subtypes, matched against the entity's `dataType`:
  `"glb"`, `"splat"`, `"image"`, `"cutscene"`, `"plugin"`.
- Top-level entity types: `"custom-sound-entity"`, `"annotation"`, `"voicey"`,
  `"dynamic-gate"`, `"center-asset"`.
- `"camera"` — also offers the room's main camera. When the camera is chosen the
  stored value is a reserved camera id rather than a scene entity, so it won't
  resolve to a real entity — special-case it if you allow `"camera"`. (Cutscene
  camera tracks are keyed `"main-camera"` in `data.entities`, see
  `cutscenes-via-mcp.md`; the picker likely stores the same id — verify before relying on it.)

The stored id may be empty `""` (nothing picked / cleared) or point at an entity
that hasn't loaded yet, so always guard for `null` after resolving it.

See `examples/floating-cutscene-button.mjs`, `examples/firework-marker-fx.mjs`,
and `examples/sound-press-button.mjs`.

### For Action Buttons

Set `editor: 'action'` to render a **button** in the editor instead of a value
field. The schema key is the name of a method on your plugin — pressing the
button calls that method. Use it for "Play", "Reset", or "Rebuild" style
editor actions.

```javascript
static properties = {
    playCutscene: { title: "Play Cutscene", editor: "action" },
};

playCutscene() {
    // runs when the editor button is pressed
}
```

### For Lists (Arrays)

An array-valued property renders as a **growable list**: a `+` button adds a
row and each row has a trash button.

Each row is edited with the same editor the single value would get. A plain
array default is enough — no schema entry needed:

```javascript
export class MyPlugin extends ArrivalScript {

    tags = ["red", "blue"];               // → list of text rows
    waypoints = [{ x: 0, y: 1, z: 0 }];   // → list of vec3 rows
}
```

The row editor is picked from `editor`, then `itemType`, then the type of the
first value found (current value, else the default). Supported row editors:
vec3, color (`#rrggbb` strings and `{ r, g, b }` objects), number, boolean,
entity picker (`editor: 'entity'`), asset upload (`editor: 'asset'`), text.

```javascript
export class MyPlugin extends ArrivalScript {

    groupEntities = [];
    textures = [];
    waypoints = [{ x: 0, y: 1, z: 0 }];

    static properties = {
        groupEntities: { title: "Entities", editor: "entity", array: true,
                         filterTypes: ["glb", "splat"] },
        textures:      { title: "Textures", editor: "asset", array: true,
                         accept: ['.png', '.jpg'] },
        waypoints:     { title: "Waypoints", min: -50, max: 50, step: 0.1 },
    };
}
```

Schema options for lists:

- `array: true` — force list rendering. Only needed when the default is **not**
  already an array (e.g. the property starts as `null`).
- `itemType` — row editor when the list starts **empty**, so there is nothing to
  infer from: `'vec3' | 'color' | 'number' | 'boolean' | 'asset' | 'entity'`.
  Without it an empty list falls back to text rows.
- `maxItems` — disables `+` once the list reaches this length.
- `min` / `max` / `step`, `filterTypes`, `accept` apply per row, exactly as they
  do for the single-valued version of that editor.

```javascript
export class MyPlugin extends ArrivalScript {

    spawnPoints = [];   // empty → say what a row is

    static properties = {
        spawnPoints: { title: 'Spawn Points', itemType: 'vec3', maxItems: 8 },
    };
}
```

Rows are written back as a new array, so read the property normally:

```javascript
onPropertyChanged(name) {
    if (name === 'waypoints') this._rebuildPath(this.waypoints);
}
```

See `examples/visibility-groups.mjs`.

## Conditional Fields

`enabledBy` greys a field out while another parameter is off; `visibleBy` hides it.
Both name a parameter of the same plugin, `!name` for its opposite. "On" means truthy
(a `true` boolean, a non-empty string, a number other than 0).

```javascript
static properties = {
    showPath:  { title: 'Show path' },
    waypoints: { title: 'Waypoints', itemType: 'vec3', visibleBy: 'showPath' },
    paused:    { title: 'Paused' },
    speed:     { title: 'Speed', min: 0, max: 10, enabledBy: '!paused' },
};
```

## Grouping

`group` puts a parameter under a collapsible header of that name in the editor. Groups appear in the order they are first used; parameters without a `group` are listed first.

```javascript
static properties = {
    chassisScale: { title: 'Scale',  min: 0.1, max: 5, group: 'Chassis' },
    wheelRadius:  { title: 'Radius', min: 0.05, max: 1, group: 'Wheels' },
    wheelScale:   { title: 'Scale',  min: 0.1, max: 5, group: 'Wheels' },
};
```

## attribute()

`attribute(defaultValue, options)` takes every key of this page (`title`, `min`,
`max`, `step`, `options`, `editor`, `itemType`, `maxItems`, `multiline`,
`enabledBy`, `visibleBy`, `group`, ...) next to its sync settings (`sync`,
`authority`, `throttle`, `onChange`):

```javascript
speed = attribute(2, { title: 'Speed', min: 0, max: 10, enabledBy: '!paused', sync: true });
```

## Reserved Names

Do not use built-in script property names as plugin parameters. In particular, avoid:

- `enabled` (most common issue)
- `app`
- `entity`

Use custom names such as `isEnabled`, `featureEnabled`, or `enabledByDefault`.

## Runtime Dropdown Updates

You can update dropdown options dynamically from your script:

```javascript
async initialize() {
    const choices = ['', 'walking.glb', 'idle.glb'];
    this.setParamOptions('idleAnimation', choices, false);
    this.setParamOptions('walkAnimation', choices, false);
    this.refreshParamSchema();
}
```

### For Vec3

```javascript
static properties = {
    rotation: {
        title: 'Rotation Speed',
        min: -360,                // Min for all components
        max: 360,                 // Max for all components
        step: 1,                  // Step increment (default: 0.1)
    }
};
```

## Private Properties

Properties starting with `_` are **not** shown in the UI:

```javascript
export class MyPlugin extends ArrivalScript {
    
    speed = 5;           // ✅ Shown in UI
    _time = 0;           // ❌ Hidden (private)
    _cache = null;       // ❌ Hidden (private)
    
    update(dt) {
        this._time += dt;  // Use for internal state
    }
}
```

## Runtime Updates

When a user changes a property in the editor UI, your plugin is updated automatically. Use `onPropertyChanged()` to react immediately:

```javascript
export class MyPlugin extends ArrivalScript {
    
    color = "#ff0000";
    size = 1.0;
    
    /**
     * Called when a property is changed in the editor.
     * Use this to update your visuals in real-time.
     */
    onPropertyChanged(name, value, oldValue) {
        if (name === 'color') {
            this._updateColor();
        } else if (name === 'size') {
            this._updateSize();
        }
    }
    
    _updateColor() {
        // Update material, UI, etc.
    }
    
    _updateSize() {
        // Resize elements
    }
}
```

**Important:** Property values update immediately, but `onPropertyChanged()` is where you should handle rebuild/reconfigure work.

## Complete Example

```javascript
/**
 * Floating Object Plugin
 * Makes an object float up and down smoothly.
 */
export class FloatingObject extends ArrivalScript {
    
    // Properties (shown in editor)
    height = 0.5;
    speed = 2;
    isEnabled = true;
    
    // Schema for better UI
    static properties = {
        height: { title: 'Float Height', min: 0, max: 5 },
        speed: { title: 'Float Speed', min: 0, max: 10 },
        isEnabled: { title: 'Enable Floating' }
    };
    
    // Private state
    _time = 0;
    _startY = 0;
    
    initialize() {
        this._startY = this.localPosition.y;
    }
    
    // React to property changes in real-time
    onPropertyChanged(name, value, oldValue) {
        // No rebuild needed for these properties - they're read in update()
        // But you could add visual feedback here if desired
    }
    
    update(dt) {
        if (!this.isEnabled) return;
        
        this._time += dt;
        
        const pos = this.localPosition;
        pos.y = this._startY + Math.sin(this._time * this.speed) * this.height;
        this.localPosition = pos;
    }
}
```
