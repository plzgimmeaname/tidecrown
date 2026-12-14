import type {
  BuildKind, Monument, Reward, Skill, TechId, Terrain, TribeId, UnitType,
} from './types';

export interface UnitDef {
  name: string; cost: number; hp: number; atk: number; def: number; move: number; range: number;
  skills: Skill[]; tech?: TechId;
}

const u = (
  name: string, cost: number, hp: number, atk: number, def: number, move: number, range: number,
  skills: Skill[], tech?: TechId,
): UnitDef => ({ name, cost, hp, atk, def, move, range, skills, tech });

export const UNITS: Record<UnitType, UnitDef> = {
  militia: u('Militia', 2, 10, 2, 2, 1, 1, ['dash', 'fortify']),
  bowman: u('Bowman', 3, 10, 2, 1, 1, 2, ['dash', 'fortify'], 'woodcraft'),
  outrider: u('Outrider', 3, 10, 2, 1, 2, 1, ['dash', 'escape'], 'saddlery'),
  shieldbearer: u('Shieldbearer', 3, 15, 1, 3, 1, 1, ['fortify'], 'fortification'),
  blademaster: u('Blademaster', 5, 15, 3, 3, 1, 1, ['dash'], 'smelting'),
  lancer: u('Lancer', 8, 10, 3.5, 1, 3, 1, ['dash', 'persist'], 'lancecraft'),
  ballista: u('Ballista', 8, 10, 4, 0.5, 1, 3, [], 'siegecraft'),
  shade: u('Shade', 8, 5, 2.5, 0.5, 2, 1, ['dash', 'stealth', 'noRetaliate', 'stiff', 'scout'], 'shadecraft'),
  mender: u('Mender', 5, 10, 0, 1, 1, 0, ['heal'], 'herbalism'),
  settler: u('Settler', 9, 10, 0, 1, 1, 0, ['settle', 'stiff'], 'roadbuilding'),
  colossus: u('Colossus', 0, 40, 5, 4, 1, 1, []),
  ferry: u('Ferry', 0, 10, 0, 1, 2, 0, ['naval', 'stiff']),
  skiff: u('Skiff', 5, 10, 2, 1.5, 3, 2, ['dash', 'naval', 'stiff', 'scout'], 'sailing'),
  dreadhull: u('Dreadhull', 12, 20, 4, 3, 2, 2, ['dash', 'naval', 'stiff'], 'tidecraft'),
  steppeRunner: u('Steppe Runner', 3, 10, 2, 1, 3, 1, ['dash', 'escape'], 'saddlery'),
  reedSkiff: u('Reed Skiff', 4, 10, 2, 1.5, 4, 2, ['dash', 'escape', 'naval', 'stiff', 'scout'], 'sailing'),
  stonebrand: u('Stonebrand', 4, 15, 2, 3.5, 1, 1, ['fortify'], 'fortification'),
  lightbearer: u('Lightbearer', 5, 12, 1, 2, 2, 1, ['heal', 'dash'], 'herbalism'),
  kite: u('Sky Kite', 5, 8, 2, 1, 2, 1, ['fly', 'dash', 'escape', 'scout', 'stiff']),
  tideguard: u('Tideguard', 3, 10, 2, 2, 1, 1, ['dash', 'fortify', 'amphibious']),
  longbow: u('Longbow', 6, 10, 3, 1, 1, 3, ['dash', 'fortify', 'scout'], 'fletching'),
  grenadier: u('Grenadier', 9, 15, 4, 2, 1, 2, ['dash'], 'blastworks'),
  warden: u('Warden', 11, 20, 4, 3, 2, 1, ['dash', 'escape'], 'chivalry'),
  sandrider: u('Sand Rider', 4, 12, 2.5, 1, 2, 1, ['dash', 'escape'], 'saddlery'),
  frostguard: u('Frostguard', 3, 13, 2, 3, 1, 1, ['dash', 'fortify']),
  mirestalker: u('Mire Stalker', 7, 8, 2.5, 1, 2, 1, ['dash', 'stealth', 'noRetaliate', 'stiff'], 'shadecraft'),
  slinger: u('Slinger', 2, 10, 1.5, 1, 1, 2, ['dash', 'fortify'], 'woodcraft'),
  ironclad: u('Ironclad', 7, 18, 3, 4, 1, 1, ['dash', 'fortify'], 'smelting'),
  corsair: u('Corsair', 6, 12, 3, 1.5, 3, 2, ['dash', 'persist', 'naval', 'stiff'], 'sailing'),
  paragon: u('Paragon', 16, 30, 5, 4, 2, 1, ['dash', 'persist', 'fortify', 'scout'], 'sovereignty'),
};

