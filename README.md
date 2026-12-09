# DON'T LOOK BACK

A first-person psychological horror game that runs in the browser. Three.js for the world, Web Audio for the sound, no downloaded assets: every texture is drawn procedurally on a canvas and every sound is synthesised at runtime.

**Phase 1 — Level 1: The Abandoned Apartment.** The foundation plus one complete level, built so Levels 2-5 can be added without rewriting anything.

## Play

Open the GitHub Pages link, click **New Game**, and click once on the game to capture the mouse.

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Shift | Sprint (uses stamina) |
| C / Ctrl | Crouch (quieter, harder for it to see you) |
| F | Flashlight on / off |
| E | Interact, open, read, pick up |
| Q | Hide in a wardrobe / come out |
| Esc | Pause |

Headphones recommended: the soundscape is positional, and most of the fear is in the audio.

## What is in this build

- **Level 1**: 25 rooms across seven apartments, a maintenance room, a lobby with an elevator, and Room 404. Nine working doors, five readable documents, keys, a breaker panel, wardrobes you can hide in.
- **Stalker AI**: a real state machine (patrol / investigate noise / search / chase / lose track). It hears you sprint, it sees your flashlight, and it does not know where you are when it cannot see or hear you. It opens doors on its way.
- **Player systems**: walk / sprint / crouch with stamina, a battery-draining flashlight with pickups, raycast interaction, hiding, objectives, checkpoints, localStorage save.
- **Audio**: Web Audio only. Positional creaks, pipes and footsteps through PannerNodes, a heartbeat that follows the danger, an adaptive tension director, and silence between events.
- **Rendering**: procedurally generated PBR-ish materials (concrete, plaster, wallpaper, tile, wood, rust) with bump and roughness maps, a shadow-casting flashlight, fog, dust in the beam, film grain, chromatic aberration, colour grading and vignette.
- **Settings**: quality presets (Low / Medium / High / Ultra) plus separate shadows, fog and post-effect toggles, audio buses, mouse sensitivity, FOV, framerate cap, FPS readout and an auto-adjust that drops the preset if the frame rate stays low.

## Not in this build

- Levels 2-5 (hospital, flooded sublevel, infinite hotel, final sanctuary) are not built. The level data, builder and AI are structured so they can be added.
- No audio files, no downloaded models, no textures: everything is generated, so the visual style is stylised realism, not photogrammetry.
- No subtitles, no controller support, no mobile controls (desktop keyboard and mouse, as briefed).

## Structure

```
index.html          UI shell, menus, HUD, documents
src/main.js         bootstrap, game loop, state machine, interactions, saves
src/leveldata.js    Level 1 as data: rooms, doors, props, lights, items, documents
src/builder.js      turns level data into geometry, materials, lights, colliders
src/player.js       movement, collision, stamina, flashlight, interaction ray
src/enemy.js        the Stalker: senses, navigation graph, state machine
src/audio.js        the whole soundscape, synthesised
src/postfx.js       film grain, chromatic aberration, grading, bloom
src/ui.js           menus, HUD, settings
src/events.js       scripted supernatural events
src/textures.js     procedural canvas textures
src/save.js         localStorage save and settings
vendor/             Three.js r160, vendored (no CDN at runtime)
```
