# Room Config — `space/room.json` schema (RoomInfo `data`)

Everything about a space's *appearance and behavior* lives in one place: the
`data` object of `space/room.json` (the `RoomInfo` entity, `type: "Simple"`).
This is what the in-app **Edit Space** panel writes, and what you edit as an
agent. This doc is the full field reference — look here before setting any room
field, and **never invent a key**: if it isn't listed here, it isn't read.

## The file

```json
{
  "id": "RoomInfo",
  "type": "Simple",
  "data": {
    "roomTitle": "My Space",
    "roomPrivacy": "Open",
    "wallColor": "#334455",
    "skyboxIntensity": 3,
    "framePosteffectParams": { "bloomEnabled": true, "bloomIntensity": 0.14 }
  }
}
```

Edit fields under `data`. Do **not** touch `state` (runtime-owned). On save the
change hot-applies to connected viewers without a reload.

## Conventions that will bite you

- **Colors** are hex strings, sometimes with 8-digit alpha (`"#00000033"`).
- **`framePosteffectParams`** is ONE nested object — all post-effect fields
  (tone mapping, bloom, brightness…) go inside it, never as top-level keys.
- **`enrichment`** is ONE nested object (discovery/SEO); the server shallow-merges
  it by top-level key, so preserve fields you don't intend to change.
- **Hide toggles store the inverse of their UI label.** The panel shows
  "Show Hub"; the key is `hideArchitecture` (`true` = hidden). All `hide*` keys
  work this way.
- **`gateTextColor` and `gateTitleColor` are set together** by one control — keep
  them equal unless you deliberately want them to differ.
- **Empty string clears** the geo fields (`geo*`) and most optional URLs.
- Colors like `wallColor`/`floorColor` have no fixed default — unset means the
  space **theme** value is used.

---

## 1. Identity & access  *(panel: General)*

| key | type | default | values | effect |
|---|---|---|---|---|
| `roomTitle` | string | `"Untitled"` | ≤50 chars; empty→`"Untitled"` | Space name (header, gate title, `document.title`, SEO) |
| `roomDescription` | string | `""` | ≤2048 chars; HTML rendered if it contains `<…>` | Description board / meta text |
| `roomPrivacy` | enum | `"Open"` | `Open` \| `Closed` \| `Link Only` | Visibility. `Closed`=owner only; `Link Only`=unlisted (Creator plan and up) |
| `roomPassword` | string | `""` | free text | Entry code; only meaningful with `Link Only`. Cleared if privacy leaves Link Only |
| `allowRemix` | bool | `false` | | Others may remix/duplicate the space |
| `allowVisitorPropertyView` | bool | `false` | | Registered visitors get a read-only properties panel *(valid key; no UI control in the current build)* |

**Plan-gated settings.** The server checks the space owner's plan on every RoomInfo write (in-app
editor, vibe, space agent, CLI, API). Plans in order: Essentials (free), Creator, Creator+, Business,
Business Premium (internally Business Plus), Enterprise; each includes everything below it.

| setting | needs |
|---|---|
| `roomPrivacy: "Link Only"` | Creator |
| `customAvatar` | Creator |
| `roomPassword` | Business |
| `disableBranding`, `customBrandingIcon` | Enterprise |

A write that switches one of these on without the plan keeps that key's stored value (a new space gets
`Closed` instead of Link Only), writes the rest, and reports `<setting> needs the <plan> plan, not
applied`. A setting the space already has stays after a downgrade. Outside room.json: the Space
Permissions panel (named editors and viewers) opens only for the owner on Business, Business Premium or
Enterprise; the full export of a space (with its files) and its offline copy need Creator or up.

---

## 2. Hub / architecture visibility  *(panel: Content › Hub, and Pro)*

