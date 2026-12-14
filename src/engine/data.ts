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
  paragon: u('Paragon', 16, 30, 5, 4, 2, 1, ['dash', 'persist', 'fortify', 'scout'], 'sovereignty'),
};

export interface TribeDef {
  name: string; blurb: string; color: string; dark: string; tech: TechId;
  bias: Partial<Record<Terrain, number>>;
  replaces?: Partial<Record<UnitType, UnitType>>;
  extra?: UnitType[];
  cities: string[];
}

const names = (s: string) => s.split(' ');

export const TRIBES: Record<TribeId, TribeDef> = {
  ashveil: { name: 'Ashveil', blurb: 'Miners of the cinder ridges.', color: '#d9573b', dark: '#8d2f1d', tech: 'delving', bias: { mountain: 1.7, forest: 0.7 }, cities: names('Emberhold Cindral Sootmark Ashfen Kilnreach Slagport Pyre') },
  brindlemoor: { name: 'Brindlemoor', blurb: 'Patient farmers of the lowlands.', color: '#e0b32f', dark: '#8f6c12', tech: 'foraging', bias: { field: 1.4, mountain: 0.6 }, cities: names('Harrowby Meadwick Oatlea Brindle Furrow Haycombe Tilling') },
  corran: { name: 'Corran', blurb: 'Hunters who live under the canopy.', color: '#3fa257', dark: '#1f6133', tech: 'trapping', bias: { forest: 2 }, cities: names('Fernhollow Thicket Mossgate Larchmoot Bracken Yewden Antler') },
  saltmere: { name: 'Saltmere', blurb: 'Fisherfolk of the grey coast.', color: '#2f9fb3', dark: '#146171', tech: 'netting', bias: { field: 1, forest: 0.8 }, cities: names('Brinewick Gullstead Cockle Saltby Netherquay Driftholm Kelp') },
  velmire: { name: 'Velmire', blurb: 'Keepers of lamps in the marsh.', color: '#9b6bd6', dark: '#5d389a', tech: 'foraging', bias: { forest: 1.3 }, replaces: { mender: 'lightbearer' }, cities: names('Candlefen Vigil Lumen Mirewatch Wickmoor Halo Glimmer') },
  orrin: { name: 'Orrin', blurb: 'Riders of the open steppe.', color: '#e8823a', dark: '#99491a', tech: 'saddlery', bias: { field: 1.8, forest: 0.4, mountain: 0.5 }, replaces: { outrider: 'steppeRunner' }, cities: names('Tirga Ulan Khor Saddleby Windmark Eskel Dura') },
  quillan: { name: 'Quillan', blurb: 'Reed-boat raiders of the deltas.', color: '#e2659a', dark: '#97315f', tech: 'netting', bias: { field: 1.1 }, replaces: { skiff: 'reedSkiff' }, cities: names('Rushford Sedge Quill Ibisport Mallow Heron Wadefold') },
  tharn: { name: 'Tharn', blurb: 'Stubborn masons of the high passes.', color: '#8794a8', dark: '#4c586b', tech: 'delving', bias: { mountain: 2 }, replaces: { shieldbearer: 'stonebrand' }, cities: names('Grimstair Holt Keldrun Anvil Cairnby Tor Bastion') },
  skyborne: { name: 'Skyborne', blurb: 'Kite pilots. Their Sky Kite ignores terrain.', color: '#6fb6f2', dark: '#2c6ca6', tech: 'trapping', bias: { mountain: 1.3 }, extra: ['kite'], cities: names('Aerie Zephyr Updraft Cloudrest Gale Perch Halcyon') },
  tidecallers: { name: 'Tidecallers', blurb: 'Amphibians. Tideguard wade through shallows.', color: '#33c7a1', dark: '#11785f', tech: 'netting', bias: { forest: 0.8 }, replaces: { militia: 'tideguard' }, cities: names('Nerith Abyssa Coral Lull Undertow Pelagia Murmur') },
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
  cartography: t('Cartography', 'Tide', 4, '🗺️', 'All your units see further', 'navigation'),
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
};

/** Progression: learning techs carries a tribe into later ages. */
export const AGES = [
  { name: 'Age of Embers', techs: 0, perk: 'Your story begins' },
  { name: 'Age of Timber', techs: 4, perk: '+1 coin every turn and a gift of 5 coins' },
  { name: 'Age of Stone', techs: 8, perk: 'Every city gains 1 population' },
  { name: 'Age of Tides', techs: 14, perk: 'New units arrive with +3 health' },
  { name: 'Age of Crowns', techs: 21, perk: '+3 more coins every turn' },
] as const;
export const ageOf = (techCount: number) => AGES.reduce((age, a, i) => (techCount >= a.techs ? i : age), 0);

export interface BuildDef {
  name: string; cost: number; tech: TechId; on: Terrain[]; needs?: string; pop: number;
}
export const BUILDINGS: Record<BuildKind, BuildDef> = {
  farm: { name: 'Farm', cost: 5, tech: 'cultivation', on: ['field'], needs: 'grain', pop: 2 },
  lumberCamp: { name: 'Lumber camp', cost: 3, tech: 'woodcraft', on: ['forest'], pop: 1 },
  mine: { name: 'Mine', cost: 5, tech: 'mining', on: ['mountain'], needs: 'ore', pop: 2 },
  harbor: { name: 'Harbour', cost: 7, tech: 'sailing', on: ['shallow'], pop: 1 },
  pearlBed: { name: 'Pearl bed', cost: 6, tech: 'pearling', on: ['shallow'], needs: 'pearls', pop: 2 },
  granary: { name: 'Granary', cost: 5, tech: 'granaries', on: ['field'], pop: 0 },
  sawmill: { name: 'Sawmill', cost: 5, tech: 'joinery', on: ['field'], pop: 0 },
  forge: { name: 'Forge', cost: 5, tech: 'smelting', on: ['field'], pop: 0 },
  market: { name: 'Market', cost: 5, tech: 'trade', on: ['field'], pop: 0 },
  shrine: { name: 'Shrine', cost: 8, tech: 'ceremony', on: ['field', 'forest'], pop: 1 },
  library: { name: 'Library', cost: 8, tech: 'scholarship', on: ['field'], pop: 1 },
  road: { name: 'Road', cost: 3, tech: 'roadbuilding', on: ['field', 'forest'], pop: 0 },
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
  scouting: { name: 'Scouts', text: 'Reveal a wide area' },
  rampart: { name: 'Rampart', text: 'Much stronger city defence' },
  treasury: { name: 'Treasury', text: '+6 coins now' },
  bloom: { name: 'Bloom', text: '+3 population' },
  borderGrowth: { name: 'Border growth', text: 'Claim a wider territory' },
  park: { name: 'Park', text: '+1 coin and score' },
  colossus: { name: 'Colossus', text: 'A giant joins you' },
};

export const MAP_SIZES = { tiny: 11, small: 13, normal: 16, large: 19 } as const;
export const TURN_LIMIT = 30;