export interface TribeDef {
  name: string; blurb: string; color: string; dark: string; tech: TechId; perk: string;
  bias: Partial<Record<Terrain, number>>;
  /** terrain that fills the land around the capital */
  home?: Terrain;
  replaces?: Partial<Record<UnitType, UnitType>>;
  extra?: UnitType[];
  cities: string[];
  native?: Terrain; coins?: number; hp?: number; capacity?: number; cheapTech?: number; harvest?: number;
  mineCoin?: boolean; harborCoin?: boolean;
}

const names = (s: string) => s.split(' ');

export const TRIBES: Record<TribeId, TribeDef> = {
  ashveil: { name: 'Ashveil', blurb: 'Miners of the cinder ridges.', color: '#d9573b', dark: '#8d2f1d', tech: 'delving', bias: { mountain: 1.7, forest: 0.7 }, cities: names('Emberhold Cindral Sootmark Ashfen Kilnreach Slagport Pyre'), perk: "Every mine earns +1 coin", mineCoin: true },
  brindlemoor: { name: 'Brindlemoor', blurb: 'Patient farmers of the lowlands.', color: '#e0b32f', dark: '#8f6c12', tech: 'foraging', bias: { field: 1.4, mountain: 0.6 }, cities: names('Harrowby Meadwick Oatlea Brindle Furrow Haycombe Tilling'), perk: "Harvesting costs 1 coin", harvest: 1 },
  corran: { name: 'Corran', blurb: 'Hunters who live under the canopy.', color: '#3fa257', dark: '#1f6133', tech: 'trapping', bias: { forest: 2 }, cities: names('Fernhollow Thicket Mossgate Larchmoot Bracken Yewden Antler'), perk: "At home in forests: move freely and defend better", native: 'forest' },
  saltmere: { name: 'Saltmere', blurb: 'Fisherfolk of the grey coast.', color: '#2f9fb3', dark: '#146171', tech: 'netting', bias: { field: 1, forest: 0.8 }, cities: names('Brinewick Gullstead Cockle Saltby Netherquay Driftholm Kelp'), perk: "Every harbour earns +1 coin", harborCoin: true },
  velmire: { name: 'Velmire', blurb: 'Keepers of lamps in the marsh.', color: '#9b6bd6', dark: '#5d389a', tech: 'foraging', bias: { forest: 1.3 }, replaces: { mender: 'lightbearer' }, cities: names('Candlefen Vigil Lumen Mirewatch Wickmoor Halo Glimmer'), perk: "Lightbearer: a swift, sturdy healer" },
  orrin: { name: 'Orrin', blurb: 'Riders of the open steppe.', color: '#e8823a', dark: '#99491a', tech: 'saddlery', bias: { field: 1.8, forest: 0.4, mountain: 0.5 }, replaces: { outrider: 'steppeRunner' }, cities: names('Tirga Ulan Khor Saddleby Windmark Eskel Dura'), perk: "Steppe Runner: a faster rider" },
  quillan: { name: 'Quillan', blurb: 'Reed-boat raiders of the deltas.', color: '#e2659a', dark: '#97315f', tech: 'netting', bias: { field: 1.1 }, replaces: { skiff: 'reedSkiff' }, cities: names('Rushford Sedge Quill Ibisport Mallow Heron Wadefold'), perk: "Reed Skiff: a ship that strikes and slips away" },
  tharn: { name: 'Tharn', blurb: 'Stubborn masons of the high passes.', color: '#8794a8', dark: '#4c586b', tech: 'delving', bias: { mountain: 2 }, replaces: { shieldbearer: 'stonebrand' }, cities: names('Grimstair Holt Keldrun Anvil Cairnby Tor Bastion'), perk: "Stonebrand: a tougher shieldbearer" },
  skyborne: { name: 'Skyborne', blurb: 'Kite pilots. Their Sky Kite ignores terrain.', color: '#6fb6f2', dark: '#2c6ca6', tech: 'trapping', bias: { mountain: 1.3 }, extra: ['kite'], cities: names('Aerie Zephyr Updraft Cloudrest Gale Perch Halcyon'), perk: "Sky Kite: a flyer from the first turn" },
  tidecallers: { name: 'Tidecallers', blurb: 'Amphibians. Tideguard wade through shallows.', color: '#33c7a1', dark: '#11785f', tech: 'netting', bias: { forest: 0.8 }, replaces: { militia: 'tideguard' }, cities: names('Nerith Abyssa Coral Lull Undertow Pelagia Murmur'), perk: "Tideguard: wades through shallows" },
  sunscar: { name: 'Sunscar', blurb: 'Caravan lords of the red dunes.', color: '#d9a441', dark: '#8a5a12', tech: 'saddlery', bias: {}, home: 'desert', replaces: { outrider: 'sandrider' }, cities: names('Qaresh Dunmere Saffra Mirage Oasis Kessar Sirocco'), perk: "Sand Rider. At home in deserts", native: 'desert' },
  rimehold: { name: 'Rimehold', blurb: 'Wardens of the frozen north.', color: '#9ec7e8', dark: '#3d6488', tech: 'trapping', bias: {}, home: 'snow', replaces: { militia: 'frostguard' }, cities: names('Hoarfrost Skjold Whitemere Isgard Rimewatch Floe Borea'), perk: "Frostguard. At home in snow", native: 'snow' },
  fenwardens: { name: 'Fen Wardens', blurb: 'Silent hunters of the bog.', color: '#7d9b3c', dark: '#43581a', tech: 'foraging', bias: {}, home: 'marsh', replaces: { shade: 'mirestalker' }, cities: names('Sallow Quagmire Toadmoor Peat Willowfen Murk Bulrush'), perk: "Mire Stalker. At home in marshes", native: 'marsh' },
  highmoor: { name: 'Highmoor', blurb: 'Slingers of the green hills.', color: '#a3c25a', dark: '#5c7324', tech: 'delving', bias: {}, home: 'hills', replaces: { bowman: 'slinger' }, cities: names('Tumulus Barrow Knapp Fellgate Crag Downs Heathtop'), perk: "Slinger. At home in hills", native: 'hills' },
  ironvale: { name: 'Ironvale', blurb: 'Smiths who wear their work.', color: '#b9646a', dark: '#6e2d33', tech: 'delving', bias: { mountain: 1.4 }, replaces: { blademaster: 'ironclad' }, cities: names('Anvilgate Ferrum Bellows Crucible Temper Rivet Quench'), perk: "Ironclad: a heavy blademaster" },
  blacksail: { name: 'Blacksail', blurb: 'Raiders who own no harbour long.', color: '#5a6172', dark: '#262b38', tech: 'netting', bias: {}, replaces: { skiff: 'corsair' }, cities: names('Gibbet Wrackport Skerry Plunder Reefgard Scuttle Bilge'), perk: "Corsair: a ship that keeps firing" },
  goldmarch: { name: 'Goldmarch', blurb: 'Merchants before all else.', color: '#f0cf3a', dark: '#8f7400', tech: 'foraging', bias: { field: 1.3 }, cities: names('Aurum Ledger Florin Tollgate Mintwell Bazaar Guilder'), perk: "Starts with 12 extra coins", coins: 12 },
  inkspire: { name: 'Inkspire', blurb: 'Scholars with ink on their sleeves.', color: '#6f7fe0', dark: '#343f94', tech: 'foraging', bias: {}, cities: names('Quillhall Folio Vellum Archive Scriptor Codex Margin'), perk: "Techs cost 12% less", cheapTech: 0.12 },
  stonefold: { name: 'Stonefold', blurb: 'Great houses behind thick walls.', color: '#b59a7a', dark: '#6b5438', tech: 'delving', bias: {}, cities: names('Fold Hearthkeep Mortar Cairn Longhall Buttress Lintel'), perk: "Each city supports 1 more unit", capacity: 1 },
  thornkin: { name: 'Thornkin', blurb: 'Bramble-hardened and stubborn.', color: '#c4477a', dark: '#73204a', tech: 'trapping', bias: { forest: 1.6 }, cities: names('Briar Hawthorn Nettle Sloe Burdock Thistle Bramble'), perk: "Units have +2 health", hp: 2 },
};