| key | type | default | effect |
|---|---|---|---|
| `hideArchitecture` | bool | `false` | Hide the default hub (gates, stage, walls, ceiling, logo). Also disables wall collision (an invisible ground replaces the floor, §10). When hidden, the styling colors/textures below have nothing to act on. The 7 hub gates are part of the hub: this is the only key that hides them, all at once |
| `hideRoomTitle` | bool | `false` | Hide the large 3D room-title text; the hub's description board keeps its title (it goes with `hideArchitecture`) |
| `hideBackPortal` | bool | `false` | Hide the back navigation portal |
| `hideFeaturedPortal` | bool | `false` | Hide the featured portal |
| `hideHomePortal` | bool | `false` | Hide the home portal |
| `hideNavigationPortals` | bool | `false` | Hide the whole NavigationPortals group |
| `showGrid` | bool | `false` | Show the reference floor grid (auto-forced ON when the scene has no real entities) |
| `hideUI` | bool | `false` | Hide the entire client UI overlay for visitors *(reload-required)* |
| `hideRoomInfo` | bool | `false` | Hide the top-left space card (title, creator, description, stats) for everyone; it is back while editing |
| `hideBuildButton` | bool | `false` | Hide the lower-right **+** button and its prompt (the space agent's "Keep building", visitors' "Ask anything") outside edit mode |
| `hideControlsHint` | bool | `false` | The first-visit controls hint (WASD / mouse) does not open by itself; the (i) button still opens it. Touch devices never get it |

---

## 3. Colors, textures & branding  *(panel: Content › Hub)*

Colors are hex; textures/logos are image URLs (in a space workspace, an
`assets/<name>` token or a CDN URL).

| key | type | default | effect |
|---|---|---|---|
| `wallColor` | hex-color | theme | Hub wall tint |
| `wallTexture` | url | — | Hub wall texture map |
| `floorColor` | hex-color | theme | Stage/floor tint (also used by the copyright notice) |
| `floorTexture` | url | — | Stage/floor texture map |
| `glassColor` | hex-color | theme | Glass floors/ramps tint; the ramps' material is shared with the gates' description frames, which take it too |
| `ceilingColor` | hex-color | theme | Ceiling tint |
| `ceilingTexture` | url | — | Ceiling texture |
| `roomTitleColor` | hex-color | `#4d4d4d` | 3D room-title text color |
| `gateTextColor` | hex-color | `#4d4d4d` | Wall/gate body-text color |
| `gateTitleColor` | hex-color | `#4d4d4d` | Gate title color — **set to the same value as `gateTextColor`** |
| `logoURL` | url | — | Image on the hub back wall |
| `customFont` | url/string | — | Override font for title + gate text *(advanced; no UI control)* |
| `copyrightNotice` | string | — | Copyright text rendered on the floor *(advanced; no UI control)* |

---

## 4. Skybox  *(panel: Pro › Skybox)*

| key | type | default | values | effect |
|---|---|---|---|---|
| `skyboxImage` | url | — | image / `.hdr` | Skybox environment image, 2:1 equirectangular; its detail is width ÷ 360 px per degree (a 1080p view shows ~18 px per degree); empty = default env map |
| `skyboxType` | enum | `"infinite"` | `dome` \| `box` \| `infinite` | Projection geometry (`dome`/`box` also use `skyboxScale` + `skyboxTripodY`) |
| `skyboxHidden` | bool | `false` | | Hide the sky visually but keep it as a light source (good for black-bg splats) |
| `skyboxShadow` | bool | `false` | | With a `skyboxImage`: a shadow-catching ground plane (y = -0.02, ~30 m across) shows the scene's shadows on the sky's ground; it hides what lies below it, e.g. water under y = 0 |
| `skyboxIntensity` | number | `3` | 0–10 | Skybox / environment-light brightness *(same key appears in Lighting)* |
| `skyboxRotation` | number | `180` | 0–360 | Skybox Y-rotation (deg) |
| `skyboxScale` | number | `100` | ≥0 | Dome/box radius *(set via the HDRI upload dialog)* |
| `skyboxEncoding` | enum | — | `rgbe` \| `rgbm` \| `rgbp` | HDR encoding of the uploaded image *(HDRI dialog)* |
| `skyboxTripodY` | number | `0.1` | | Dome/box vertical-center offset *(HDRI dialog)* |

---

## 5. Lighting & shadows  *(panel: Pro › Lighting & Shadows)*

