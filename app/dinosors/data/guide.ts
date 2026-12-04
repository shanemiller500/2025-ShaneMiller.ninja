/* ------------------------------------------------------------------ */
/*  The cave-people guides: little tips that pop up now and then       */
/*  (some match what's happening in your world), the How-to-play       */
/*  guide, and the "?" bubbles that appear over things in the world.  */
/* ------------------------------------------------------------------ */
import type { Snapshot } from "../game/engine";

/** Art in /public/images/cavemen/web (cut-outs + scenes). */
export const GUIDE_IMG = (name: string) => `/images/cavemen/web/${name}.webp`;

export type GuideArt =
  | "ugg-face"
  | "oona-face"
  | "berries"
  | "water"
  | "spearmaker"
  | "weaver"
  | "hatchling"
  | "builder"
  | "logs"
  | "stonecutter"
  | "hunter"
  | "crystal-miner"
  | "dino-friend"
  | "forager"
  | "water-carrier"
  | "knapper"
  | "basket";

export interface Tip {
  id: string;
  art: GuideArt;
  /** who's talking */
  who: "Ugg" | "Oona";
  text: string;
  /** shows up when this is true (otherwise it's a general tip) */
  when?: (s: Snapshot) => boolean;
  /** contextual tips that matter right now jump the queue */
  urgent?: boolean;
  /** the Help section to open from the tip */
  help?: string;
}

const food = (s: Snapshot) => ["cooked", "meat", "fish", "berries", "crop"].reduce((a, r) => a + (s.camp.stock[r] ?? 0), 0);
const has = (s: Snapshot, t: string) => s.camp.learned.includes(t as never);