export interface TechDef { name: string; branch: 'Hearth' | 'Grove' | 'Stone' | 'Tide' | 'Way'; tier: 1 | 2 | 3 | 4 | 5; needs: TechId[]; unlocks: string; icon: string }
const t = (name: string, branch: TechDef['branch'], tier: TechDef['tier'], icon: string, unlocks: string, ...needs: TechId[]): TechDef => ({ name, branch, tier, icon, unlocks, needs });

export const TECHS: Record<TechId, TechDef> = {
  foraging: t('Foraging', 'Hearth', 1, '🫐', 'Gather berries'),
  cultivation: t('Cultivation', 'Hearth', 2, '🌾', 'Farms on grain', 'foraging'),
  granaries: t('Granaries', 'Hearth', 3, '🏺', 'Granary, boosted by farms', 'cultivation'),
  irrigation: t('Irrigation', 'Hearth', 4, '💧', 'Every farm earns +1 coin a turn', 'granaries'),
  herbalism: t('Herbalism', 'Hearth', 2, '🌿', 'Mender, who heals allies', 'foraging'),
  ceremony: t('Ceremony', 'Hearth', 3, '🕯️', 'Shrines', 'herbalism'),
  medicine: t('Medicine', 'Hearth', 4, '⚕️', 'Units in your lands heal 3 each turn', 'ceremony'),
  scholarship: t('Scholarship', 'Hearth', 4, '📚', 'Libraries: cheaper research, +1 coin', 'ceremony'),
  trapping: t('Trapping', 'Grove', 1, '🏹', 'Hunt game'),
  woodcraft: t('Woodcraft', 'Grove', 2, '🪓', 'Bowman, lumber camps, clear forest', 'trapping'),
  joinery: t('Joinery', 'Grove', 3, '🪚', 'Sawmill, boosted by camps', 'woodcraft'),
  fletching: t('Fletching', 'Grove', 3, '🎯', 'Longbow, range 3', 'woodcraft'),
  shadecraft: t('Shadecraft', 'Grove', 2, '🌘', 'Shade, forest defence, grow forest', 'trapping'),
  wildbond: t('Wildbond', 'Grove', 3, '🦌', 'Burn forest, move freely in forest', 'shadecraft'),
  stewardship: t('Stewardship', 'Grove', 4, '🌳', '+1 coin per 3 forests in your borders', 'wildbond'),
  delving: t('Delving', 'Stone', 1, '⛰️', 'Cross mountains'),
  mining: t('Mining', 'Stone', 2, '⛏️', 'Mines on ore', 'delving'),
  smelting: t('Smelting', 'Stone', 3, '🔥', 'Blademaster, forge boosted by mines', 'mining'),
  deepmining: t('Deep mining', 'Stone', 3, '💎', 'Every mine earns +1 coin a turn', 'mining'),
  blastworks: t('Blastworks', 'Stone', 4, '💣', 'Grenadier', 'smelting'),
  fortification: t('Fortification', 'Stone', 2, '🛡️', 'Shieldbearer, mountain defence', 'delving'),
  siegecraft: t('Siegecraft', 'Stone', 3, '🏗️', 'Ballista', 'fortification'),
  masonry: t('Masonry', 'Stone', 4, '🧱', 'Much stronger defence in every city', 'siegecraft'),
  netting: t('Netting', 'Tide', 1, '🎣', 'Fish shoals, water defence'),
  sailing: t('Sailing', 'Tide', 2, '⛵', 'Harbours, ferries, skiffs', 'netting'),
  navigation: t('Navigation', 'Tide', 3, '🧭', 'Cross deep ocean', 'sailing'),
  cartography: t('Cartography', 'Tide', 4, '🗺️', 'Ships attack from 1 further', 'navigation'),
  pearling: t('Pearling', 'Tide', 2, '🦪', 'Pearl beds', 'netting'),
  tidecraft: t('Tidecraft', 'Tide', 3, '🌊', 'Dreadhull warship', 'pearling'),
  seamanship: t('Seamanship', 'Tide', 4, '⚓', 'Ships move 1 further', 'tidecraft'),
  saddlery: t('Saddlery', 'Way', 1, '🐎', 'Outrider'),
  roadbuilding: t('Roadbuilding', 'Way', 2, '🛤️', 'Roads, bridges, settlers', 'saddlery'),
  trade: t('Trade', 'Way', 3, '⚖️', 'Market, earns from neighbours', 'roadbuilding'),
  logistics: t('Logistics', 'Way', 3, '🚚', 'Land units move 1 further from roads and cities', 'roadbuilding'),
  banking: t('Banking', 'Way', 4, '🏦', 'Earn 1 coin per 10 saved (up to 5)', 'trade'),
  envoys: t('Envoys', 'Way', 2, '🕊️', 'Peace treaties and embassies', 'saddlery'),
  lancecraft: t('Lancecraft', 'Way', 3, '🗡️', 'Lancer', 'envoys'),
  chivalry: t('Chivalry', 'Way', 4, '🏇', 'Warden, armoured cavalry', 'lancecraft'),
  sovereignty: t('Sovereignty', 'Way', 5, '👑', 'Paragon, and +1 coin per city', 'banking', 'chivalry'),
  husbandry: t('Husbandry', 'Hearth', 2, '🐑', 'Harvests cost 1 coin, harvest spice', 'foraging'),
  orchards: t('Orchards', 'Hearth', 3, '🍎', 'Orchard on berries', 'husbandry'),
  spicecraft: t('Spicecraft', 'Hearth', 3, '🌶️', 'Plantation on desert spice', 'husbandry'),
  drainage: t('Drainage', 'Hearth', 3, '🚰', 'Stilt farms, cross marshes freely', 'cultivation'),
  festivals: t('Festivals', 'Hearth', 5, '🎪', 'Parks and shrines earn +1 coin', 'medicine', 'scholarship'),
  furtrade: t('Fur trade', 'Grove', 2, '🦊', 'Harvest furs, trapper posts on snow', 'trapping'),
  tracking: t('Tracking', 'Grove', 3, '🐾', '+1 attack from forests', 'shadecraft'),
  forestry: t('Forestry', 'Grove', 4, '🌲', 'Lumber camps earn +1 coin', 'joinery'),
  quarrying: t('Quarrying', 'Stone', 2, '🪨', 'Quarries on hill stone', 'delving'),
  mountaineering: t('Mountaineering', 'Stone', 3, '🧗', 'Cross hills and snow freely', 'quarrying'),
  engineering: t('Engineering', 'Stone', 5, '⚙️', 'Everything you build costs 2 less', 'masonry', 'blastworks'),
  shipwrights: t('Shipwrights', 'Tide', 3, '🔨', 'Ship refits cost half', 'sailing'),
  aquaculture: t('Aquaculture', 'Tide', 3, '🐟', 'Fisheries on shoals', 'pearling'),
  lighthouses: t('Lighthouses', 'Tide', 4, '💡', 'Harbours earn +1 coin', 'shipwrights'),
  admiralty: t('Admiralty', 'Tide', 5, '🏴', 'Ships gain +1 attack', 'cartography', 'seamanship'),
  wayfinding: t('Wayfinding', 'Way', 2, '🐪', 'Move 1 further when setting out from desert', 'saddlery'),
  taxation: t('Taxation', 'Way', 3, '🧾', 'Cities of level 3 and up earn +1 coin', 'envoys'),
  caravans: t('Caravans', 'Way', 4, '🧺', 'Linked cities earn +1 coin', 'trade'),
  drill: t('Drill', 'Way', 4, '🥁', 'Land fighters next to the foe gain +0.5 attack', 'logistics'),
};

