// MAAYA: 21 realms x 10 gates = 210 gates. Every gate needs everyone in the room (2–6 players).
// Gate 10 of each realm is a guardian gate (4 puzzles in a row).
export const REALMS = [
  { name: 'Whispering Grove', tag: 'The forest that remembers', color: '#6fe3a0', c2: '#1f7a55', fog: 0x1d2b2a, night: false },
  { name: 'Drowned Sanctum', tag: 'A temple beneath the tide', color: '#4fc3ff', c2: '#1b4f8a', fog: 0x152436, night: true },
  { name: 'Ember Peaks', tag: 'Mountains with a burning heart', color: '#ff7a3c', c2: '#8a2b12', fog: 0x2e1a16, night: false },
  { name: 'Skyward Isles', tag: 'Islands adrift above the clouds', color: '#ffd36b', c2: '#9a6a1c', fog: 0x2b2632, night: false },
  { name: 'Frost Citadel', tag: 'A kingdom frozen in one breath', color: '#a8e6ff', c2: '#3c6f96', fog: 0x1c2633, night: true },
  { name: 'Throne of Shadows', tag: 'Where the first dream darkens', color: '#b77cff', c2: '#4a1f7a', fog: 0x1a1428, night: true },
  { name: 'Garden of Lotus Moons', tag: 'Flowers that open only at night', color: '#ff8fc8', c2: '#7a2a5a', fog: 0x2a1826, night: true },
  { name: 'Desert of Glass', tag: 'Sand that sings in the sun', color: '#ffc36b', c2: '#8a5a1c', fog: 0x33281c, night: false },
  { name: 'Clockwork Caverns', tag: 'Gears older than the mountains', color: '#e0a868', c2: '#6a4220', fog: 0x241c16, night: false },
  { name: 'Serpent Marsh', tag: 'The water watches back', color: '#4fe0c0', c2: '#1a6a5a', fog: 0x16261f, night: false },
  { name: 'Starfall Observatory', tag: 'Where the stars were counted', color: '#9fb4ff', c2: '#2a3a8a', fog: 0x141a30, night: true },
  { name: 'Thunder Steppes', tag: 'Plains under an endless storm', color: '#c7d2ff', c2: '#4a5a8a', fog: 0x1e2230, night: false },
  { name: 'Coral Kingdom', tag: 'A palace grown, not built', color: '#ff9e7a', c2: '#8a3a2a', fog: 0x2a1e22, night: false },
  { name: 'Library of Echoes', tag: 'Every word ever spoken, kept', color: '#e9d38a', c2: '#6a5a2a', fog: 0x221e16, night: true },
  { name: 'Ashen Wastes', tag: 'What the fire left behind', color: '#ff5a3c', c2: '#6a1a12', fog: 0x2a1614, night: false },
  { name: 'Aurora Fjords', tag: 'Light that dances on ice', color: '#7affc8', c2: '#1a5a6a', fog: 0x121e24, night: true },
  { name: 'Temple of Masks', tag: 'Every face hides another', color: '#ffd36b', c2: '#7a3a1a', fog: 0x281c18, night: false },
  { name: 'Mirror Labyrinth', tag: 'Paths that fold into themselves', color: '#c0f0ff', c2: '#3a6a8a', fog: 0x18202a, night: true },
  { name: 'Celestial Bridge', tag: 'The road between two skies', color: '#d8e4ff', c2: '#5a6aa8', fog: 0x202638, night: false },
  { name: 'Hollow Moon', tag: 'A world inside a world', color: '#d8d8ff', c2: '#4a4a8a', fog: 0x16162a, night: true },
  { name: 'Heart of Maaya', tag: 'Where the dreamer waits', color: '#e08aff', c2: '#5a1a7a', fog: 0x1c1230, night: true },
];
export const GATE_COUNT = REALMS.length * 10;

