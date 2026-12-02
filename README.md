# Virtual Funfair

Multiplayer 3-D funfair (Node + WebSocket server, Three.js client). Requires Node.js 22.13 or newer. Run: `npm install && npm start`, open http://localhost:3000. Anonymous play works without payment or account configuration.

Controls: WASD/arrows/joystick move · E shout · F faint · H injured · C severe emergency (touch buttons provided).
Features: photo-based avatars, NPC security/medics/maintenance/visitors with pathfinding, first aid stations, ambulance and hospital, litter and ride repairs, player collision. Extra keys: R call maintenance, L drop litter. Avatar: customize look, clothing, accessories, height (cm) and build with M or the 🎨 button (saved locally). Movement is camera-relative: drag to orbit, wheel to zoom, Shift sprint, Space jump.

The customizer offers optional skeleton, muscle and organ previews. These are simplified generic illustrations, not player-specific anatomy or medical models; they are not shown in the game or shared with other players. The photo supplies a face crop and approximate colours, not a 3-D reconstruction. Animated, adjustable-colour eyes are overlaid on both photo and non-photo faces.

Customize skull size and shape, chin size and shape, eye size, nose and ear sizes and shapes, shoulder and hip width, facial details, hairstyles and walking style, and select an idle gesture or disable it. Use **Face close-up** in the preview to see facial changes. Hair and accessories follow the skull shape; a selected 3-D nose also appears over a photo face. Turn off **Use photo face** to retain the uploaded photo for later without displaying it. The preview can demonstrate walking, greetings and idle gestures.

Eyes have glossy corneas that reflect the nearby scene and lights, and the animated mouth has modeled lips, including on photo faces. Reflections are a periodically refreshed, low-resolution approximation shared by avatars around the local player, not individual real-time reflections.

Use **Enable voice** to hear other participants, then **Turn microphone on** to transmit to everyone with voice enabled. Voice is off by default; turn the microphone or voice off to stop capture. Microphone access requires browser permission and HTTPS (or localhost). Audio is relayed through the game server, not recorded by the game, and is audible park-wide to voice-enabled players. Use headphones to limit feedback.

Player lips and jaw react to microphone audio; NPC speech bubbles use approximate English spelling-based mouth shapes. Audio-driven shapes are estimates from loudness and frequency, not phoneme recognition, so they cannot reliably match individual words or phonemes. The photo itself remains static beneath the modeled face. Choose surprised, happy, angry, sad and other moods in the customizer or armband.

The **Eyelids** slider sets the eyes anywhere from closed to fully open. Avatars blink and make small idle eye movements, while sleep closes the eyes and restores the chosen setting afterward. Reduced-motion mode suppresses the extra idle motion and blinks. Eyebrows match the selected hair color, including on photo faces.

Use the 😀/X emote menu to wave, nod, shake your head, shrug, point, make a fist, beckon or clap. Q shakes your head and K makes a fist; pointing follows your facing direction. Beckoning can invite a nearby available visitor NPC to approach; other players choose how to respond. Avatars look toward nearby players or NPCs, with eye gaze and head direction shared with other players.

Avatars use a stylized articulated rig: elbows, knees, waist, fingers and thumbs bend during movement and gestures. This is a procedural approximation, not a realistic anatomical or muscle simulation.

Long hair and ponytails use lightweight simulated locks that react to avatar movement and an illustrative breeze. Rain gradually darkens and damps hair; it dries gradually afterwards. Head and torso volumes, the ground and park obstacle footprints provide approximate collision, not strand-level or detailed environmental physics. Shorter styles stay attached to the head. Try wind or rain in the customizer's weather preview.

