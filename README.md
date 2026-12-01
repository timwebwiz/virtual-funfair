# Virtual Funfair

Multiplayer 3-D funfair (Node + WebSocket server, Three.js client). Run: `npm install && npm start`, open http://localhost:3000.

Controls: WASD/arrows/joystick move · E shout · F faint · H injured · C severe emergency (touch buttons provided).
Features: photo-based avatars, NPC security/medics/maintenance/visitors with pathfinding, first aid stations, ambulance and hospital, litter and ride repairs, player collision. Extra keys: R call maintenance, L drop litter. Avatar: customize look, clothing, accessories, height (cm) and build with M or the 🎨 button (saved locally). Movement is camera-relative: drag to orbit, wheel to zoom, Shift sprint, Space jump.

The customizer offers optional skeleton, muscle and organ previews. These are simplified generic illustrations, not player-specific anatomy or medical models; they are not shown in the game or shared with other players. The photo supplies a face crop and approximate colours, not a 3-D reconstruction. Animated, adjustable-colour eyes are overlaid on both photo and non-photo faces.

Customize skull size and shape, chin size and shape, eye size, nose and ear sizes and shapes, shoulder and hip width, facial details, hairstyles and walking style, and select an idle gesture or disable it. Use **Face close-up** in the preview to see facial changes. Hair and accessories follow the skull shape; a selected 3-D nose also appears over a photo face. Turn off **Use photo face** to retain the uploaded photo for later without displaying it. The preview can demonstrate walking, greetings and idle gestures.

Eyes have glossy corneas that reflect the nearby scene and lights, and the animated mouth has modeled lips, including on photo faces. Reflections are a periodically refreshed, low-resolution approximation shared by avatars around the local player, not individual real-time reflections.

The **Eyelids** slider sets the eyes anywhere from closed to fully open. Sleep closes them temporarily and restores the chosen setting afterward.

Use the 😀/X emote menu to wave, nod, shake your head, shrug, point, make a fist, beckon or clap. Q shakes your head and K makes a fist; pointing follows your facing direction. Beckoning can invite a nearby available visitor NPC to approach; other players choose how to respond. Avatars look toward nearby players or NPCs, with eye gaze and head direction shared with other players.

Avatars use a stylized articulated rig: elbows, knees, waist, fingers and thumbs bend during movement and gestures. This is a procedural approximation, not a realistic anatomical or muscle simulation.

Long hair and ponytails use lightweight simulated locks that react to avatar movement and an illustrative breeze. Rain gradually darkens and damps hair; it dries gradually afterwards. Head and torso volumes, the ground and park obstacle footprints provide approximate collision, not strand-level or detailed environmental physics. Shorter styles stay attached to the head. Try wind or rain in the customizer's weather preview.

Use **Activities** to sit, lie down, sleep or kneel (move to stand), or crawl while moving until you choose **Stand**. Walk into the marked pool to swim and walk out to leave; put down crates before entering. At the marked climbing frame, choose **Climb frame**, use W/up and S/down (or the joystick) to ascend and descend, and choose **Stand** to return to its foot. Food, drinks, restroom, target game and ball game are at labeled plaza facilities; care actions complete after four seconds and are cancelled by moving. The games use a timing meter and award XP for a hit. Visit a labeled ride entrance to board an open Ferris wheel or carousel; choose **Stand / cancel / leave ride** to exit. If a ride closes, riders are returned to its entrance.

Food, water, comfort and rest decrease during play and affect stamina drain and recovery. Food and drink restore their respective needs; the restroom restores comfort; resting and sleeping restore rest. Very low food or water reduces the separate health meter; food, drink and sleep can restore it. This simplified meter does not replace treatment for injuries or medical emergencies. Needs are saved locally and do not decay while offline.

## Avatar traits and state
- **Self-reported traits** (customizer, M): strength, agility, endurance (1-10), mood, greeting style (wave/bow/namaste/handshake/nod) and interest. They change speed, jump, stamina, carrying and pushing, and how the avatar greets and idles.
- **Experience:** play time raises your level (Novice, Regular, Expert), shown as stars on your name tag, with more stamina and agility.
- **Live state:** stamina (sprinting drains it; at zero you are winded and may trip), injuries (limp, slower, no sprint or jump), temperature (shiver at night or in cold rain, sweat in midday heat), mood (face, posture, and chat text such as `:)`), gaze at nearby players and when distracted.
- **Social:** emotes (keys 1-0 or the 😀 button) and automatic culturally chosen greetings. NPCs comment on sad, tired, cold or hot players.
- **Physical:** walk into crates to push them, **G** lifts or drops one (limited by strength). Wet ground makes you slide; sprinting into obstacles can make you stumble.
- Traits are optional self-description and are not checked against anything real. NPCs ignore crates when path-finding.


## Terrain, adaptation and crates

- **Terrain balance:** two hills and two mud patches. Uphill slows you, steep/wet/muddy ground lowers a Balance score (shown in the status bar); low balance makes the avatar sway and stumble. Agility, level, load, injury and fatigue all matter.
- **Cultural adaptation:** pick NPC greeting language (en/es/fr/pt/ja/hi), formality and personal-space distance in the customizer. NPCs greet and mirror your gesture accordingly and keep your preferred distance.
- **Cognitive adaptation:** crowds, rain, night, hazards and fatigue raise mental load. When overloaded, the HUD dims and NPCs warn about hazards; focused players get fewer hints; Novices get fuller hints than Experts.
- **Technological adaptation:** touch/keyboard detection (hint text), gamepad (left stick move, right stick camera, A jump, B lift/drop, X wave, Y cheer, RT/R1 sprint), reduced-motion support, slower updates on slow networks and an automatic Lite mode when frame rate is low.
- **NPCs and crates:** NPCs path around crates you push into their way, and cleaners haul stray crates back to their home spots. Push three crates onto the yellow delivery pad for bonus XP.