const L = [
  // Whispering Grove
  ['The Waking Gate', 'A stone gate hums at dusk. Only many hands on many runes will open it.'],
  ['Lanterns of the Lost', 'Spirit lanterns drift through the fog. Light them in the right order.'],
  ['The Talking Banyan', 'An old tree speaks in riddles. One of you hears the question, the others the answer.'],
  ['Roots Below', 'The forest floor gives way to root tunnels. One holds the torch, one reads the carvings.'],
  ['Mirror Pond', 'The pond shows another world. What one does above, another sees below.'],
  ['The Firefly Bridge', 'A bridge of fireflies holds only while the glowing stones are held.'],
  ['Thorn Maze', 'Living thorns shift every minute. Climb high to guide the others through.'],
  ['Shrine of Echoes', 'Every sound returns twice. Find the voice that is not yours.'],
  ['The Hollow Crown', 'A crown rests in a hollow log, guarded by a sleeping beast.'],
  ['Guardian of the Grove', 'The guardian of the forest awakens. It can be calmed, never fought.'],
  // Drowned Sanctum
  ['Steps into the Tide', 'Temple stairs lead under the sea, and the water rises with every step.'],
  ['The Bell Beneath', 'A bell rings from deep water. Ring it back and the doors answer.'],
  ['Pearl Locks', 'Doors sealed with pearls. Each pearl lies in a different flooded room.'],
  ['Current Hall', 'A current drags you apart. One holds the lever so the others swim free.'],
  ['Coral Oracle', 'Coral grows into words, but only where moonlight touches it.'],
  ['The Drowned Library', 'Floating books, glowing pages. One page knows where the key sleeps.'],
  ['Whirlpool Chamber', 'Ride the whirlpool together, or be thrown apart.'],
  ['Statues That Breathe', 'Stone sea-guards move when no one is looking.'],
  ["Leviathan's Rib", 'Walk through the bones of an ancient sea beast. Something still lives inside.'],
  ['Queen of the Deep', 'The queen of the sanctum asks one question. Answer wrong and the sea returns.'],
  // Ember Peaks
  ['Ash Road', 'Ash falls like snow, and the road burns underfoot every few seconds.'],
  ['Forge of Giants', 'An abandoned giant forge. Many bellows, one fire.'],
  ['Lava Mirrors', 'Turn the mirrors to carry light through the caves and melt a sealed door.'],
  ['The Cinder Wolves', 'Wolves made of embers hunt by sound.'],
  ['Obsidian Glass', 'A glass floor over a river of fire. It cracks under one and holds under many.'],
  ['The Smoke Oracle', 'Smoke takes the shape of what happened here long ago.'],
  ['Chain Lift', 'A broken lift climbs the volcano. Some crank while the others guard.'],
  ['Heart of the Mountain', 'The mountain has a heartbeat. Move only between the beats.'],
  ['Phoenix Nest', 'A giant egg glows in a nest of flame. It must not fall.'],
  ['The Fire Warden', 'The warden of fire tests how much you trust each other.'],
  // Skyward Isles
  ['Cloud Steps', 'Stepping stones of cloud fade when no one looks at them.'],
  ['Windmill Keys', 'Turn the windmills to steer the island toward the next one.'],
  ['Kite Riders', 'Ride giant kites between islands. One steers, one cuts the ropes.'],
  ['The Sky Market', 'A ghost market that sells memories. Trade one to learn a secret.'],
  ['Feather Archive', 'A tower of feathers, and each feather holds a voice from the past.'],
  ['Storm Lanterns', 'Catch lightning in lanterns to power the bridge.'],
  ['Upside-Down Garden', 'Gravity flips every time the bell rings.'],
  ['Thunderbird Roost', 'Climb the roost of the giant birds without waking them.'],
  ['The Broken Sky', 'The sky itself is cracked. Light the right stars to mend it.'],
  ['Lord of the Winds', 'The lord of the winds races you across the islands.'],
  // Frost Citadel
  ['Silent Snow', 'Every footstep freezes into ice behind you.'],
  ['The Ice Clock', 'A frozen clock. Turn it and the room moves back in time.'],
  ['Glass Soldiers', 'Soldiers frozen in ice. One of them is still awake.'],
  ['Aurora Lock', 'The northern lights spell a code across the sky.'],
  ['Frozen Lake Echo', 'Under the ice, a voice calls your names.'],
  ['Mammoth Path', 'Guide a sleeping giant across a cracking lake.'],
  ['Hall of Frost Mirrors', 'The mirrors show each of you as someone else.'],
  ['Avalanche Run', 'Outrun the snow together. If one falls, the others pull them up.'],
  ['The Frozen Prince', 'A prince frozen for a thousand years holds a piece of the map.'],
  ['Queen of Winter', "Melt the queen's heart, not her walls."],
  // Throne of Shadows
  ['Edge of Maaya', 'Here the world is only a dream. Nothing is where it seems.'],
  ['Shadow Twins', 'Your shadows walk away from you and have to be caught.'],
  ['The Door With No Wall', 'A door stands alone, and each of you sees a different world through it.'],
  ['Memory Thief', 'Something steals your memories of the journey. Remind each other.'],
  ['Stairs of Doubt', 'The stairs vanish if anyone stops moving with the group.'],
  ['Hall of Forgotten Heroes', 'Statues of every band who came before you, and failed.'],
  ['The Split', 'Maaya pulls you into many worlds. Work together without seeing each other.'],
  ['Clockless Tower', 'No up, no down, no time. Only the voices of your friends.'],
  ['The Last Light', 'Carry the last flame of the first world to the top of the tower.'],
  ['The Shadow Throne', 'The throne is empty. Its owner is waiting further in.'],
];