Use **Activities** to sit, lie down, sleep or kneel (move to stand), or crawl while moving until you choose **Stand**. At the marked climbing frame, choose **Climb frame**, use W/up and S/down (or the joystick) to ascend and descend, and choose **Stand** to return to its foot. Food, drinks, restroom, target game and ball game are at labeled plaza facilities; care actions complete after four seconds and are cancelled by moving. The games use a timing meter and award XP for a hit. Follow the wide, step-free, textured boarding approach and posted safety signs to board an open Ferris wheel or carousel. Request boarding assistance or use the simulated emergency stop at a ride call box; emergency stops dispatch the designated response officers and notify medical and maintenance staff. Seat restraints visibly lower during checks, and server-side dispatch requires two different operators to verify every occupied seat. Decorative ride lights and dispatch/emergency sound cues reinforce the ride state. Barricades and server-side restricted ride zones keep guests out of ride machinery. Scheduled maintenance inspections happen every three cycles, and staff rehearse stop, evacuation and radio procedures every five cycles with the response team. Operators assist with boarding and unloading; players can leave during loading, must remain seated during checks and operation, and are unloaded when each cycle ends. Ride faults or guest emergencies stop the ride and alert park responders. The park collects no age for ride access and does not treat stylized avatar height as a real measurement. These are game-only safety simulations, not real-world operating instructions, training or regulatory compliance.

There is no separate nature area: trees, very dense lawns, flower beds, a pond and three wildlife habitats are spread through the park's open ground outside the plaza, rides and buildings. Choose **Observe wildlife** in Activities near any rabbit, squirrel or bird. Plants and the pond are decorative; tree trunks and the pond block movement. Wildlife is a local, stylized animation, not shared between players or a realistic simulation of animal anatomy, organs or behavior. Observe without touching or feeding.

Each habitat has an animated flower-visiting bee and a beetle that emerges from a burrow. Choose **Observe insects** near a flower bed. Use **Read nature exhibit** near wildlife, a flower bed or the pond for conservation information. Start the guided tour anywhere and select **Continue tour** for each lesson. Beside a flower bed, start the pollinator workshop and use **Workshop next step** to observe and plant demonstration flowers beside you. These are self-guided, local game activities, not scheduled events with live guides; planting and animal behavior are illustrative and are not an ecosystem simulation or shared with other players. The park has no specified real-world location, so the exhibits describe general conservation rather than identified local species.

Rabbit, squirrel and bird model parts are generated in a browser worker by the bundled AngelScript WebAssembly runtime from `public/wildlife.as`. `public/park-details.as` generates grass blades, tree foliage, pond ripples, clothing details for players and human NPCs, and ornaments for both rides. Three.js renders these parts and handles animation; existing collision, avatar rigs and ride operation are unchanged. The models remain stylized, not anatomically accurate. If either script or the runtime fails or times out, a visible warning appears and the affected models use simpler geometry. The avatar customizer includes the new clothing detail after entering the park. Only bundled scripts are executed; there is no user script editor.