/** Progression: learning techs carries a tribe into later ages. */
export const AGES = [
  { name: 'Age of Embers', techs: 0, perk: 'Your story begins' },
  { name: 'Age of Timber', techs: 5, perk: '+1 coin every turn and a gift of 5 coins' },
  { name: 'Age of Stone', techs: 12, perk: 'Every city gains 1 population' },
  { name: 'Age of Tides', techs: 20, perk: 'New units arrive with +3 health' },
  { name: 'Age of Crowns', techs: 30, perk: '+3 more coins every turn' },
] as const;
export const ageOf = (techCount: number) => AGES.reduce((age, a, i) => (techCount >= a.techs ? i : age), 0);

export interface BuildDef {
  name: string; cost: number; tech: TechId; on: Terrain[]; needs?: string; pop: number;
}
const DRY: Terrain[] = ['field', 'desert', 'snow'];
export const BUILDINGS: Record<BuildKind, BuildDef> = {
  farm: { name: 'Farm', cost: 5, tech: 'cultivation', on: ['field'], needs: 'grain', pop: 2 },
  orchard: { name: 'Orchard', cost: 5, tech: 'orchards', on: ['field'], needs: 'berries', pop: 2 },
  plantation: { name: 'Plantation', cost: 5, tech: 'spicecraft', on: ['desert'], needs: 'spice', pop: 2 },
  stiltFarm: { name: 'Stilt farm', cost: 5, tech: 'drainage', on: ['marsh'], needs: 'reeds', pop: 2 },
  lumberCamp: { name: 'Lumber camp', cost: 3, tech: 'woodcraft', on: ['forest'], pop: 1 },
  trapperPost: { name: 'Trapper post', cost: 5, tech: 'furtrade', on: ['snow'], needs: 'furs', pop: 2 },
  mine: { name: 'Mine', cost: 5, tech: 'mining', on: ['mountain', 'hills'], needs: 'ore', pop: 2 },
  quarry: { name: 'Quarry', cost: 4, tech: 'quarrying', on: ['hills'], needs: 'stone', pop: 2 },
  harbor: { name: 'Harbour', cost: 7, tech: 'sailing', on: ['shallow'], pop: 1 },
  pearlBed: { name: 'Pearl bed', cost: 6, tech: 'pearling', on: ['shallow'], needs: 'pearls', pop: 2 },
  fishery: { name: 'Fishery', cost: 5, tech: 'aquaculture', on: ['shallow'], needs: 'shoals', pop: 2 },
  granary: { name: 'Granary', cost: 5, tech: 'granaries', on: DRY, pop: 0 },
  sawmill: { name: 'Sawmill', cost: 5, tech: 'joinery', on: DRY, pop: 0 },
  forge: { name: 'Forge', cost: 5, tech: 'smelting', on: DRY, pop: 0 },
  market: { name: 'Market', cost: 5, tech: 'trade', on: DRY, pop: 0 },
  shrine: { name: 'Shrine', cost: 8, tech: 'ceremony', on: [...DRY, 'forest', 'hills'], pop: 1 },
  library: { name: 'Library', cost: 8, tech: 'scholarship', on: DRY, pop: 1 },
  road: { name: 'Road', cost: 3, tech: 'roadbuilding', on: [...DRY, 'forest', 'hills', 'marsh'], pop: 0 },
  bridge: { name: 'Bridge', cost: 5, tech: 'roadbuilding', on: ['shallow'], pop: 0 },
};