export const TIPS: Tip[] = [
  // ---- things happening right now ----
  { id: "raid", art: "hunter", who: "Ugg", text: "RAID! Close the gates and let your guards fight. Walls, towers + Scorpions make raids much easier.", when: (s) => !!s.tribe.raid, urgent: true, help: "defend" },
  { id: "chamber", art: "crystal-miner", who: "Oona", text: "The humming chamber! Open 🏛️ Civilization and choose how your tribe grows — the Old Ways or the Resonance.", when: (s) => s.civ.pending, urgent: true, help: "civ" },
  { id: "hungry", art: "berries", who: "Oona", text: "Food is running low! Send gatherers for berries, build a farm 🌾, go fishing or hunt.", when: (s) => s.humans > 2 && food(s) < s.humans * 0.6, urgent: true, help: "tribe" },
  { id: "hurt", art: "water-carrier", who: "Oona", text: "Someone's hurt. Build a 🌿 Healing hut: they take a bed, stay a short while and walk out mended. Full? Tap it to make it bigger.", when: (s) => s.tribe.people.some((p) => p.condition === "down" || p.condition === "badly"), urgent: true, help: "tribe" },
  { id: "noTools", art: "knapper", who: "Ugg", text: "First things first: stones! Your tribe invents 🪨 Stone tools once there are enough on the pile. Watch the 💡 Invent tab in Your tribe.", when: (s) => !has(s, "tools"), help: "start" },
  { id: "noFire", art: "basket", who: "Oona", text: "Next, fire! Sticks + grass + stone. A campfire keeps small dinos away and cooks your food.", when: (s) => has(s, "tools") && !has(s, "fire"), help: "start" },
  { id: "noHome", art: "builder", who: "Ugg", text: "Time for homes! 🛠️ Build → Homes → Tent or Hut. More homes = room for more people.", when: (s) => has(s, "axe") && s.colony.homes === 0, help: "build" },
  { id: "full", art: "logs", who: "Ugg", text: "The camp is full. Build more homes (or upgrade them) so newcomers can join and babies can be born.", when: (s) => s.humans >= s.tribe.capacity && s.humans > 4, help: "build" },
  { id: "deep", art: "crystal-miner", who: "Oona", text: "Under the cave is the Deep: a whole mine! Tap ⛏️ at the top, send miners down and mark rock to dig.", when: (s) => has(s, "tools") && s.day >= 2 && s.crew === 0 && s.view === "surface", help: "deep" },
  { id: "night", art: "ugg-face", who: "Ugg", text: "It's getting dark. People head home to sleep — keep a campfire lit so the camp stays warm and bright.", when: (s) => s.daylight < 0.25 && s.view === "surface" },
  // ---- down in the Deep ----
  { id: "deepDig", art: "crystal-miner", who: "Oona", text: "Pick ⛏️ Dig and drag across rock to mark a tunnel. Miners dig it, bag the ore and send it up the lift.", when: (s) => s.view === "deep", help: "deep" },
  { id: "deepScan", art: "stonecutter", who: "Ugg", text: "Ping the 📡 scanner to map the rock around you. Lamps spot ore in the walls — miners follow the veins!", when: (s) => s.view === "deep", help: "deep" },
  { id: "deepBedrock", art: "builder", who: "Ugg", text: "Dark bedrock blocks the way? Picks bounce off — mark it with 🧨 Blast (tar + a stick).", when: (s) => s.view === "deep" && (s.deep?.deepestFt ?? 0) > 120, help: "deep" },
  { id: "deepBuild", art: "logs", who: "Oona", text: "Dug out a big room? 🏗️ Build homes, a vault, a pump station or a glowshroom farm down there.", when: (s) => s.view === "deep" && (s.deep?.dug ?? 0) > 20, help: "deep" },
  { id: "deepFlood", art: "water", who: "Oona", text: "Flooding! Miners bail it out, and a 🚰 Pump station drains it for good (the water goes to camp).", when: (s) => s.view === "deep" && (s.deep?.hazards.flooded ?? 0) > 3, urgent: true, help: "deep" },
  // ---- general tips (any time) ----
  { id: "select", art: "ugg-face", who: "Ugg", text: "Tap a person, then tap a tree, rock or dino — they'll go and work on it. Shift-drag to pick a whole group!", help: "tribe" },
  { id: "jobs", art: "oona-face", who: "Oona", text: "Open Your tribe → 👥 Jobs to give people jobs. Leave them on ✨ Auto and they'll do what the tribe needs.", help: "tribe" },
  { id: "pickup", art: "dino-friend", who: "Ugg", text: "Hold your finger on a small dino to pick it up and carry it somewhere else!", help: "dinos" },
  { id: "eggs", art: "hatchling", who: "Oona", text: "🥚 Eggs hatch into babies. Babies grow up, have their own eggs… and slowly evolve!", help: "dinos" },
  { id: "tame", art: "dino-friend", who: "Oona", text: "Learn Taming, tap a gentle dino and send an adult to befriend it. Train your new friend for battle: its armor grows as it learns. Ride a grown mount into the fight!", help: "dinos" },
  { id: "captive", art: "hunter", who: "Ugg", text: "The Neanderthals are holding one of us at their camp! Pick some armed people and send them there. Once the guards are gone, walk right up and bring her home.", when: (s) => s.rivals.clans.some((c) => c.captives.length > 0), urgent: true, help: "defend" },
  { id: "brutes", art: "hunter", who: "Ugg", text: "Neanderthal clans live out in the wild: big, strong, not clever. Keep walls up and guards armed. They only have clubs and rocks; our bows and Scorpions beat them.", when: (s) => s.rivals.clans.length > 0, help: "defend" },
  { id: "seaFolk", art: "hunter", who: "Ugg", text: "Canoes on the river! Sea People live in shell villages out on the sea: they farm pearls, fish and sharks, and they train the sea beasts and ride them to war. They paddle (and swim their sea dragons) up the rivers to raid, worst at night when our Scorpions can't see them. Keep torches and fires by the water, and bows ready.", when: (s) => s.sea.tribes.length > 0, help: "defend" },
  { id: "treeFolk", art: "hunter", who: "Ugg", text: "Painted totems and bone charms in the woods… Tree People live up in the canopy there. They hide in the leaves, ambush anyone walking alone, and raid fast. Go through their forests in armed groups. Found their camp? Tap it with fighters picked to tear it down.", when: (s) => s.forest.tribes.length > 0, help: "defend" },
  { id: "numbers", art: "hunter", who: "Ugg", text: "Strength in numbers! People out on a job fight a dino or a Neanderthal together if there are enough of them, armed. Alone, they run. Send bigger groups far from camp.", when: (s) => has(s, "spear"), help: "defend" },
  { id: "walls", art: "stonecutter", who: "Ugg", text: "Drag to draw walls. Add a 🚪 gate and 🪜 stairs so guards can shoot from the top.", help: "defend" },
  { id: "forge", art: "spearmaker", who: "Ugg", text: "The ⚒️ Forge makes spears, bows, shields, hide cloaks and metal helmets. Check Your tribe → Forge.", help: "build" },
  { id: "carcass", art: "hunter", who: "Ugg", text: "A dino body is a treasure: meat, hide and bones. Tap it and harvest before it spoils!", help: "tribe" },
  { id: "saves", art: "oona-face", who: "Oona", text: "Your world saves by itself. ☰ Menu → 📂 Saved games lets you jump back to any point.", help: "start" },
  { id: "stickers", art: "berries", who: "Oona", text: "🏆 Stickers are secret discoveries. Poke dinos, explore and try things to find them all!", help: "start" },
  { id: "boom", art: "ugg-face", who: "Ugg", text: "💥 Boom lets you call lightning, meteors and eruptions… careful, the supervolcano ends everything!", help: "disasters" },
  { id: "weather", art: "water-carrier", who: "Oona", text: "Rain makes plants grow, storms knock things about and snow makes people cold. Hide cloaks help!", help: "tribe" },
];

