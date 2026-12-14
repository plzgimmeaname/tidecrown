export type Terrain = 'field' | 'forest' | 'mountain' | 'hills' | 'desert' | 'marsh' | 'snow' | 'shallow' | 'ocean';
export type Resource = 'grain' | 'berries' | 'game' | 'ore' | 'shoals' | 'pearls' | 'spice' | 'furs' | 'reeds' | 'stone';
export type Building =
  | 'farm' | 'lumberCamp' | 'mine' | 'harbor' | 'pearlBed'
  | 'granary' | 'sawmill' | 'forge' | 'market' | 'shrine' | 'library'
  | 'plantation' | 'trapperPost' | 'quarry' | 'stiltFarm' | 'orchard' | 'fishery';
export type BuildKind = Building | 'road' | 'bridge';
export type TerraKind = 'clear' | 'burn' | 'grow';
export type Monument = 'hallOfArms' | 'crownSpire' | 'pillarOfAccord' | 'wayfarersArch' | 'silverGate';

export type TribeId =
  | 'ashveil' | 'brindlemoor' | 'corran' | 'saltmere' | 'velmire'
  | 'orrin' | 'quillan' | 'tharn' | 'skyborne' | 'tidecallers'
  | 'sunscar' | 'rimehold' | 'fenwardens' | 'highmoor' | 'ironvale'
  | 'blacksail' | 'goldmarch' | 'inkspire' | 'stonefold' | 'thornkin';

export type TechId =
  | 'foraging' | 'cultivation' | 'herbalism' | 'granaries' | 'ceremony'
  | 'trapping' | 'woodcraft' | 'shadecraft' | 'joinery' | 'wildbond'
  | 'delving' | 'mining' | 'fortification' | 'smelting' | 'siegecraft'
  | 'netting' | 'sailing' | 'pearling' | 'navigation' | 'tidecraft'
  | 'saddlery' | 'roadbuilding' | 'envoys' | 'lancecraft' | 'trade'
  | 'irrigation' | 'medicine' | 'scholarship' | 'fletching' | 'stewardship' | 'deepmining' | 'masonry'
  | 'blastworks' | 'cartography' | 'seamanship' | 'logistics' | 'banking' | 'chivalry' | 'sovereignty'
  | 'husbandry' | 'orchards' | 'spicecraft' | 'drainage' | 'festivals' | 'furtrade' | 'tracking' | 'forestry'
  | 'quarrying' | 'mountaineering' | 'engineering' | 'shipwrights' | 'aquaculture' | 'lighthouses' | 'admiralty'
  | 'wayfinding' | 'taxation' | 'caravans' | 'drill';

export type UnitType =
  | 'militia' | 'bowman' | 'outrider' | 'shieldbearer' | 'blademaster' | 'lancer'
  | 'ballista' | 'shade' | 'mender' | 'settler' | 'colossus'
  | 'ferry' | 'skiff' | 'dreadhull'
  | 'steppeRunner' | 'reedSkiff' | 'stonebrand' | 'lightbearer' | 'kite' | 'tideguard'
  | 'longbow' | 'grenadier' | 'warden' | 'paragon'
  | 'sandrider' | 'frostguard' | 'mirestalker' | 'slinger' | 'ironclad' | 'corsair';

export type Skill =
  | 'dash' | 'escape' | 'persist' | 'fortify' | 'stealth' | 'heal' | 'noRetaliate'
  | 'settle' | 'amphibious' | 'fly' | 'naval' | 'stiff' | 'scout';

export type Reward =
  | 'workshop' | 'levy' | 'rampart' | 'treasury' | 'bloom' | 'borderGrowth' | 'park' | 'colossus';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'brutal';
export type MapSize = 'tiny' | 'small' | 'normal' | 'large' | 'huge' | 'giant';
export type Climate = 'mixed' | 'temperate' | 'arid' | 'frozen' | 'wetlands';
export type MapType = 'dry' | 'lakes' | 'continents' | 'archipelago';
export type GameMode = 'score' | 'domination' | 'endless';

export interface PlayerSetup { tribe: TribeId; bot: boolean; name: string }
export interface GameSetup {
  seed: number;
  mode: GameMode;
  difficulty: Difficulty;
  mapSize: MapSize;
  mapType: MapType;
  climate: Climate;
  players: PlayerSetup[];
}

export interface Tile {
  t: Terrain;
  r?: Resource;
  b?: Building;
  level?: number;
  road?: boolean;
  bridge?: boolean;
  /** id of the city whose territory holds this tile */
  city?: number;
  village?: boolean;
  ruin?: boolean;
  monument?: Monument;
}

export interface Unit {
  id: number;
  type: UnitType;
  owner: number;
  at: number;
  hp: number;
  kills: number;
  veteran: boolean;
  /** extra max health from tribe and age */
  bonus?: number;
  home: number | null;
  moved: boolean;
  attacked: boolean;
  done: boolean;
  cargo?: UnitType;
}

export interface City {
  id: number;
  name: string;
  owner: number;
  at: number;
  /** player whose original capital this is, or -1 */
  capitalOf: number;
  level: number;
  pop: number;
  radius: number;
  wall: boolean;
  workshop: boolean;
  parks: number;
  linked: boolean;
  /** levels awaiting a reward choice */
  pending: number[];
}

export interface Player {
  id: number;
  tribe: TribeId;
  name: string;
  bot: boolean;
  alive: boolean;
  coins: number;
  techs: TechId[];
  kills: number;
  peace: number[];
  offers: number[];
  embassy: number[];
  peaceTurns: number;
  monuments: Monument[];
}

export interface GameState {
  setup: GameSetup;
  rng: number;
  turn: number;
  current: number;
  size: number;
  tiles: Tile[];
  players: Player[];
  units: Unit[];
  cities: City[];
  nextId: number;
  over: boolean;
  winner: number | null;
}

export type Action =
  | { type: 'move'; unit: number; to: number }
  | { type: 'attack'; unit: number; to: number }
  | { type: 'capture' | 'ruin' | 'recover' | 'mend' | 'found' | 'upgrade' | 'disband'; unit: number }
  | { type: 'train'; city: number; kind: UnitType }
  | { type: 'research'; tech: TechId }
  | { type: 'harvest'; at: number }
  | { type: 'build'; at: number; kind: BuildKind }
  | { type: 'terraform'; at: number; kind: TerraKind }
  | { type: 'monument'; at: number; kind: Monument }
  | { type: 'reward'; city: number; reward: Reward }
  | { type: 'offerPeace' | 'acceptPeace' | 'declareWar' | 'embassy'; target: number }
  | { type: 'endTurn' }
  | { type: 'resign' };

export type GameEvent =
  | { k: 'move'; unit: number; from: number; path: number[] }
  | { k: 'attack'; unit: number; from: number; to: number; dmg: number; ret: number; ranged: UnitType | null }
  | { k: 'die'; at: number; unit: number; type: UnitType; owner: number }
  | { k: 'fx'; at: number; fx: 'build' | 'capture' | 'levelup' | 'heal' | 'ruin' }
  | { k: 'age'; player: number; age: number }
  | { k: 'float'; at: number; text: string }
  | { k: 'sound'; name: 'build' | 'research' | 'capture' | 'levelup' | 'turn' | 'over' };