export const MONUMENTS: Record<Monument, { name: string; goal: string }> = {
  hallOfArms: { name: 'Hall of Arms', goal: 'Defeat 10 enemy units' },
  crownSpire: { name: 'Crown Spire', goal: 'Raise a city to level 5' },
  pillarOfAccord: { name: 'Pillar of Accord', goal: 'Hold a peace treaty for 5 turns' },
  wayfarersArch: { name: "Wayfarer's Arch", goal: 'Link 4 cities to your capital' },
  silverGate: { name: 'Silver Gate', goal: 'Save up 80 coins' },
};

export const REWARDS: Record<Reward, { name: string; text: string }> = {
  workshop: { name: 'Workshop', text: '+1 coin every turn' },
  levy: { name: 'Levy', text: 'A free militia joins' },
  rampart: { name: 'Rampart', text: 'Much stronger city defence' },
  treasury: { name: 'Treasury', text: '+6 coins now' },
  bloom: { name: 'Bloom', text: '+3 population' },
  borderGrowth: { name: 'Border growth', text: 'Claim a wider territory' },
  park: { name: 'Park', text: '+1 coin and score' },
  colossus: { name: 'Colossus', text: 'A giant joins you' },
};

export const MAP_SIZES = { tiny: 11, small: 14, normal: 18, large: 22, huge: 26, giant: 30 } as const;
export const TERRAIN_NAMES: Record<Terrain, string> = {
  field: 'Field', forest: 'Forest', mountain: 'Mountain', hills: 'Hills', desert: 'Desert',
  marsh: 'Marsh', snow: 'Snowfield', shallow: 'Shallows', ocean: 'Deep ocean',
};
export const TURN_LIMIT = 30;