/* ------------------------------ How to play ------------------------------ */

export interface HelpSection {
  id: string;
  icon: string;
  title: string;
  /** a scene from /images/cavemen/web */
  scene: string;
  intro: string;
  steps: string[];
}

export const HELP: HelpSection[] = [
  {
    id: "start",
    icon: "🏕️",
    title: "Getting started",
    scene: "scene-firemaking",
    intro: "You look after a little tribe of cave people living alongside the dinosaurs.",
    steps: [
      "Drag to look around, pinch or scroll to zoom. Tap anything to learn about it.",
      "Your people gather sticks, stones, grass and food by themselves.",
      "Open 🏕️ Your tribe to see what they need and what they're inventing (💡 Invent).",
      "Inventions unlock everything: tools → fire → axes → spears → homes and more.",
      "The world saves itself. ☰ Menu → 📂 Saved games lets you go back in time.",
    ],
  },
  {
    id: "tribe",
    icon: "👥",
    title: "Your people",
    scene: "scene-roast",
    intro: "Keep them fed, warm and safe and the tribe grows — as big as you have beds for.",
    steps: [
      "Tap a person to see how they're doing. Tap them, then tap something to give an order.",
      "Shift-drag (or + idle people) to pick a group and send them together.",
      "Jobs: gatherer, builder, hunter, guard, cook, farmer, smith, miner… or ✨ Auto.",
      "Food: berries, fish, crops and cooked meat. Hungry people work slowly and get sick.",
      "Hurt people take a bed in the 🌿 Healing hut for a short stay (it has 2 beds). When it's full the rest wait at home, healing slowly: tap the hut to grow it into an ⚕️ Infirmary (4 beds, copper bars) and a 🏥 Hospital (8 beds, silver bars + salt), or build another.",
      "Hide cloaks keep people dry and warm.",
    ],
  },
  {
    id: "build",
    icon: "🛠️",
    title: "Building",
    scene: "scene-hut",
    intro: "Pick 🛠️ Build, choose something, and tap (or drag) where it goes.",
    steps: [
      "Builders fetch the materials and put it up. Missing something? Gatherers go and get it.",
      "Homes upgrade: tent → hut → house → stone house → polygon house. Tap a home to upgrade it.",
      "Work buildings: storage, a forge (workshop + blacksmith), a refinery for gold + silver bars…",
      "What the mine gives gets used: copper + silver bars grow the hospital, iron bars the 🎪 Zoo enclosure and its capture nets, and bars, steel and gems fetch far more than raw ore at the 🤝 Trading Post.",
      "🤝 Trade: every settlement wants something different each day (pays 60% more) and has a surplus going cheap. Open Diplomacy to see today's market; sell for gold or pay in gold.",
      "Upgrading walls or homes gives some old materials back.",
      "In the polygon age, fire can't hurt your buildings any more.",
    ],
  },
  {
    id: "defend",
    icon: "🛡️",
    title: "Defending",
    scene: "scene-tracks",
    intro: "Raiders, Neanderthals and dragons will come. Be ready!",
    steps: [
      "Draw walls by dragging. Add gates (they shut themselves when danger comes) and stairs.",
      "Guards defend; towers let them see and shoot further.",
      "❄️ Yetis live in ice caves high on the peaks and howl at night: people are frightened and won't go near a den unless you send them. 🦂 Dinosaur Scorpions guard burrows in the desert.",
      "🌋 Lava Monsters live on the volcano and swim in its lava pool: walking lumps of lava that hate everything alive (us, every other people, every animal, even dragons) and burn whatever they touch. They lob balls of lava that melt whoever they land on (the splat cools into lava stone). They're slow and won't cross water. Fire can't hurt them and spears barely scratch them: water, snow and ice beat them. Our people throw buckets of water from the stores (water skins let them hose them down) and snowballs on snowy ground; Yeti ice and Ice Dragon frost cool them too. Cooled right down they turn to stone (no bones): a statue of dense lava stone. Miners dig it, and lava stone builds Lava-stone walls + gates, the toughest walls there are. Build a Water wagon (Firefighting): a crew of 3 rolls it out by itself and hoses Lava Monsters into stone, then rolls home to refill its tank. Scorpions turn water cannon against them too. They love dinosaur eggs: any nest near the volcano gets raided, the eggs gobbled and the nest set on fire. When the volcano erupts they cheer and ride the lava down like a slide. Place some with the People tool; tap one to hear it moan.",
      "🐊 Rivers, streams and the swamp hide crocodiles (just their eyes show), 🦛 hippos wallow in the wider water and charge anything that comes near, and 🐍 giant snakes lie coiled in the jungle grass. Lava snakes coil round the Lava Kingdom's spouts: their bite sets you on fire. All of them eat anything. They live well away from camp: take care fetching water out in the wild.",
      "🌋 There are two volcanoes now: the second is out in the far east, past the Great Peaks, and it erupts when the first one does.",
      "🦫 Giant beavers live on the small streams, away from camp. They gnaw sticks off the trees by the water and build a dam across the stream, a stick at a time; finished, it backs the stream up into a pond with fish in it and a lodge in the middle. Watch them dive for the fish and sit up to nibble them.",
      "To deal with one, pick 3 or more armed people and tap the beast: they go as one party to 🏹 kill it, or (with 🕸️ capture nets from the blacksmith and a free 🎪 Zoo enclosure) to bring it back alive. Feed a caged beast meat or fish; caravans pay to stare at it.",
      "🎯 Scorpions are giant crossbows. With an energy tower they aim and fire by themselves.",
      "🎯 A damaged Scorpion is repaired where it stands (Auto builders see to it). Fire and stray hits can knock one out (it stops shooting till it is fixed) but only heavy blows or a dragon's breath destroy it, and then it is rebuilt on the same spot. With a Blacksmith, fit any Scorpion with the 🛡️ Obsidian Fire Shield (or all of them at once): black glass plates that fire, breath and catapult boulders glance off. It stays on through upgrades.",
      "Inside the walls with auto-defences up, people keep working through a raid.",
      "⚔️ Strength in numbers: armed people out on a job size up a threat. One spear is enough for a raptor; an Allosaurus takes about four, a T. rex about six. Too few, and they run for it — even guards.",
      "Bone spikes, traps and totems help too.",
      "⚡ Everyone carries a sidearm: a shock stick or a ray gun (a mix of both, made at the Workshop once you have 🔋 Energy storage; they run on their own crystal cells). With it they stand and fight predators + raiders instead of running; only a dragon, fire or the volcano still sends them for cover. Hostile people are fought off; wild animals that aren't ours or a friendly people's are jolted and driven off our ground (inside the walls and round everything we've built, growing as the camp grows), not killed. Pick a group and press ⚡ Sweep to drive every stray out.",
      "👥 A tribe grows as long as there are beds: every home, castle wing, cave bed and Deep burrow makes room for one more. Newcomers and babies still need the camp fed and safe. When homes run short you're told how many more to build.",
      "⛓️ Metal gear: mine ore, smelt it at the Refinery (copper, silver + gold bars; iron + coal make ⬛ steel), and the Blacksmith makes copper, iron + steel weapons, helmets, a steel tower shield and body armour (hide, copper scales, iron mail, steel plate, gold-trimmed elite, heavy rider armour), each with arm guards + greaves. People put on the best there is: armour takes a share off every bite and blow, and higher tiers look it.",
      "🐎 Steel saddles + harness (a Blacksmith kit) make every dino + dragon rider hit a quarter harder from the saddle and take less harm, and the mounts take less too. War chariots upgrade from bone plates to iron to the 🏰 Steel war fortress: steel sides with battlements, a ram and scythe-spiked wheels that cut whatever it rolls into.",
      "🛶 Sea People live in villages of shell + driftwood out on the sea: conch and scallop-shell houses, a nautilus longhouse, pearl beds, fish pens and shark pens. All Sea People are friends, and villages join into bigger ones. They train the Mosasaurus, Plesiosaurus + Liopleurodon and ride them to battle (wild ones never hunt them either, and guard their waters). Their war canoes paddle up the rivers and land right by their target: our town, the Neanderthal camps or the Tree People. At night a canoe is a shadow our Scorpions can't see, so light the riverbanks. Tap a spotted village with armed people picked to attack it.",
      "🌿 Tree People live high in the deep forests: decks, leaf huts + rope bridges up in the trees, warning totems round the edge. They're quick + many but go down faster than Neanderthals. Walk their woods in groups, use bows, or burn them out. Tap a scouted camp with armed people picked to attack it: beat them down out of the trees, then pull the decks down for their loot.",
      "🪓 Neanderthal clans raid too. They club the men and carry the women off to their camp: kill the carrier, or reach their camp while it's unguarded, to bring her home.",
    ],
  },
  {
    id: "dinos",
    icon: "🦖",
    title: "Dinosaurs",
    scene: "scene-fishing",
    intro: "Every dino eats, drinks, sleeps, lays eggs and gets on with its life.",
    steps: [
      "🦖 Dinos tool: add new dinosaurs. 🥚 Eggs: place eggs and watch them hatch.",
      "Hold a small dino to pick it up. Tap one to see its mood and needs.",
      "Meat-eaters hunt — sometimes your people! Big ones are much harder to stop.",
      "🧬 Evolution: species change over time to fit the world.",
      "With Taming, gentle dinos become friends you can ride.",
    ],
  },
  {
    id: "deep",
    icon: "⛏️",
    title: "The Deep (mining)",
    scene: "scene-mining",
    intro: "Under the cave is a mine full of ore, crystals, fossils… and danger.",
    steps: [
      "Tap ⛏️ at the top to go down. Send miners with +1 / +3 in the Crew panel.",
      "Pick ⛏️ Dig and drag across rock to mark tunnels. 📡 Ping maps the rock nearby.",
      "Ore runs in veins and seams — miners follow them and send it up the lift.",
      "Hazards: floods (pump them), gas, cave-ins (prop the roof), heat, troglodons (lamps scare them).",
      "Bedrock needs 🧨 Blast. Build homes, vaults, pumps and farms in dug-out space.",
    ],
  },
  {
    id: "civ",
    icon: "🏛️",
    title: "Civilization",
    scene: "scene-painting",
    intro: "Once your tribe is settled, a humming chamber appears in the rocks.",
    steps: [
      "Walk someone over to it, then choose: 🔥 the Old Ways or 💠 the Resonance.",
      "Researchers study new ideas in 🏛️ Civilization → Research.",
      "Old Ways: iron, farms, siege, cavalry, great halls. Resonance: energy, polygon stone, floating blocks.",
      "Both reach the polygon age: polygon walls + houses, fire-proof buildings, energy lances.",
      "Late on you can borrow a few ideas from the other path.",
    ],
  },
  {
    id: "disasters",
    icon: "💥",
    title: "Weather + disasters",
    scene: "scene-cave",
    intro: "The world can be wild — and you can make it wilder.",
    steps: [
      "🌦️ Weather: rain, storms, fog, heat, snow and blizzards.",
      "💥 Boom: lightning, meteors, eruptions, quakes, raids and dragons.",
      "Fire spreads through dry plants. Learn Firefighting so people put it out.",
      "🧑‍🚒 Firefighters guard the whole settlement (not the far plains): people in danger first, then homes, key buildings, defences, stores and work buildings. Everyone else keeps working unless it is a big fire. Auto puts one on standby once you know Firefighting.",
      "☄️ End of an age: an asteroid most life won't survive. ☄️🌋 Supervolcano: nothing survives.",
      "Save first (📂 Saved games) if you want to come back!",
    ],
  },
  {
    id: "world",
    icon: "🗺️",
    title: "The wider world",
    scene: "scene-cave",
    intro: "Past the volcano the land goes on: a central desert, then the snowy Great Peaks, and green lake country to the south-east.",
    steps: [
      "🗺️ The map (bottom right, above the zoom buttons) shows what your tribe has seen. Tap it to fly there; fold it away with the arrow.",
      "The desert: dunes, a dry riverbed, oases with palms, rock outcrops with caves. Camels live here, and so do the Sand People.",
      "🦂 Dinosaur Scorpions (a fantasy beast, not the war machine!) guard rocky dens in the desert + by the lava fields. Their sting leaves you dizzy.",
      "🏔️ The Great Peaks: bare rock crests, snowfields, glaciers, cliffs, waterfalls and passes. It's cold up there: bring furs.",
      "⛰️ In new worlds, mountain ranges divide the lands: the rocky Mossback Ridge (west of camp), the snow-capped Sentinel Range (past the volcano), the red Redrock Range (past the desert) and the snow-capped Icefang Range (before the far east). Their crests can't be climbed: cross at the passes (a worn trail over the saddle), or follow a stream's gorge. Pine forests cloak their lower slopes.",
      "🐐 Up on the ranges live mountain goats (the snowy ones), bighorn sheep (the rocky ones) and mountain lions (all of them), and there's iron, stone, copper, silver and gold on their slopes. Every range is white in winter; the snow-capped ones stay white all year.",
      "🐺 A wolf pack dens beside each range's farthest pass. They see off anything that crosses their ground (herds, travellers, even a tamed dinosaur with its rider), and together they're strong enough to bring down a buffalo. Mountain lions ambush outsiders on their range too. Cross the passes in a group.",
      "🦬 Buffalo and 🦌 deer herds migrate. Each kind has a route of grazing grounds across the lands, well away from camp: a herd grazes at one for a few minutes, then the whole herd moves on to the next, over the rivers and through the passes, and back again.",
      "❄️ Ice Dragons nest high in the snow. Their frost slows and chills. Steal an egg (or use the 🥚 Eggs tool) and raise one like any dragon.",
      "🛕 Mountain Monks walk the high paths in a line. They're peaceful toward other peoples, but defend themselves with kung fu when orcs attack. Once a year they make an offering to the dragons.",
      "Caves out east hide things: walk someone up to one.",
    ],
  },
  {
    id: "sand",
    icon: "🐪",
    title: "Sand People",
    scene: "scene-cave",
    intro: "A hostile desert people: camel riders, archers, warriors, scouts and Sand Dragon Riders.",
    steps: [
      "Out on the open sand their robes hide them: your guards only notice them up close, or once they strike. Off the sand they're easy to see.",
      "They always move in groups: patrols, caravans to the oasis, raiding parties and war bands. Hurt one and the rest come for you.",
      "They raid everyone: your town, the Neanderthal clans, the Tree + Sea People, even each other.",
      "🐉 Sand Dragons blast super-heated sand. The ground glows where it lands, burns anyone standing there, then cools back to plain sand.",
      "People tool → 🐪 Sand People: a whole camp, or just a family, patrol, raiding party or caravan. Tree + Sea People can come as groups too.",
    ],
  },
  {
    id: "easternRealms",
    icon: "🏔️",
    title: "The Snow Highlands + End of Earth",
    scene: "scene-cave",
    intro: "Beyond the lowlands, the world rises into two ancient homelands: snow and fire.",
    steps: [
      "The eastern plateau stands above the rest of the land. The Great Peaks rise highest, with snow all year, mountain passes, Snow People villages and Yeti dens across the highlands.",
      "Monks live at the peak chapel and remote hermitages. Other peoples respect them, but orcs hunt them. Monks defend themselves with kung fu; a hunting pack can overwhelm and eat them.",
      "The End of Earth is a barren kingdom of black basalt, ash and volcanoes. Green and burnt orcs live in guarded camps and serve the Lava King. The lava and its fire do not harm them.",
      "Fast orc packs hunt people and animals all the time. They kill and eat their quarry, and burn conquered homes, defenses, crops and supplies. When Lava Monsters fight the Yetis, the orcs join the same war against the snow side.",
      "Defeat a carrier to free the person being carried. Prisoners already in a pen go free when its guards are gone, then return to their Snow People village.",
      "Ancient statues of Yetis and Lava Kings, ice obelisks and glowing rune stones mark the paths throughout both homelands.",
      "People fight orcs with their equipped clubs, spears, swords and bows. Against Lava Monsters they throw water or snow when available. Capable animals and other fighters defend themselves too.",
      "A fighter interrupted on a mission remembers the job. After winning, they continue; if badly hurt, they return home to heal first and then resume. A new order you give always takes priority.",
    ],
  },
  {
    id: "priority",
    icon: "‼️",
    title: "Priorities + Dragon Riders",
    scene: "scene-firemaking",
    intro: "Tell your people what matters most, and put your Dragon Riders to work.",
    steps: [
      "Tap a building site (a building, wall, tower, Scorpion or home) and pick Low · Normal · High · Urgent.",
      "‼ Urgent: everyone free drops their usual job to gather the materials, haul them over and build it. ⬆ High: done before normal work. ⬇ Low: waits.",
      "🏕️ Your tribe → Jobs shows the whole Build queue with the same buttons.",
      "In the Deep, pick a priority before you paint dig marks: miners dig High + Urgent tunnels first.",
      "A bonded Dragon Rider and their dragon take jobs between fights: scouting new land, patrols, lifts for people with a long walk, flying supplies to building sites, fetching from far-off deposits, and answering alarms.",
      "They still sleep at night, rest when tired or hurt, and keep to their shift. A command you give the dragon always comes first.",
    ],
  },
];

