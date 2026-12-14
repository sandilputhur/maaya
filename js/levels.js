// MAAYA: 6 realms x 10 gates = 60 levels. Every gate needs both players.
export const REALMS = [
  { name: 'Whispering Grove', tag: 'The forest that remembers', color: '#6fe3a0', c2: '#1f7a55', fog: 0x1d2b2a },
  { name: 'Drowned Sanctum', tag: 'A temple beneath the tide', color: '#4fc3ff', c2: '#1b4f8a', fog: 0x152436 },
  { name: 'Ember Peaks', tag: 'Mountains with a burning heart', color: '#ff7a3c', c2: '#8a2b12', fog: 0x2e1a16 },
  { name: 'Skyward Isles', tag: 'Islands adrift above the clouds', color: '#ffd36b', c2: '#9a6a1c', fog: 0x2b2632 },
  { name: 'Frost Citadel', tag: 'A kingdom frozen in one breath', color: '#a8e6ff', c2: '#3c6f96', fog: 0x1c2633 },
  { name: 'Throne of Shadows', tag: 'Where the dream of Maaya ends', color: '#b77cff', c2: '#4a1f7a', fog: 0x1a1428 },
];

const L = [
  // Whispering Grove
  ['The Waking Gate', 'A stone gate hums at dusk. Only two hands on two runes will open it.', 'Twin runes'],
  ['Lanterns of the Lost', 'Spirit lanterns drift through the fog. Light them in the right order.', 'Split paths'],
  ['The Talking Banyan', 'An old tree speaks in riddles. One of you hears the question, the other hears the answer.', 'Shared riddle'],
  ['Roots Below', 'The forest floor gives way to root tunnels. One holds the torch, one reads the carvings.', 'Light & read'],
  ['Mirror Pond', 'The pond shows another world. What one does above, the other sees below.', 'Mirror worlds'],
  ['The Firefly Bridge', 'A bridge of fireflies holds only while both of you stand on the glowing stones.', 'Hold together'],
  ['Thorn Maze', 'Living thorns shift every minute. One climbs high to guide the other through.', 'Guide & walk'],
  ['Shrine of Echoes', 'Every sound returns twice. Find the voice that is not yours.', 'Listen'],
  ['The Hollow Crown', 'A crown rests in a hollow log, guarded by a sleeping beast.', 'Distract & grab'],
  ['Guardian of the Grove', 'The guardian of the forest awakens. It can be calmed, never fought.', 'Realm guardian'],
  // Drowned Sanctum
  ['Steps into the Tide', 'Temple stairs lead under the sea, and the water rises with every step.', 'Air timing'],
  ['The Bell Beneath', 'A bell rings from deep water. Ring it back and the doors answer.', 'Sound puzzle'],
  ['Pearl Locks', 'Doors sealed with pearls. Each pearl lies in a different flooded room.', 'Split search'],
  ['Current Hall', 'A current drags you apart. One pulls a lever so the other swims free.', 'Lever relay'],
  ['Coral Oracle', 'Coral grows into words, but only where moonlight touches it.', 'Light beams'],
  ['The Drowned Library', 'Floating books, glowing pages. One page knows where the key sleeps.', 'Search'],
  ['Whirlpool Chamber', 'Ride the whirlpool together, or be thrown apart.', 'Sync jump'],
  ['Statues That Breathe', 'Stone sea-guards move when no one is looking. One watches, one moves.', 'Watch & move'],
  ["Leviathan's Rib", 'Walk through the bones of an ancient sea beast. Something still lives inside.', 'Stealth'],
  ['Queen of the Deep', 'The queen of the sanctum asks one question. Answer wrong and the sea returns.', 'Realm guardian'],
  // Ember Peaks
  ['Ash Road', 'Ash falls like snow, and the road burns underfoot every few seconds.', 'Timing'],
  ['Forge of Giants', 'An abandoned giant forge. Two bellows, one fire.', 'Twin bellows'],
  ['Lava Mirrors', 'Turn the mirrors to carry sunlight through the caves and melt a sealed door.', 'Beam puzzle'],
  ['The Cinder Wolves', 'Wolves made of embers hunt by sound.', 'Stealth'],
  ['Obsidian Glass', 'A glass floor over a river of fire. It cracks under one and holds under two.', 'Weight balance'],
  ['The Smoke Oracle', 'Smoke takes the shape of what happened here long ago.', 'Story clue'],
  ['Chain Lift', 'A broken lift climbs the volcano. One cranks while the other fights off falling rocks.', 'Crank & guard'],
  ['Heart of the Mountain', 'The mountain has a heartbeat. Move only between the beats.', 'Rhythm'],
  ['Phoenix Nest', 'A giant egg glows in a nest of flame. It must not fall.', 'Escort'],
  ['The Fire Warden', 'The warden of fire tests how much you trust each other.', 'Realm guardian'],
  // Skyward Isles
  ['Cloud Steps', 'Stepping stones of cloud fade when no one looks at them.', 'Watch & walk'],
  ['Windmill Keys', 'Turn four windmills to steer the island toward the next one.', 'Rotation'],
  ['Kite Riders', 'Ride giant kites between islands. One steers, one cuts the ropes.', 'Steer & cut'],
  ['The Sky Market', 'A ghost market that sells memories. Trade one to learn a secret.', 'Trade'],
  ['Feather Archive', 'A tower of feathers, and each feather holds a voice from the past.', 'Listen'],
  ['Storm Lanterns', 'Catch lightning in lanterns to power the bridge.', 'Catch & carry'],
  ['Upside-Down Garden', 'Gravity flips every time the bell rings.', 'Gravity flip'],
  ['Thunderbird Roost', 'Climb the roost of the giant birds without waking them.', 'Stealth'],
  ['The Broken Sky', 'The sky itself is cracked. Light the right stars to mend it.', 'Star puzzle'],
  ['Lord of the Winds', 'The lord of the winds races you across the islands.', 'Realm guardian'],
  // Frost Citadel
  ['Silent Snow', 'Every footstep freezes into ice behind you.', 'Path building'],
  ['The Ice Clock', 'A frozen clock. Turn it and the room moves back in time.', 'Time rewind'],
  ['Glass Soldiers', 'Soldiers frozen in ice. One of them is still awake.', 'Find the traitor'],
  ['Aurora Lock', 'The northern lights spell a code across the sky.', 'Color code'],
  ['Frozen Lake Echo', 'Under the ice, a voice calls your names.', 'Follow the voice'],
  ['Mammoth Path', 'Guide a sleeping giant across a cracking lake.', 'Escort'],
  ['Hall of Frost Mirrors', 'The mirrors show each of you as the other.', 'Swap control'],
  ['Avalanche Run', 'Outrun the snow together. If one falls, the other pulls them up.', 'Chase'],
  ['The Frozen Prince', 'A prince frozen for a thousand years holds the last piece of the map.', 'Story'],
  ['Queen of Winter', "Melt the queen's heart, not her walls.", 'Realm guardian'],
  // Throne of Shadows
  ['Edge of Maaya', 'Here the world is only a dream. Nothing is where it seems.', 'Illusion'],
  ['Shadow Twins', 'Your shadows walk away from you and have to be caught.', 'Chase'],
  ['The Door With No Wall', 'A door stands alone, and each of you sees a different world through it.', 'Two worlds'],
  ['Memory Thief', 'Something steals your memories of the journey. Remind each other.', 'Recall'],
  ['Stairs of Doubt', 'The stairs vanish if either of you stops moving together.', 'Trust'],
  ['Hall of Forgotten Heroes', 'Statues of every pair who came before you, and failed.', 'Story'],
  ['The Split', 'Maaya pulls you into two worlds. Work together without seeing each other.', 'Split worlds'],
  ['Clockless Tower', 'No up, no down, no time. Only the voice of your partner.', 'Sound guide'],
  ['The Last Light', 'Carry the last flame of the world to the top of the tower.', 'Escort'],
  ['Heart of Maaya', 'Face Maaya, who dreamed all the worlds, together.', 'Final guardian'],
];

export const LEVELS = L.map(([title, mystery, coop], i) => ({
  n: i + 1, title, mystery, coop, realm: Math.floor(i / 10),
}));

export const realmOf = (n) => REALMS[Math.floor((n - 1) / 10)];