| key | type | default | values | effect |
|---|---|---|---|---|
| `stageLightType` | enum | `"point"` | `point` \| `directional` | Stage light type. `directional` disables `stageLightRange` and enables the cascade/range/quality controls |
| `stageLightIntensity` | number | `2.2` | 0–15 | Stage-light brightness |
| `stageLightRange` | number | `8` | 0–15 | Point-light range (ignored for `directional`) |
| `stageLightRotation` | number | `0` | 0–360 | Stage-light azimuth (deg) |
| `stageLightColor` | hex-color | per type | | Stage-light color *(advanced; no UI control)* |
| `stageLightElevation` | number | `-45` | | Directional-light elevation angle *(advanced; no UI control)* |
| `lightFadeIn` | number | `0` | 0–15 | Seconds the stage light fades in on load (welcome effect) |
| `lightFadeInFinal` | number | — | | Final point-light range after fade-in *(advanced)* |
| `envLightFinal` | number | `3.0` | | Final env/skybox intensity after fade-in *(advanced)* |
| `stageLightShadowIntensity` | number | `1.0` | 0–1 | Shadow darkness |
| `stageLightDirectionalShadowQuality` | number | `1024` | `512` \| `1024` \| `2048` \| `4096` | Shadow-map resolution *(directional only)* |
| `stageLightDirectionalShadowRange` | number | `10` | 1–100 | Shadow distance *(directional only)* |
| `stageLightDirectionalShadowCascades` | number | `1` | `1`\|`2`\|`3`\|`4` | Cascaded-shadow-map count *(directional only)* |

---

## 6. Post effects  *(panel: Pro › Post Effects — nested under `framePosteffectParams`)*

All of these are **sub-fields of the single `framePosteffectParams` object**, e.g.
`"framePosteffectParams": { "toneMapping": 3, "bloomEnabled": true }`.

| `framePosteffectParams.<field>` | type | default | values | effect |
|---|---|---|---|---|
| `hdrEnabled` | bool | `false` | | HDR pipeline (experimental; forces `gamma`=1 and widens bloom threshold to 0–3; may break transparency) |
| `toneMapping` | number | `3` (ACES) | `pc.TONEMAP_*`: ACES, LINEAR, FILMIC, HEJL, ACES2, NEUTRAL | Tone-mapping operator. **This is the live tone-mapping control** |
| `brightness` | number | `1.0` | 0–2 | Output brightness |
| `contrast` | number | `1.0` | 0.5–1.5 | Output contrast |
| `saturation` | number | `1.0` | 0–2 | Output saturation |
| `sharpness` | number | `1.0` | 0–2 | Output sharpening |
| `gamma` | number | `1.0` | 0.1–3 | Gamma (forced to 1 and disabled when `hdrEnabled`) |
| `bloomEnabled` | bool | `true` | | Enable bloom |
| `bloomIntensity` | number | `0.14` | 0–1 | Bloom strength |
| `bloomThreshold` | number | `0.9` | 0–1 (0–3 if HDR) | Luminance threshold for bloom |
| `bloomBlurLevel` | number | `4` | 1–8 | Bloom blur mip level |
| `bloomDebug` | bool | `false` | | Visualize the bloom buffer only |

> Legacy top-level `toneMapping` (string/number, default ACES) is still read at
> runtime but is **not** the control the panel uses — prefer
> `framePosteffectParams.toneMapping`.

---

## 7. Camera & movement  *(panel: Pro)*

| key | type | default | values | effect |
|---|---|---|---|---|
| `cameraFOV` | number | `60` | 20–120 | Camera field of view (deg) |
| `defaultCamera` | enum | `"third"` | `first` \| `third` \| `free` | Initial camera mode on load |
| `farClip` | number | — | | Camera far-clip distance *(advanced; no UI control)* |
| `moveSpeed` | number | `0.8` | 0.01–3 | Avatar movement speed |
| `jumpHeight` | number | `1.0` | 0.0–1.5 | Avatar jump-height multiplier (max real jump ≈ 1.25 m at 1.0) |
| `disableClickToWalk` | bool | `false` | | A click or tap on the ground doesn't walk there, no circle on it. Keys, joystick and the VR teleport stay. A vibe pauses it for a while with `ArrivalSpace.disableClickToWalk()` |
| `worldScale` | number | `0.7` | >0 | Scale the (real-size) avatar is shown at; a real 1 m is this many units, and everything in the space is sized to it — the hub architecture scales with it *(no UI control)*. Set when the space is created: new spaces get `1`, spaces from before the setting have none (= 0.7). **Never change it on an existing space** — placed content keeps its position and size, so it no longer fits |

---

## 8. Audio  *(panel: Pro › Audio)*