/* ------------------------------ "?" bubbles on things ------------------------------ */

/** Short explanations for things in the world (shown when you tap a "?" bubble). */
export const BUBBLES: Record<string, { title: string; text: string; art: GuideArt }> = {
  campfire: { title: "Campfire", text: "Warmth, light and cooking. Small dinos keep away from it. It needs sticks to stay lit.", art: "basket" },
  cave: { title: "The cave", text: "Home before there are huts — and the way down to the Deep mine.", art: "ugg-face" },
  pile: { title: "Stockpile", text: "Everything your people gather ends up here. Tap Your tribe to see what's on it.", art: "logs" },
  site: { title: "Building site", text: "Builders bring the materials and put it up. Tap it to see what's still needed.", art: "builder" },
  node: { title: "Deposit", text: "Stone, clay, ore or gems. Gatherers and miners dig it out.", art: "stonecutter" },
  chamber: { title: "Humming chamber", text: "Something old and strange. Send someone to look — then choose your path.", art: "crystal-miner" },
  carcass: { title: "Dino body", text: "Meat, hide and bones. Harvest it before it spoils (or a predator eats it).", art: "hunter" },
  volcano: { title: "The volcano", text: "It rumbles now and then. Lava flows burn everything — and cool into new rock.", art: "ugg-face" },
  egg: { title: "Egg", text: "It'll hatch soon! Babies stay near their parents while they grow.", art: "hatchling" },
  dino: { title: "Dinosaur", text: "Tap it to see what it's feeling. Hold a small one to pick it up.", art: "dino-friend" },
  lift: { title: "The lift", text: "Carries miners down and ore up. Upgrade it to reach deeper.", art: "crystal-miner" },
  vein: { title: "Ore vein", text: "A seam of ore in the rock. Mark it to dig — miners follow it along.", art: "crystal-miner" },
  bedrock: { title: "Bedrock", text: "Too hard to dig. Mark it with 🧨 Blast to break through to the next section.", art: "builder" },
  monks: { title: "Mountain Monks", text: "They live in a chapel high on the peaks, ring the bell, share tea and walk the snowy paths. Tap one to see their yearly ceremony.", art: "ugg-face" },
  sandCamp: { title: "Sand People camp", text: "Hostile desert folk. On the sand they're hard to see; they ride out in groups on camels and Sand Dragons.", art: "hunter" },
};