// Gates 61–210: titles built from each realm's own words.
const WORDS = [
  ['Lotus', 'Moonpetal', 'Night Bloom', 'Silver Pond', 'Dew', 'Petal Bridge'],
  ['Mirage', 'Sun Dial', 'Glass Dune', 'Singing Sand', 'Oasis', 'Sandglass'],
  ['Cog', 'Pendulum', 'Brass Heart', 'Gear Hall', 'Spring', 'Iron Clock'],
  ['Reed', 'Serpent Eye', 'Mire', 'Lily Path', 'Fog Bank', 'Old Scale'],
  ['Comet', 'Lens', 'Star Chart', 'Orbit', 'Meteor', 'Night Dome'],
  ['Storm', 'Lightning Field', 'Wind Drum', 'Thunder Stone', 'Gale', 'Cloud Herd'],
  ['Pearl', 'Shell Throne', 'Coral Spire', 'Tide Bell', 'Reef', 'Kelp Hall'],
  ['Ink', 'Page', 'Whisper Shelf', 'Scroll', 'Quill', 'Echo Vault'],
  ['Cinder', 'Ash Tree', 'Smoke Bell', 'Charred Road', 'Ember Field', 'Black Glass'],
  ['Aurora', 'Ice Harp', 'Fjord', 'Glacier Eye', 'Northern Arch', 'Frost Light'],
  ['Mask', 'Laughing Face', 'Painted Hall', 'Silent Mask', 'Altar', 'Twin Faces'],
  ['Reflection', 'Glass Hall', 'Folded Path', 'Twin Door', 'Silver Turn', 'False Exit'],
  ['Sky Road', 'Star Rail', 'Cloud Span', 'Sun Arch', 'Moon Arch', 'Twilight Step'],
  ['Crater', 'Hollow Hall', 'Dust Garden', 'Moon Well', 'Grey Tide', 'Inner Sky'],
  ['First Dream', 'Dreamer', 'Last Gate', 'Woven Light', 'Thread of Maaya', 'Open Eye'],
];
const PAT = [(w) => `The ${w} Gate`, (w) => `Trial of the ${w}`, (w) => `Path of the ${w}`, (w) => `The ${w}'s Riddle`, (w) => `Hall of the ${w}`,
  (w) => `The Broken ${w}`, (w) => `Song of the ${w}`, (w) => `Beyond the ${w}`, (w) => `The ${w} Keepers`];
for (let r = 6; r < REALMS.length; r++) {
  const W = WORDS[r - 6];
  for (let i = 0; i < 10; i++) {
    const title = i === 9 ? (r === REALMS.length - 1 ? 'Maaya, the Dreamer' : `Guardian of the ${REALMS[r].name.split(' ').pop()}`) : PAT[i](W[(i * 5 + r) % W.length]);
    const text = i === 9 ? (r === REALMS.length - 1 ? 'Face the one who dreamed every world. Only all of you, together, can wake her.' : `${REALMS[r].tag}. Its guardian tests everything you have learned.`)
      : `${REALMS[r].tag}. ${['Something here has waited a long time for you.', 'Read the place before you run.', 'Nothing opens for one alone.', 'The answer is split between you.', 'Listen to each other.'][(i + r) % 5]}`;
    L.push([title, text]);
  }
}

export const LEVELS = L.map(([title, mystery], i) => ({ n: i + 1, title, mystery, realm: Math.floor(i / 10) }));
export const realmOf = (n) => REALMS[Math.floor((n - 1) / 10)];