| key | type | default | values | effect |
|---|---|---|---|---|
| `introSoundURL` | url | `""` | audio file | Ambient / intro sound source |
| `introSoundLoop` | bool | `false` | | Loop the ambient sound |
| `introSoundVolume` | number | `1` | 0–1 | Ambient sound volume |

Voice chat *(panel: Pro › Multiplayer)*:

| key | type | default | values | effect |
|---|---|---|---|---|
| `disableVoiceChat` | bool | `false` | | No voice chat in the space *(reload-required)* |
| `voiceVolume` | number | `1` | 0–3 | Factor on everyone's voice |
| `voiceFalloff` | number | `1` | 0–3 | How fast voices fade with distance: 0 dB up to 2 m, −10 × this at 15 m, −35 × this at 60 m, silent past 100 m. `0`: equally loud everywhere, no 100 m limit |
| `voiceReverb` | number | `20` | 0–100 | Reverb on voices; none for a visitor who turned reverb off in their settings |

---

## 9. Avatar overrides  *(advanced; set by AI/import — no current UI control)*

The avatar of every visitor without one of their own: a visitor with a saved avatar keeps it, for themselves and for the others.

| key | type | effect |
|---|---|---|
| `customAvatar` | url | Avatar GLB for visitors without a saved avatar |
| `customAvatarIdle` | url | Idle animation clip |
| `customAvatarWalking` | url | Walk animation clip |
| `customAvatarJumping` | url | Jump animation clip |
| `customAvatarYRotation` | number | Spawn Y-rotation |
| `customAvatarScale` | number | Scale of the `customAvatar` mesh, nothing else: the player's capsule and camera keep their size; without `customAvatar` it does nothing |

---

## 10. Collision  *(advanced; no current UI control)*

| key | type | default | effect |
|---|---|---|---|
| `disableWallCollision` | bool | `false` | Disable hub wall collision (walls, ceiling) |
| `disableFloorCollision` | bool | `false` | No invisible ground (below) |
| `customCollisionBox` | object | — | Custom collision-box config |

**The invisible ground.** With `hideArchitecture` or `disableWallCollision` the hub's own collision is
off and an invisible ground takes its place: a static box (scene entity `groundCollision`, tag
`walkable`) 60 × 60 units with its top at y 0 (or at `ArrivalSpace.setGroundHeight`). It follows the
player: once they are more than 27 units from its centre along x or z it is rebuilt centred under them, so
what it covers changes as the player moves. `disableFloorCollision: true` means no ground at all. With
`hideArchitecture` and `disableFloorCollision` not `false`, it is also removed once the main asset's
collision mesh loads.

*(Main-asset collision — `noCollision` — is a per-space main-asset flag, see §14.)*

---

## 11. Performance / GPU textures  *(panel: Content › GPU Memory › GPU Textures; in Explore's editor: Editor Settings › Storage › GPU memory)*

Reduce VRAM use (not download size) by downscaling textures, separately per
platform.

| key | type | default | range | effect |
|---|---|---|---|---|
| `textureDividerMobile` | number | `1` | 1–8 | Downscale divisor for all textures on mobile (1 = off, 2 = half-res) |
| `textureDividerDesktop` | number | `1` | 1–8 | Same, desktop |
| `textureDividerQuest` | number | `0` | 0–8 | Same, Meta Quest headsets (0 = use `textureDividerMobile`) |
| `textureDividerVisionPro` | number | `0` | 0–8 | Same, Apple Vision Pro (0 = use `textureDividerMobile`) |
| `maxTextureSizeMobile` | number | `0` | 0–8192 | Hard cap on texture dimension on mobile (0 = unlimited) |
| `maxTextureSizeDesktop` | number | `0` | 0–8192 | Same, desktop |
| `maxTextureSizeQuest` | number | `0` | 0–8192 | Same, Meta Quest headsets (0 = use `maxTextureSizeMobile`) |
| `maxTextureSizeVisionPro` | number | `0` | 0–8192 | Same, Apple Vision Pro (0 = use `maxTextureSizeMobile`) |

Splat count (one budget for the whole space, per device preset):