The runtime contains AngelScript 2.38.0 by Andreas Jonsson (license: `native/ANGELSCRIPT-LICENSE.txt`) and Emscripten-generated runtime code. To rebuild the checked-in WebAssembly and loader, install Emscripten 3.1.6, check out [AngelScript v2.38.0](https://github.com/anjo76/angelscript/tree/v2.38.0) at commit `0601da029d846a658bf23f2888e953a45a94450a`, and run `AS_SDK=/path/to/angelscript/sdk sh native/build-angelscript.sh` from the repository root. The game serves the prebuilt files and does not require the toolchain at runtime.

After entering the park, open **⌚ Armband** for live simulated ride status, game events, needs/interest-based recommendations, an approximate map and favorite place, and activity history. Wait times are not simulated. Visit both ride entrances and the target game to collect scavenger-hunt stamps and unlock the Explorer achievement; the existing timing games are available through Activities. The wallet starts with 20 demo credits and its pretend purchases have no real payment or gameplay effect. Anonymous armband state is stored in this browser. Signed-in accounts sync non-wallet armband state across devices; the separate demo-credit balance stays local.

The armband also exposes avatar mood selection, emotes, game actions and park activities. These invoke the same simulation controls as the keyboard and Activities panel; they do not represent real-world health, emergency, or park-service actions.

The security radio is hidden during play; open it from the armband's **Security radio** section to read recent staff traffic.

The armband can open public player chat and trigger the existing in-game maintenance or emergency simulation. Group names and notes are private reminders in your armband state, not live tracking or delivered notifications. Weather, ride alerts and map positions represent game state only, not real safety monitoring. No real staff or emergency services are contacted; for a real emergency contact local emergency services.

The **Group itinerary** is a single-day local plan: add, edit, reorder, remove and explicitly share activities, then switch “View as” to a local member to see shared plans and add feedback or suggestions. Overlapping times are flagged, with up to three nearby available 15-minute-grid alternatives; choosing one moves the activity. Drafts remain hidden in member views. Sharing and feedback are simulated within your own armband state, not messages or multi-user collaboration; signed-in state syncs across your devices.

**Notification demo** simulates itinerary, feedback, park and wellness notifications in a local inbox. Configure categories, minimum priority, simulated destination, daily delivery maximum (UTC day), quiet context, mute or one-hour snooze. Shared plan changes, feedback and opted-in wellness goal/advice events can generate simulated notifications; use the test button to try any category and priority. Optional A/B mode alternates two wordings, and the local report counts delivered, opened and suppressed simulations by variant. Marking an inbox item opened is a manual demo action, not personal tracking. Reset clears the report and inbox but does not bypass the daily limit. No notifications or analytics are sent remotely.

**Wellness goals** are opt-in local estimates based on avatar movement and in-game needs. Steps and active minutes are estimated from movement; calories are illustrative, and the displayed pulse is only a movement-based demo value—not a wearable reading or physiological measurement. Set daily step, calorie and active-minute goals to see progress and simulated reminders. The estimates are not medical advice or real health alerts; they sync to your account when signed in.

Food, water, comfort and rest decrease during play and affect stamina drain and recovery. Food and drink restore their respective needs; the restroom restores comfort; resting and sleeping restore rest. Very low food or water reduces the separate health meter; food, drink and sleep can restore it. This simplified meter does not replace treatment for injuries or medical emergencies. Needs are saved locally and do not decay while offline.

## Accounts and virtual purchases

Accounts use an email and password (at least 10 characters), scrypt password hashes and expiring, revocable server sessions. No email verification or password reset is implemented. Sign in using the armband; the first sign-in imports this browser's armband state only if the account has no saved state. Subsequently the server copy wins. Changes sync automatically and the account is refreshed every 10 seconds; if devices edit simultaneously, the server version wins and the other device must reapply its edits. Signing out restores the separate anonymous state. The browser's demo credits are never imported to the account wallet.

Every account starts with **100 virtual tokens and 100 virtual tickets**. Players earn 20 tokens each UTC day after exploring five distinct tracked attractions (Ferris wheel, carousel, target game, ball game or climbing frame), and 20 tokens for using the dance emote. These are server-tracked; rule-following, inviting someone and wellness rewards are not implemented. Exchange tokens for tickets at **20 tokens per ticket**. Full-park day passes cost **400 tokens or 20 tickets**; area passes cost **200 tokens or 10 tickets**. Tickets and tokens are virtual, not real park admission. Pretend snacks and drinks use separate free demo credits.

Purchase **200 virtual tokens for USD $5.00**, or virtual ticket bundles of **10 for $5.00**, **50 for $20.00**, or **100 for $35.00**. Checkout redirects to Stripe; returning from Checkout does not prove payment. Only a verified paid webhook credits the appropriate ledger. Balance updates may take time, and webhook retries are safe.

### Local setup

1. Install Node.js 22.13+ and dependencies: `npm install`.
2. Set `PUBLIC_ORIGIN=http://localhost:3000` and optionally `DATA_DIR=./data` (the default). Use a persistent, private directory; SQLite stores account, session, armband and payment ledger data there. Back up the database safely, including its WAL, using SQLite's backup facilities.
3. For Checkout, set `STRIPE_SECRET_KEY` to a Stripe **test** secret key and `STRIPE_WEBHOOK_SECRET` to the webhook signing secret. Configure Stripe to send `checkout.session.completed` and `checkout.session.async_payment_succeeded` to `PUBLIC_ORIGIN/api/stripe/webhook`. For local testing, use the Stripe CLI to forward test events to `http://localhost:3000/api/stripe/webhook` and use the CLI's signing secret. Never put keys in source control.
4. Run `npm start`; use Stripe test-mode payment methods only. Run tests with `npm test`; tests mock Checkout and sign local webhook fixtures, and do not contact Stripe.

Example environment (replace placeholders locally; do not commit actual values):

```sh
export PUBLIC_ORIGIN=http://localhost:3000
export DATA_DIR=./data
export STRIPE_SECRET_KEY='<stripe-test-secret-key>'
export STRIPE_WEBHOOK_SECRET='<stripe-webhook-signing-secret>'
npm start
```

Without `PUBLIC_ORIGIN`, account endpoints are disabled; without both Stripe secrets, checkout and webhooks are disabled. `PUBLIC_ORIGIN` must be the exact externally visible origin without a trailing slash. Production requires HTTPS at a trusted reverse proxy, a persistent private `DATA_DIR`, restricted database access and secure backup. Cookies are marked Secure when `PUBLIC_ORIGIN` is HTTPS. Live Stripe keys are rejected unless `ALLOW_STRIPE_LIVE=true` is explicitly set; configuring real payments also requires operational review, webhook monitoring, and appropriate customer support. The in-memory IP rate limit is basic, resets on restart and treats reverse-proxied users as one IP; production needs a trusted edge rate limiter. Shop and flea-market transactions, individual ride/game ticket charges, automatic refunds, disputes, email verification, password recovery and account deletion are not implemented. Webhook delivery and ledger reconciliation must be monitored operationally. Armband preferences, wellness estimates, plans and simulated group notes are stored on the server for signed-in accounts; they are not sent as notifications to others.

## Avatar traits and state
- **Self-reported traits** (customizer, M): strength, agility, endurance (1-10), mood, greeting style (wave/bow/namaste/handshake/nod) and interest. They change speed, jump, stamina, carrying and pushing, and how the avatar greets and idles.
- **Experience:** play time raises your level (Novice, Regular, Expert), shown as stars on your name tag, with more stamina and agility.
- **Live state:** stamina (sprinting drains it; at zero you are winded and may trip), injuries (limp, slower, no sprint or jump), temperature (shiver at night or in cold rain, sweat in midday heat), mood (face, posture, and chat text such as `:)`), gaze at nearby players and when distracted.
- **Social:** emotes (keys 1-0 or the 😀 button) and automatic culturally chosen greetings. NPCs comment on sad, tired, cold or hot players.
- **Physical:** walk into crates to push them, **G** lifts or drops one (limited by strength). Wet ground makes you slide; sprinting into obstacles can make you stumble.
- Traits are optional self-description and are not checked against anything real. NPCs ignore crates when path-finding.


## Sky

`public/sky.js` draws a sun and drifting clouds by day (clouds speed up and darken in rain). At night it shows stars and a moon whose phase follows the real calendar (new, crescent, quarter, gibbous, full).

## Terrain, adaptation and crates

- **Terrain balance:** two hills and two mud patches. Uphill slows you, steep/wet/muddy ground lowers a Balance score (shown in the status bar); low balance makes the avatar sway and stumble. Agility, level, load, injury and fatigue all matter.
- **Cultural adaptation:** pick NPC greeting language (en/es/fr/pt/ja/hi), formality and personal-space distance in the customizer. NPCs greet and mirror your gesture accordingly and keep your preferred distance.
- **Cognitive adaptation:** crowds, rain, night, hazards and fatigue raise mental load. When overloaded, the HUD dims and NPCs warn about hazards; focused players get fewer hints; Novices get fuller hints than Experts.
- **Technological adaptation:** touch/keyboard detection (hint text), gamepad (left stick move, right stick camera, A jump, B lift/drop, X wave, Y cheer, RT/R1 sprint), reduced-motion support, slower updates on slow networks and an automatic Lite mode when frame rate is low.
- **NPCs and crates:** NPCs path around crates you push into their way, and cleaners haul stray crates back to their home spots. Push three crates onto the yellow delivery pad for bonus XP.