| key | type | default | range | effect |
|---|---|---|---|---|
| `splatBudgets` | object `{ [preset]: number }` | per preset: `desktop-max` 8,000,000 · `desktop` 5,000,000 · `mobile-max` 1,750,000 · `mobile` 1,000,000 · `quest` 800,000 · `vision-pro` 2,000,000 | splat count; `0`/missing = the default | Most splats rendered at once on that device preset (LOD fills up to it). The preset in use is the main asset's `defaultDesktopPreset` / `defaultMobilePreset`, or `quest` / `vision-pro` on a headset when enabled |

---

## 12. Rendering backend  *(panel: Pro › Other)*

| key | type | default | effect |
|---|---|---|---|
| `unifiedSplats` | bool | `true` | Merge Gaussian splats into one renderer for correct sort/render *(reload-required)* |
| `useWebGPU` | bool | `false` | Request the WebGPU backend when supported *(applies on next page load)* |

Glass (glTF `KHR_materials_transmission`) refracts the scene behind it; that costs one full-frame copy per frame while such a model is loaded.

---

## 13. Content organization  *(panel: Content)*

| key | type | shape | effect |
|---|---|---|---|
| `contentFolders` | array | `[{ id, name, parentId?, order?, collapsed?, hidden? }]` | Folder tree that organizes entities in the Content list. A folder's `hidden:true` cascades to hide the entities it contains in-scene |

---

## 14. Main-asset (space GLB/splat) settings  *(advanced; mostly migrated to per-entity — see boundary note)*

These control the space's primary uploaded asset. Most are being migrated to
per-entity `data`, but are still read at the room level for legacy spaces.

| key | type | default | effect |
|---|---|---|---|
| `splatBounds` | object | — | Room-level splat clip bounds `{min_x,min_z,max_x,max_z,…}` *(legacy — new spaces use per-entity `data.splatBounds`)* |
| `splatBrightness` | number | `1.1` | Main-asset splat brightness *(legacy — copied once into the main asset entity's `data`; that value wins on load)* |
| `splatContrast` | number | `1.0` | Main-asset splat contrast *(legacy — same as `splatBrightness`)* |
| `splatDisableToneMapping` | bool | `false` | Disable tone-mapping on splats |
| `splatShadows` | bool | `false` | Splats cast shadows |
| `noAssetShadows` | bool | `false` | Main asset casts no shadows |
| `noCollision` | bool | `false` | Disable main-asset collision *(reload-required)* |
| `disableAnimationLoop` | bool | `false` | Don't loop main-asset animation *(reload-required)* |
| `animationIndex` | number | `0` | Which embedded animation to play |
| `rotateAssetSpeed` | number | `0` | Auto-rotate the main asset |
| `centerPosition` / `centerRotation` | `{x,y,z}` | — | Main-asset placement *(legacy; stripped on remix)* |
| `absolutePosition` | bool | — | Treat center pos/rot as absolute |

---

## 15. Scene  *(advanced; set by the AI agent / import)*

Room data no longer loads plugins (`plugins` / `addPlugin` were retired): a plugin is a vibe, placed as an entity.

| key | type | effect |
|---|---|---|
| `sceneObjects` | array | Programmatic scene-object instantiation args |
| `enableEntities` | array | `[name, enabled]` pairs to enable/disable named scene entities |
| `allowVisitorFiles` | bool | Lets logged-in visitors write [space files](api-reference.md#space-files-arrivalspacefs) inside their own `ArrivalSpace.fs.homedir()` (`visitors/<userId>`). Default off: only editors write. Set it when a vibe saves per-visitor data (API 1.17.0) |

> Prefer the normal entity workflow (`space/entities/*.json` +
> `space/plugins/*.mjs`) over these room-level hooks — see the main repo docs.

---

## 16. Enterprise & branding  *(panel: Pro › Enterprise — gated, but valid keys)*

| key | type | default | effect |
|---|---|---|---|
| `disableMultiplayer` | bool | `false` | Turn off realtime multiplayer *(reload-required)* |
| `disableBranding` | bool | `false` | Remove the arrival.space logo (leaves a small info icon) |
| `customBrandingIcon` | url | — | Icon replacing branding (bottom-left + loading screen) |

---

## 17. Discovery & SEO  *(editor currently code-disabled, but all keys are valid & read)*

The Discovery panel is compiled out (`SHOW_DISCOVERY_SEO = false`) in the current
build, but these keys are fully wired server-side (JSON-LD, recommendations). Two
storage shapes: a nested `enrichment` object and flat `geo*` keys.

**Any edit to `enrichment` should set `enrichment.manualEdit = true`** so the
automated AI-tagging batch skips the space.

### `enrichment` (nested object)

| `enrichment.<field>` | type | values | effect |
|---|---|---|---|
| `category` | string | `""`(auto) \| art, architecture, gaming, education, retail, music, social, showroom, simulation, nature, other | Discovery category |
| `tags` | string[] | free keywords | Search tags |
| `place` | object | `{ type, name }` | schema.org place |
| `place.type` | string | `""`(auto) \| Place, Museum, ArtGallery, Store, ShoppingCenter, Restaurant, Residence, LodgingBusiness, Park, Beach, Mountain, BodyOfWater, LakeBodyOfWater, RiverBodyOfWater, SeaBodyOfWater, Waterfall, LandmarksOrHistoricalBuildings, PlaceOfWorship, TouristAttraction, EventVenue, StadiumOrArena, PerformingArtsTheater, CivicStructure | JSON-LD place @type |
| `place.name` | string | free | Place display name |
| `manualEdit` | bool | | Locks out the AI-tagging batch (set `true` on any manual edit) |
| `visualDescription` | string | *AI-only* | AI screenshot-derived description — preserve, don't hand-edit |
| `tagsRaw` | string[] | *AI-only* | AI raw tags — preserve |
| `source` | object | *AI-only* | `{ model, promptVersion, enrichedAt, screenshotRef? }` provenance — preserve |

### Flat geo keys (top-level, creator-only)

| key | type | range | effect |
|---|---|---|---|
| `geoLatitude` | number | −90…90 | Real-world latitude → JSON-LD GeoCoordinates; used by map / 3D-tiles plugins. `""` clears |
| `geoLongitude` | number | −180…180 | Longitude. `""` clears |
| `geoAltitude` | number | metres (WGS84 ellipsoid) | Elevation / plugin "ground altitude". `""` clears |
| `geoAddress` | string | ≤300 chars | Human address label. `""` clears |

---

## 18. Screenshot  *(panel: Pro — Set Custom Screenshot)*

The space's screenshot is its picture on the loading screen, space tiles and shared links
(1200×630), and a 1024² picture in gate previews. Unless a custom one is set, both are captured
automatically (the gate preview with a wider, 120° view), from the first of:
`customScreenshotPosition` (position only — the view direction is the screenshot camera's fixed
default); the first camera keyframe of an autoplay cutscene that moves the camera (position,
direction, and its FOV for the 1200×630 shot); 1.1 m above the default third-person SpawnPoint that
isn't hidden, facing its yaw. A browser screenshot's URL is a picture too; it shows the app's own UI
unless the page was loaded with `ui: false`.

| key | type | default | effect |
|---|---|---|---|
| `customScreenshot` | bool, or a picture to set | — | `true`: the space shows its own picture, never replaced by an automatic capture. **Set it to a picture** — an `https://` image URL (an image the user attached, a web image) or an `assets/<name>` token — and when `space/room.json` is saved (space agent, arrival CLI) that picture, centre-cropped to fill 1200×630, becomes the screenshot (the gate preview is its middle square) and the stored value is `true`; a picture that can't be downloaded or read leaves room.json unsaved, with the reason. It is applied by the save that sets it; another picture value sets a new one. `false`: automatic screenshots again; the picture stays until the next capture, taken after an edit in the app or from the Share screen. In the app: Advanced tab › **Set Custom Screenshot** (pick an image and crop it; **Replace** / **Remove Custom Screenshot** once one is set; Remove takes a new screenshot right away) |
| `customScreenshotPosition` | `{x,y,z}` | — | Camera position automatic screenshots are taken from (unset: the cutscene keyframe or spawn point above) |

---

## NOT in room.json — these live on entities or elsewhere

Do not put these in `room.json`; they belong to individual entities or other
records. Setting them on `RoomInfo.data` does nothing.

- **LOD (streaming & generation)** — `LodSettingsEditor` / `LodGenerateSettingsEditor`
  write to the **main-asset / `UserModelEntity` entity's `data`**, not the room.
  Shape (the entity's `data.lodSettings`): `{ presets: { [name]: { range, lodBaseDistance,
  lodMultiplier, cullDistance, lodBehindPenalty, enabled,
  lcc2_quality, lcc2_environment } }, defaultDesktopPreset, defaultMobilePreset,
  enableDebugUI, colorizeLod, … }` (VR presets `quest` / `vision-pro`;
  `lcc2_quality` 0–100, default 80). A `splatBudget` in an entity's preset is
  not read: the splat budget is the room's `splatBudgets` (section 11). A preset's `cullDistance`
  (world units, `0`/unset = off) is applied by the platform to the streamed LOD tree: parts whose
  nearest point is farther than that from the camera are not drawn. Engine 2.22's gsplat component has no
  `cullDistance` of its own. Generation params `lodLevels`,
  `lodChunkCount`, `lodChunkExtent`, `lodEngine` are entity-level too.
- **Collision generation** — `collisionDensity`, `collisionTriangles`,
  `collisionVoxel`, `collisionRadius`, `collisionMinOpacity`, `collisionMaxScale`
  → entity `data`.
- **Model shadows** — entity `data.noAssetShadows: true`: a placed model casts no shadows (a
  video plane neither casts nor receives them). The room's `noAssetShadows` is the main asset's only.
- **Model collision on/off** (the editor's "Enable Collision") — entity `data`:
  `noCollision: true` turns it off; a GLB above the editor's vertex limit gets no
  collider unless `allowHighPolyCollision: true` (the toggle sets both). `collisionUrl`: a GLB
  loaded as the entity's collider (a splat's generated collision mesh, or one for a model); not
  read with `noCollision: true`, on an image or cutscene, or when the entity has a `data.collision`
  shape.
- **Content folder** — an entity's folder is `data.folderId`, the id of an entry in the room's
  `contentFolders` (section 13); a `folderId` beside `data` is not read. What
  `ArrivalSpace.getSpaceContent()` returns has it at the top level.
- **Transparent Depth Prepass** (the editor's toggle of that name) — entity `data`:
  `transparentDepthPrepass: true` draws a GLB's texture-transparent parts only where
  they are its front-most layer, so the model doesn't show its own far side or
  inside through itself (Blender's "Transparency Overlap" off). Parts with one
  overall opacity and no alpha texture (plain glass) are not affected.
- **Per-entity model settings** — brightness/contrast/tone-map/`videoURL`/
  `animationIndex`/`doubleSided`/`autoPlay`/`loop`/etc. → the entity's own `data`
  (`space/entities/<id>.json`).
- **Spawn points** — `SpawnPoint` entities, not `room.json`. Full schema in the
  ["Spawn points" section](#spawn-points-spawnpoint-entities) below.
- **Navigation portals** — the Back / Home / Featured portals are `NavigationPortal`
  entities with fixed ids; only their placement lives there. Their visibility stays in
  `room.json` (`hideBackPortal` / `hideHomePortal` / `hideFeaturedPortal`). See the
  ["Navigation portals" section](#navigation-portals-navigationportal-entities) below.
- **Domain / URL** — `domainData.domain` / `domainData.alias` → the DomainInfo
  record.
- **Git binding** — `gitRepoName` / `gitUser` → written by the Versioning panel.
- **Space pin/hide** — `pinned` / `hidden` → set through other endpoints.

---

## Spawn points (`SpawnPoint` entities) {#spawn-points-spawnpoint-entities}

Where visitors appear when they enter the space. Each spawn point is a normal
entity (`space/entities/<id>.json`) with `"type": "SpawnPoint"` — create, move,
or delete them like any other entity. There is **no spawn field in `room.json`**
(the old singular `roomData.spawnPoint {x,y,z,azimuth}` survives only as a
read-only fallback for spaces that never adopted the entities — never write it).

```json
{
  "id": "<uuid>",
  "type": "SpawnPoint",
  "data": {
    "position": { "x": 0, "y": 0, "z": 4 },
    "rotation": { "x": 0, "y": 180, "z": 0 },
    "isDefaultThirdPerson": true,
    "isDefaultFreeCam": false,
    "alwaysSnapBack": false,
    "hidden": false,
    "displayName": "Main entrance"
  }
}
```

| key | type | default | effect |
|---|---|---|---|
| `position` | `{x,y,z}` | — | Where the avatar's character-controller root lands — **on the ground**, not eye level. A free-cam spawn recorded from the flying camera is at eye/camera height instead (see `capturedIn`) |
| `rotation.y` | number (deg) | `180` | Facing azimuth/yaw. **0° faces −Z**, 90° faces −X (forward = `(−sin y, 0, −cos y)`) |
| `rotation.x` | number (deg) | `0` | Look pitch, positive = up. Only meaningful for free-cam spawns; avatars always spawn upright |
| `rotation.z` | number | `0` | Always 0 |
| `isDefaultThirdPerson` | bool | first spawn point: `true` | The spawn used in normal avatar/third-person mode. **Exclusive — at most ONE spawn point may have it `true`**; clear it on the old holder when moving the role |
| `isDefaultFreeCam` | bool | first spawn point: `true` | The spawn used when the space opens in free camera. Same exclusivity rule. Falls back to the third-person spawn if none has it |
| `alwaysSnapBack` | bool | `false` | Opt-in: teleports the avatar back to this spawn on **every free-cam exit**, not just on space load |
| `capturedIn` | `"avatar"` \| `"freeCam"` | — | Which rig recorded the position: `"avatar"` = character root on the ground, `"freeCam"` = detached camera at eye level. Set it to match how you derived the coordinates |
| `hidden` | bool | `false` | `true` deactivates the spawn point (skipped when picking where to spawn) without deleting it. Visitors never see a spawn point either way — its marker shows only to people who can edit the space |
| `displayName` | string | `"Spawn Point"` | Editor-facing label only |

If a space has **no** (visible) SpawnPoint entity and no legacy fallback, the
client uses its built-in default. To "set the spawn point here", create (or
move) a SpawnPoint entity at the target position with `isDefaultThirdPerson:
true` — making sure no other visible spawn point still holds that flag.

---

## Navigation portals (`NavigationPortal` entities) {#navigation-portals-navigationportal-entities}

The three navigation portals of the standard scene — **Back**, **Home** and
**Featured** — are static scene objects, but the creator can move and turn them.
Their placement is stored as a `NavigationPortal` entity with a **fixed id** per
portal; the row only exists once the portal was moved or renamed. Never create
portals with other ids, and never delete these rows to "remove" a portal —
deleting only resets it to the scene default.

| id | `data.kind` | hidden by (`room.json`) |
|---|---|---|
| `portal-back` | `"back"` | `hideBackPortal` |
| `portal-home` | `"home"` | `hideHomePortal` |
| `portal-featured` | `"featured"` | `hideFeaturedPortal` |

```json
{
  "id": "portal-back",
  "type": "NavigationPortal",
  "data": {
    "kind": "back",
    "position": { "x": -2.5, "y": 0, "z": 6 },
    "rotation": { "x": 0, "y": 90, "z": 0 },
    "displayName": "Exit"
  }
}
```

| field | type | default | notes |
|---|---|---|---|
| `kind` | `"back" \| "home" \| "featured"` | — | Fixed per id; do not change |
| `position` | `{x,y,z}` | scene default | World position. Omit both transform fields to restore the default placement |
| `rotation` | `{x,y,z}` | scene default | Only `y` (yaw) is used — portals always stay upright |
| `displayName` | string | "Back Portal" etc. | Editor-facing label only |
| `folderId` | string | — | Content-list folder |

Visibility is **not** an entity field: use `hideBackPortal` / `hideHomePortal` /
`hideFeaturedPortal` in `room.json` (`hideNavigationPortals` hides all three).

---

## Maintenance

This reference is derived from the live edit-panel source and the client
consumers; it can lag when new fields ship. Authoritative sources to re-sync from:

- Master type: `react-ui/src/space-overlay/creator-profile/CreatorProfileTypes.ts`
  (`RoomData` interface).
- Defaults: `react-ui/src/space-overlay/CreatorBadge/CreatorBadgeEditMode/DefaultValues.ts`.
- Panels: `react-ui/src/space-overlay/CreatorBadge/CreatorBadgeEditMode/CreatorBadgeEditModePanels/*`
  and `react-ui/src/arrival.space-components/MoreSettings/*`.
- Consumers (effects/defaults): `scripts/custom-travel-center.js` (`updateRoomFromData`
  and its `update*` methods), `scripts/local-lighting-controller.js`,
  `scripts/ply-asset.js`.
