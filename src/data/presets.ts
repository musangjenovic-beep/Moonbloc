import type {
  AnimationCategory,
  AnimationType,
  AspectFormat,
  BottomStyle,
  CameraPresetOption,
  CharacterConfig,
  CustomAssetCategory,
  CustomAssetMaterial,
  CustomAssetPart,
  CustomAssetPartShape,
  ExpressionType,
  GlassesType,
  HairStyle,
  HatType,
  LightingMood,
  PropType,
  SavedAssetRecord,
  SceneObject,
  SceneObjectType,
  ScenePresetId,
  SfxId,
  ShirtPattern,
  StoryTemplate,
  StudioProject,
  SubtitleStyle,
  TransitionType,
  VfxType,
  VideoFilterPreset,
  WeatherMode,
} from '../types/studio';

export const ANIMATION_CATEGORIES: { id: AnimationCategory; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'dance', label: 'Danses' },
  { id: 'surprise', label: 'Surprises' },
  { id: 'duo', label: 'Duos & Sketch' },
  { id: 'move', label: 'Marche' },
  { id: 'action', label: 'Actions' },
  { id: 'emotion', label: 'Émotions' },
];

export const ANIMATION_OPTIONS: {
  id: AnimationType;
  label: string;
  category: Exclude<AnimationCategory, 'all'>;
}[] = [
  // Déplacement
  { id: 'walk', label: 'Marche', category: 'move' },
  { id: 'walk_proud', label: 'Marche fière', category: 'move' },
  { id: 'talk_walk', label: 'Marcher & parler', category: 'move' },
  { id: 'sneak', label: 'Discret', category: 'move' },
  { id: 'run', label: 'Course', category: 'move' },
  { id: 'run_panic', label: 'Course panique', category: 'move' },
  // Danses (5 variantes)
  { id: 'dance', label: 'Danse Groove', category: 'dance' },
  { id: 'dance_afro', label: 'Danse Afrobeat', category: 'dance' },
  { id: 'dance_robot', label: 'Danse Robot', category: 'dance' },
  { id: 'dance_hiphop', label: 'Danse Hip-Hop', category: 'dance' },
  { id: 'dance_party', label: 'Danse Fête', category: 'dance' },
  // Surprises (4 variantes)
  { id: 'surprised', label: 'Sursaut', category: 'surprise' },
  { id: 'shocked_head', label: 'Choqué (tête)', category: 'surprise' },
  { id: 'scared_shake', label: 'Effrayé tremble', category: 'surprise' },
  { id: 'amazed', label: 'Émerveillé', category: 'surprise' },
  // Duos & Sketch
  { id: 'greet_duo', label: 'Se saluer', category: 'duo' },
  { id: 'handshake', label: 'Poignée de main', category: 'duo' },
  { id: 'high_five', label: 'Check / Tap', category: 'duo' },
  { id: 'argue_duo', label: 'Dispute sketch', category: 'duo' },
  { id: 'laugh_duo', label: 'Fou rire duo', category: 'duo' },
  // Actions & gestes
  { id: 'wave', label: 'Saluer', category: 'action' },
  { id: 'jump', label: 'Sauter', category: 'action' },
  { id: 'jump_spin', label: 'Saut tournant', category: 'action' },
  { id: 'clap', label: 'Applaudir', category: 'action' },
  { id: 'point', label: 'Pointer', category: 'action' },
  { id: 'victory', label: 'Victoire', category: 'action' },
  { id: 'talk', label: 'Parler', category: 'action' },
  { id: 'talk_loud', label: 'Débattre', category: 'action' },
  { id: 'sit', label: 'Assis', category: 'action' },
  { id: 'ride_moto', label: 'À moto', category: 'action' },
  { id: 'enter_bus', label: 'Monter au bus', category: 'action' },
  // Émotions & pause
  { id: 'laugh', label: 'Rire', category: 'emotion' },
  { id: 'cry', label: 'Pleurer', category: 'emotion' },
  { id: 'think', label: 'Réfléchir', category: 'emotion' },
  { id: 'angry_arms', label: 'Fâché', category: 'emotion' },
  { id: 'tired', label: 'Fatigué', category: 'emotion' },
  { id: 'idle', label: 'Pause', category: 'emotion' },
];

export const EXPRESSION_OPTIONS: { id: ExpressionType; label: string }[] = [
  { id: 'curious', label: 'Curieux' },
  { id: 'happy', label: 'Souriant' },
  { id: 'laugh', label: 'Rire' },
  { id: 'excited', label: 'Émerveillé' },
  { id: 'love', label: 'Amoureux' },
  { id: 'cool', label: 'Cool' },
  { id: 'talk', label: 'Parle' },
  { id: 'thinking', label: 'Réfléchit' },
  { id: 'shocked', label: 'Choqué' },
  { id: 'scared', label: 'Effrayé' },
  { id: 'angry', label: 'Fâché' },
  { id: 'sad', label: 'Triste' },
  { id: 'cry', label: 'Pleure' },
  { id: 'sleepy', label: 'Fatigué' },
  { id: 'dizzy', label: 'Sonné' },
];

export const HAIR_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'curly_afro', label: 'Bouclé studio' },
  { id: 'buzzed_fade', label: 'Dégradé net' },
  { id: 'fade_top', label: 'Ondulé' },
  { id: 'braids', label: 'Tresses' },
  { id: 'flattop', label: 'Coupe plate' },
  { id: 'dreads', label: 'Dreadlocks' },
  { id: 'afro', label: 'Afro' },
  { id: 'twists', label: 'Vanilles' },
];

export const HAT_OPTIONS: { id: HatType; label: string }[] = [
  { id: 'none', label: 'Aucun' },
  { id: 'crown', label: 'Couronne or' },
  { id: 'royal_crown', label: 'Couronne royale' },
  { id: 'tiara', label: 'Diadème' },
  { id: 'veil', label: 'Voile de mariée' },
  { id: 'cap', label: 'Casquette' },
  { id: 'bucket', label: 'Bob' },
  { id: 'chef_hat', label: 'Toque de chef' },
  { id: 'bowler', label: 'Chapeau melon' },
  { id: 'fedora', label: 'Chapeau fedora' },
  { id: 'beret', label: 'Béret chic' },
  { id: 'headband', label: 'Bandeau' },
];

export const GLASSES_OPTIONS: { id: GlassesType; label: string }[] = [
  { id: 'none', label: 'Aucune' },
  { id: 'sunglasses', label: 'Soleil classiques' },
  { id: 'round', label: 'Rondes dorées' },
  { id: 'aviator', label: 'Aviateur' },
  { id: 'cat_eye', label: 'Œil-de-chat' },
  { id: 'square', label: 'Carrées mode' },
  { id: 'pixel', label: 'Pixel rétro' },
  { id: 'heart', label: 'Cœur' },
  { id: 'visor', label: 'Visière futuriste' },
];

export const PROP_OPTIONS: { id: PropType; label: string }[] = [
  { id: 'none', label: 'Aucun' },
  { id: 'bouquet', label: 'Bouquet de mariée' },
  { id: 'scepter', label: 'Sceptre royal' },
  { id: 'briefcase', label: 'Mallette costume' },
  { id: 'umbrella', label: 'Parapluie' },
  { id: 'flower', label: 'Fleur / Rose' },
  { id: 'phone', label: 'Téléphone' },
  { id: 'mic', label: 'Micro' },
  { id: 'bag', label: 'Sac à dos' },
];

export const BOTTOM_STYLE_OPTIONS: { id: BottomStyle; label: string }[] = [
  { id: 'pants', label: 'Pantalon' },
  { id: 'suit_pants', label: 'Pantalon costume' },
  { id: 'denim_shorts', label: 'Short jean revers' },
  { id: 'shorts', label: 'Culotte / Short' },
  { id: 'skirt', label: 'Jupe' },
  { id: 'dress', label: 'Robe longue' },
  { id: 'wedding_dress', label: 'Robe de mariage' },
];

export const HAIR_COLOR_PALETTE = [
  '#111827',
  '#22150f',
  '#451a03',
  '#78350f',
  '#b45309',
  '#d97706',
  '#fde047',
  '#991b1b',
  '#e5e7eb',
  '#ec4899',
];

export const SHOE_PALETTE = [
  '#111827',
  '#1f2937',
  '#f8fafc',
  '#78350f',
  '#b45309',
  '#dc2626',
  '#fbbf24',
  '#ec4899',
  '#1d4ed8',
];

export const PATTERN_OPTIONS: { id: ShirtPattern; label: string }[] = [
  { id: 'sweatshirt', label: 'Sweat ample' },
  { id: 'solid', label: 'Uni' },
  { id: 'suit', label: 'Costume' },
  { id: 'tuxedo', label: 'Smoking' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'jacket', label: 'Veste' },
  { id: 'coat', label: 'Manteau' },
  { id: 'vest', label: 'Gilet' },
  { id: 'wedding_dress', label: 'Robe mariée' },
  { id: 'dress', label: 'Robe chic' },
  { id: 'traditional', label: 'Traditionnel' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'polo', label: 'Polo' },
  { id: 'tank', label: 'Débardeur' },
  { id: 'plaid', label: 'Carreaux' },
  { id: 'stripes', label: 'Rayures' },
  { id: 'wax', label: 'Wax' },
  { id: 'sport', label: 'Sport' },
  { id: 'chef', label: 'Boulanger' },
  { id: 'mayor', label: 'Maire' },
  { id: 'royal', label: 'Roi / Reine' },
  { id: 'uniform', label: 'Uniforme' },
  { id: 'custom', label: 'Perso' },
];

export const BODY_BUILD_OPTIONS: { id: 'auto' | 'pixar' | 'slim_tall' | 'athletic' | 'slender' | 'curvy' | 'broad' | 'average'; label: string }[] = [
  { id: 'auto', label: 'Automatique' },
  { id: 'pixar', label: 'Studio (jeune)' },
  { id: 'slim_tall', label: 'Élancé fin' },
  { id: 'athletic', label: 'Athlétique' },
  { id: 'slender', label: 'Mince' },
  { id: 'curvy', label: 'Courbé' },
  { id: 'broad', label: 'Large / Fort' },
  { id: 'average', label: 'Standard' },
];

export const HEAD_SHAPE_OPTIONS: { id: 'oval' | 'round' | 'angular' | 'heart'; label: string }[] = [
  { id: 'round', label: 'Arrondie' },
  { id: 'oval', label: 'Ovale' },
  { id: 'angular', label: 'Anguleuse' },
  { id: 'heart', label: 'Cœur' },
];

export const NOSE_SHAPE_OPTIONS: { id: 'button' | 'straight' | 'wide'; label: string }[] = [
  { id: 'button', label: 'Rond doux' },
  { id: 'straight', label: 'Droit fin' },
  { id: 'wide', label: 'Large affirmé' },
];

export const FACIAL_HAIR_OPTIONS: { id: 'none' | 'stubble' | 'mustache' | 'beard_trim'; label: string }[] = [
  { id: 'none', label: 'Aucune' },
  { id: 'stubble', label: 'Barbe de 3 jours' },
  { id: 'mustache', label: 'Moustache' },
  { id: 'beard_trim', label: 'Barbe taillée' },
];

export const SKIN_DETAIL_OPTIONS: { id: 'none' | 'freckles' | 'beauty_mark'; label: string }[] = [
  { id: 'none', label: 'Aucun' },
  { id: 'freckles', label: 'Taches rousseur' },
  { id: 'beauty_mark', label: 'Grain de beauté' },
];

export const EYE_COLOR_PALETTE = [
  '#3b2112',
  '#5a3418',
  '#7c4d21',
  '#3f4a22',
  '#1f5446',
  '#274a72',
  '#475569',
  '#16100d',
];

export const SCENE_OPTIONS: { id: ScenePresetId; label: string; desc: string }[] = [
  { id: 'avenue', label: 'Avenue du Rond-Point', desc: 'Statue dorée, fontaine et taxi-bus' },
  { id: 'marche', label: 'Place du Marché', desc: 'Boutiques colorées et étals animés' },
  { id: 'lagune', label: 'Bord de Lagune', desc: 'Promenade, palmiers et bassin bleu' },
  { id: 'classe', label: 'Salle de Classe', desc: 'Tableau craie, élèves assis et chaises bleues' },
  { id: 'boulangerie', label: 'Boulangerie', desc: 'Carrelage rouge/blanc, étagères pain et vitrine' },
  { id: 'mairie', label: 'Mairie & Colonnes', desc: 'Colonnes en pierre, volets bleus et grand escalier' },
  { id: 'palais', label: 'Palais Royal', desc: 'Marbre blanc, tapis rouge, or et arène TV' },
  { id: 'rue_marchande', label: 'Rue Marchande', desc: 'Barber, épicerie, maisons et montagne enneigée' },
  { id: 'fete_nuit', label: 'Fête de Nuit', desc: 'Guirlandes lumineuses et feux d’artifice animés' },
  { id: 'snack', label: 'Snack & Cuisine', desc: 'Comptoir burgers, fromages et fenêtre sur rue' },
  { id: 'salon', label: 'Salon Moderne', desc: 'Canapé, table basse, tapis et télé' },
  { id: 'concert', label: 'Scène de Concert', desc: 'Podium, enceintes et projecteurs' },
  { id: 'foot', label: 'Terrain de Foot', desc: 'Pelouse tracée, cages et gradins' },
];

export interface SceneObjectCatalogItem {
  type: SceneObjectType;
  label: string;
  category: 'Véhicules' | 'Bâtiments' | 'Nature' | 'Mobilier' | 'Scène';
  defaultColor: string;
  defaultScale: number;
}

export const SCENE_OBJECT_CATALOG: SceneObjectCatalogItem[] = [
  { type: 'car_red', label: 'Voiture Sport', category: 'Véhicules', defaultColor: '#ef4444', defaultScale: 1 },
  { type: 'car_yellow', label: 'Taxi Ville', category: 'Véhicules', defaultColor: '#facc15', defaultScale: 1 },
  { type: 'house', label: 'Maison', category: 'Bâtiments', defaultColor: '#fef08a', defaultScale: 1 },
  { type: 'kiosk', label: 'Boutique / Kiosque', category: 'Bâtiments', defaultColor: '#0ea5e9', defaultScale: 1 },
  { type: 'tree', label: 'Arbre feuillu', category: 'Nature', defaultColor: '#22c55e', defaultScale: 1 },
  { type: 'palm', label: 'Palmier', category: 'Nature', defaultColor: '#16a34a', defaultScale: 1 },
  { type: 'bench', label: 'Banc public', category: 'Mobilier', defaultColor: '#92400e', defaultScale: 1 },
  { type: 'table', label: 'Table', category: 'Mobilier', defaultColor: '#b45309', defaultScale: 1 },
  { type: 'chair', label: 'Chaise', category: 'Mobilier', defaultColor: '#64748b', defaultScale: 1 },
  { type: 'streetlamp', label: 'Lampadaire', category: 'Scène', defaultColor: '#475569', defaultScale: 1 },
  { type: 'speaker', label: 'Enceinte Concert', category: 'Scène', defaultColor: '#18181b', defaultScale: 1 },
  { type: 'ball', label: 'Ballon de Foot', category: 'Scène', defaultColor: '#f8fafc', defaultScale: 1 },
  { type: 'fountain_mini', label: 'Mini Fontaine', category: 'Scène', defaultColor: '#38bdf8', defaultScale: 1 },
  { type: 'crate', label: 'Caisse / Décor', category: 'Mobilier', defaultColor: '#d97706', defaultScale: 1 },
];

export const SFX_CATALOG: { id: SfxId; label: string; duration: number; color: string }[] = [
  { id: 'klaxon', label: 'Klaxon Taxi', duration: 0.7, color: '#f59e0b' },
  { id: 'rire', label: 'Rire', duration: 1.2, color: '#ec4899' },
  { id: 'choc', label: 'Choc !', duration: 0.8, color: '#ef4444' },
  { id: 'applaudissements', label: 'Applaudissements', duration: 1.8, color: '#10b981' },
  { id: 'whoosh', label: 'Whoosh', duration: 0.6, color: '#38bdf8' },
  { id: 'pop', label: 'Pop bulle', duration: 0.4, color: '#a855f7' },
  { id: 'tonnerre', label: 'Tonnerre', duration: 2.0, color: '#6366f1' },
  { id: 'victoire', label: 'Victoire !', duration: 1.4, color: '#eab308' },
  { id: 'sifflet', label: 'Sifflet foot', duration: 0.8, color: '#22c55e' },
  { id: 'notif', label: 'Alerte / Ting', duration: 0.5, color: '#14b8a6' },
];

export const VFX_CATALOG: { id: VfxType; label: string; duration: number; color: string }[] = [
  { id: 'confetti', label: 'Confettis', duration: 2.8, color: '#f59e0b' },
  { id: 'hearts', label: 'Cœurs', duration: 2.6, color: '#f43f5e' },
  { id: 'stars', label: 'Étoiles de choc', duration: 2.0, color: '#fde047' },
  { id: 'lightning', label: 'Éclair', duration: 1.2, color: '#38bdf8' },
  { id: 'smoke', label: 'Fumée', duration: 2.5, color: '#94a3b8' },
];

export function createSceneObject(type: SceneObjectType, index = 0): SceneObject {
  const meta = SCENE_OBJECT_CATALOG.find((m) => m.type === type) ?? SCENE_OBJECT_CATALOG[0];
  return {
    id: `obj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    name: `${meta.label} ${index + 1}`,
    x: Number((((index % 3) - 1) * 2.8).toFixed(1)),
    y: 0,
    z: Number((-2 - Math.floor(index / 3) * 2.4).toFixed(1)),
    rotationY: 0,
    scale: meta.defaultScale,
    color: meta.defaultColor,
  };
}

export const LIGHTING_OPTIONS: { id: LightingMood; label: string; swatch: string }[] = [
  { id: 'sun', label: 'Plein Soleil', swatch: '#5aa7f7' },
  { id: 'golden', label: 'Heure Dorée', swatch: '#f5a64b' },
  { id: 'sunset', label: 'Crépuscule', swatch: '#d96b68' },
  { id: 'night', label: 'Nuit Urbaine', swatch: '#1d2d57' },
];

export const WEATHER_OPTIONS: { id: WeatherMode; label: string }[] = [
  { id: 'clear', label: 'Clair' },
  { id: 'rain', label: 'Pluie' },
  { id: 'wind', label: 'Vent' },
];

export const TRANSITION_OPTIONS: { id: TransitionType; label: string; short: string }[] = [
  { id: 'none', label: 'Coupe sèche', short: 'Coupe' },
  { id: 'fade', label: 'Fondu noir', short: 'Noir' },
  { id: 'white_fade', label: 'Fondu blanc', short: 'Blanc' },
  { id: 'flash', label: 'Flash', short: 'Flash' },
  { id: 'zoom', label: 'Zoom', short: 'Zoom' },
  { id: 'slide', label: 'Glissement →', short: 'Gliss →' },
  { id: 'slide_up', label: 'Glissement ↑', short: 'Gliss ↑' },
  { id: 'wipe', label: 'Volet rideau', short: 'Volet' },
];

export const SUBTITLE_STYLE_OPTIONS: { id: SubtitleStyle; label: string }[] = [
  { id: 'tiktok-yellow', label: 'TikTok Jaune' },
  { id: 'white-pop', label: 'Blanc Pop' },
  { id: 'cyan-glow', label: 'Cyan Éclat' },
  { id: 'banner', label: 'Bandeau' },
];

export const FILTER_OPTIONS: { id: VideoFilterPreset; label: string; filter: string; preview: string }[] = [
  { id: 'none', label: 'Normal', filter: '', preview: 'linear-gradient(135deg, #3b82f6, #facc15)' },
  { id: 'cinema', label: 'Cinéma', filter: 'contrast(1.14) saturate(0.88) sepia(0.12)', preview: 'linear-gradient(135deg, #1e3a5f, #d97706)' },
  { id: 'warm', label: 'Chaud', filter: 'saturate(1.18) sepia(0.22) brightness(1.04)', preview: 'linear-gradient(135deg, #ea580c, #fde047)' },
  { id: 'cool', label: 'Froid', filter: 'hue-rotate(12deg) saturate(0.95) contrast(1.06)', preview: 'linear-gradient(135deg, #0284c7, #67e8f9)' },
  { id: 'retro', label: 'Rétro', filter: 'sepia(0.38) contrast(0.94) brightness(1.04)', preview: 'linear-gradient(135deg, #78350f, #fcd34d)' },
  { id: 'bw', label: 'Noir & Blanc', filter: 'grayscale(1) contrast(1.18)', preview: 'linear-gradient(135deg, #18181b, #d4d4d8)' },
  { id: 'vivid', label: 'Vif', filter: 'saturate(1.42) contrast(1.1)', preview: 'linear-gradient(135deg, #ec4899, #22c55e)' },
];

export function buildCssFilter(project: {
  filterPreset?: VideoFilterPreset;
  brightness?: number;
  contrast?: number;
  saturation?: number;
}): string {
  const preset = FILTER_OPTIONS.find((f) => f.id === (project.filterPreset ?? 'none'))?.filter ?? '';
  const b = project.brightness ?? 1;
  const c = project.contrast ?? 1;
  const s = project.saturation ?? 1;
  const parts: string[] = [];
  if (preset) parts.push(preset);
  if (Math.abs(b - 1) > 0.01) parts.push(`brightness(${b.toFixed(2)})`);
  if (Math.abs(c - 1) > 0.01) parts.push(`contrast(${c.toFixed(2)})`);
  if (Math.abs(s - 1) > 0.01) parts.push(`saturate(${s.toFixed(2)})`);
  return parts.join(' ').trim();
}

export const SKIN_PALETTE = ['#c98c63', '#a86e44', '#8e5a38', '#6f4226', '#d8a57a', '#53301c'];
export const SHIRT_PALETTE = ['#ef4444', '#facc15', '#a855f7', '#38bdf8', '#22c55e', '#f97316', '#ec4899', '#e2e8f0'];
export const PANTS_PALETTE = ['#f8fafc', '#2563eb', '#334155', '#18181b', '#78350f', '#0f766e'];

export const CAMERA_PRESETS: CameraPresetOption[] = [
  { id: 'wide', label: 'Plan large', position: [0.3, 3.4, 15.2], target: [0, 1.85, -3.5], fov: 50 },
  { id: 'front_hero', label: 'Face héros', position: [0.4, 2.25, 10.6], target: [0.2, 1.85, 2.8], fov: 44 },
  { id: 'two_shot', label: 'Dialogue 2P', position: [-2.4, 2.15, 9.6], target: [0.3, 1.8, 1.8], fov: 42 },
  { id: 'closeup', label: 'Gros plan', position: [0.9, 2.15, 7.6], target: [0.35, 1.9, 3.2], fov: 36 },
  { id: 'tracking', label: 'Travelling 3/4', position: [4.8, 2.45, 10.8], target: [0, 1.75, 0.5], fov: 45 },
  { id: 'ots', label: 'Plan épaule', position: [-1.8, 2.2, 6.2], target: [0.9, 1.85, 0.2], fov: 42 },
  { id: 'aerial', label: 'Plongée', position: [-12.5, 14.2, 13.5], target: [0, 1.0, -5], fov: 46 },
  { id: 'low_angle', label: 'Contre-plongée', position: [0.6, 0.95, 9.4], target: [0, 2.4, 0.5], fov: 50 },
];

export const DEFAULT_PROJECT: StudioProject = {
  id: 'proj-default-ville',
  title: 'Dans cette ville',
  createdAt: Date.now() - 86400_000,
  updatedAt: Date.now(),
  duration: 14,
  format: '9:16',
  scenePreset: 'avenue',
  lighting: 'sun',
  weather: 'clear',
  busSpeed: 0.75,
  busEnabled: true,
  motoEnabled: true,
  carEnabled: true,
  fountainHeight: 1.0,
  crowdEnabled: true,
  autoCamera: true,
  cameraShakeEnabled: true,
  audioEnabled: true,
  audioVolume: 0.55,
  lipSyncEnabled: true,
  speechEnabled: false,
  bubblesEnabled: true,
  subtitlesEnabled: true,
  subtitleScale: 1.0,
  subtitlePositionY: 72,
  filterPreset: 'none',
  brightness: 1.0,
  contrast: 1.0,
  saturation: 1.0,
  vignette: 0,
  exportQuality: '720p',
  showGuideFrame: true,
  scenes: [
    {
      id: 'scene-1',
      name: 'Ouverture Avenue',
      start: 0,
      end: 5.5,
      scenePreset: 'avenue',
      lighting: 'sun',
      weather: 'clear',
      transition: 'fade',
      transitionDuration: 0.5,
      busEnabled: true,
      motoEnabled: true,
      carEnabled: true,
      crowdEnabled: true,
    },
    {
      id: 'scene-2',
      name: 'Pause au Marché',
      start: 5.5,
      end: 10.0,
      scenePreset: 'marche',
      lighting: 'golden',
      weather: 'wind',
      transition: 'zoom',
      transitionDuration: 0.45,
      busEnabled: true,
      motoEnabled: true,
      carEnabled: false,
      crowdEnabled: true,
    },
    {
      id: 'scene-3',
      name: 'Final Rond-Point',
      start: 10.0,
      end: 14.0,
      scenePreset: 'avenue',
      lighting: 'sun',
      weather: 'clear',
      transition: 'flash',
      transitionDuration: 0.35,
      busEnabled: true,
      motoEnabled: true,
      carEnabled: true,
      crowdEnabled: true,
    },
  ],
  sceneObjects: [],
  characters: [
    {
      id: 'hero-1',
      name: 'Shontel',
      x: 0.7,
      z: 3.4,
      rotationY: 0,
      walkSpeed: 0.42,
      scale: 1.02,
      skinColor: '#b5784d',
      hairColor: '#23160f',
      hairStyle: 'fade_top',
      hat: 'none',
      glasses: 'sunglasses',
      prop: 'phone',
      shirtColor: '#f04e23',
      shirtAccentColor: '#ff7847',
      shirtPattern: 'solid',
      pantsColor: '#f5f6fa',
      shoeColor: '#9ca3af',
      animation: 'walk',
      expression: 'curious',
      actionClips: [
        { id: 'c1-1', start: 0, end: 5.5, animation: 'walk', expression: 'curious', walkSpeed: 0.42 },
        { id: 'c1-2', start: 5.5, end: 10.0, animation: 'wave', expression: 'happy', walkSpeed: 0 },
        { id: 'c1-3', start: 10.0, end: 14.0, animation: 'dance', expression: 'happy', walkSpeed: 0 },
      ],
    },
    {
      id: 'char-2',
      name: 'Grace',
      x: -2.25,
      z: 2.7,
      rotationY: 0.08,
      walkSpeed: 0.36,
      scale: 0.98,
      skinColor: '#8d5836',
      hairColor: '#2a1a12',
      hairStyle: 'braids',
      hat: 'none',
      glasses: 'none',
      prop: 'bag',
      shirtColor: '#3ec7f0',
      shirtAccentColor: '#f8fafc',
      shirtPattern: 'plaid',
      pantsColor: '#475569',
      shoeColor: '#71717a',
      animation: 'walk',
      expression: 'happy',
      actionClips: [
        { id: 'c2-1', start: 0, end: 5.5, animation: 'walk', expression: 'happy', walkSpeed: 0.34 },
        { id: 'c2-2', start: 5.5, end: 8.6, animation: 'surprised', expression: 'shocked', walkSpeed: 0 },
        { id: 'c2-3', start: 8.6, end: 14.0, animation: 'dance', expression: 'happy', walkSpeed: 0 },
      ],
    },
    {
      id: 'char-3',
      name: 'Kévin',
      x: -0.95,
      z: -0.9,
      rotationY: 0.02,
      walkSpeed: 0.33,
      scale: 1.0,
      skinColor: '#a86e44',
      hairColor: '#1f1510',
      hairStyle: 'flattop',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      shirtColor: '#fbbf24',
      shirtAccentColor: '#fde68a',
      shirtPattern: 'solid',
      pantsColor: '#2563eb',
      shoeColor: '#e2e8f0',
      animation: 'walk',
      expression: 'curious',
      actionClips: [
        { id: 'c3-1', start: 0, end: 6.0, animation: 'walk', expression: 'curious', walkSpeed: 0.3 },
        { id: 'c3-2', start: 6.0, end: 14.0, animation: 'jump', expression: 'happy', walkSpeed: 0 },
      ],
    },
    {
      id: 'char-4',
      name: 'Merveille',
      x: 2.65,
      z: 1.75,
      rotationY: -0.1,
      walkSpeed: 0.35,
      scale: 0.99,
      skinColor: '#6f4226',
      hairColor: '#241711',
      hairStyle: 'dreads',
      hat: 'none',
      glasses: 'round',
      prop: 'mic',
      shirtColor: '#c026d3',
      shirtAccentColor: '#e879f9',
      shirtPattern: 'solid',
      pantsColor: '#3f3f46',
      shoeColor: '#a1a1aa',
      animation: 'walk',
      expression: 'curious',
      actionClips: [
        { id: 'c4-1', start: 0, end: 5.5, animation: 'walk', expression: 'curious', walkSpeed: 0.32 },
        { id: 'c4-2', start: 5.5, end: 11.4, animation: 'talk', expression: 'talk', walkSpeed: 0 },
        { id: 'c4-3', start: 11.4, end: 14.0, animation: 'wave', expression: 'happy', walkSpeed: 0 },
      ],
    },
    {
      id: 'char-5',
      name: 'Beni',
      x: -3.55,
      z: 0.55,
      rotationY: 0.14,
      walkSpeed: 0.32,
      scale: 1.0,
      skinColor: '#7d4d2f',
      hairColor: '#1c120d',
      hairStyle: 'afro',
      hat: 'cap',
      glasses: 'none',
      prop: 'none',
      shirtColor: '#facc15',
      shirtAccentColor: '#16a34a',
      shirtPattern: 'stripes',
      pantsColor: '#2563eb',
      shoeColor: '#475569',
      animation: 'wave',
      expression: 'happy',
      actionClips: [],
    },
    {
      id: 'char-6',
      name: 'Prisca',
      x: 3.75,
      z: -0.45,
      rotationY: -0.12,
      walkSpeed: 0.3,
      scale: 0.97,
      skinColor: '#9c633e',
      hairColor: '#261812',
      hairStyle: 'twists',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      shirtColor: '#1d4ed8',
      shirtAccentColor: '#facc15',
      shirtPattern: 'wax',
      pantsColor: '#1e293b',
      shoeColor: '#f8fafc',
      animation: 'dance',
      expression: 'happy',
      actionClips: [],
    },
  ],
  subtitles: [
    { id: 'sub-1', text: 'Dans cette ville…', start: 0.2, end: 2.6, style: 'tiktok-yellow', positionY: 72, speakerId: 'hero-1', showBubble: false, karaoke: true },
    { id: 'sub-2', text: 'quand Shontel passe sur le boulevard…', start: 2.6, end: 5.5, style: 'tiktok-yellow', positionY: 72, speakerId: 'hero-1', showBubble: true, karaoke: true },
    { id: 'sub-3', text: 'tout le rond-point s’arrête !', start: 5.5, end: 8.6, style: 'white-pop', positionY: 72, speakerId: 'char-2', showBubble: true, karaoke: true },
    { id: 'sub-4', text: 'même le taxi-bus klaxonne !', start: 8.6, end: 11.4, style: 'tiktok-yellow', positionY: 72, speakerId: 'char-4', showBubble: true, karaoke: true },
    { id: 'sub-5', text: 'et toi, tu ferais quoi ?', start: 11.4, end: 14.0, style: 'cyan-glow', positionY: 72, speakerId: 'hero-1', showBubble: true, karaoke: true },
  ],
  audioClips: [
    { id: 'aud-beat', name: 'Ambiance Rumba Urbaine', kind: 'music', start: 0, end: 14.0, offset: 0, volume: 0.6, color: '#0ea5e9' },
  ],
  vfxClips: [],
  cameraKeyframes: [
    { id: 'cam-1', label: 'Ouverture', time: 0, position: [0.3, 3.0, 14.8], target: [0, 1.85, -4], fov: 48 },
    { id: 'cam-2', label: 'Approche Shontel', time: 4.5, position: [1.5, 2.35, 10.6], target: [0.6, 1.8, 4.2], fov: 44 },
    { id: 'cam-3', label: 'Travelling 3/4', time: 8.8, position: [-4.6, 2.9, 10.2], target: [-0.8, 1.9, -2.5], fov: 50 },
    { id: 'cam-4', label: 'Final', time: 14.0, position: [0.8, 3.8, 15.8], target: [0, 2.2, -5.5], fov: 48 },
  ],
};

export const EMPTY_PROJECT: StudioProject = {
  ...DEFAULT_PROJECT,
  id: 'tpl-vide',
  title: 'Projet vide',
  format: '9:16',
  duration: 10.0,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  scenePreset: 'avenue',
  lighting: 'sun',
  weather: 'clear',
  busSpeed: 0.75,
  busEnabled: false,
  motoEnabled: false,
  carEnabled: false,
  crowdEnabled: false,
  bubblesEnabled: true,
  subtitlesEnabled: true,
  filterPreset: 'none',
  audioEnabled: true,
  audioVolume: 0.7,
  scenes: [
    {
      id: 'scene-vide-1',
      name: 'Scène 1',
      start: 0,
      end: 10.0,
      scenePreset: 'avenue',
      lighting: 'sun',
      weather: 'clear',
      transition: 'none',
      transitionDuration: 0.4,
      busEnabled: false,
      motoEnabled: false,
      carEnabled: false,
      crowdEnabled: false,
    },
  ],
  sceneObjects: [],
  characters: [
    {
      id: 'hero-1',
      name: 'Acteur 1',
      x: 0,
      z: 2.2,
      rotationY: 0,
      walkSpeed: 0,
      scale: 1,
      skinColor: '#b5784d',
      hairColor: '#23160f',
      hairStyle: 'fade_top',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      shirtColor: '#f04e23',
      shirtAccentColor: '#fef08a',
      shirtPattern: 'solid',
      pantsColor: '#1e293b',
      shoeColor: '#f8fafc',
      animation: 'idle',
      expression: 'happy',
      actionClips: [],
    },
  ],
  subtitles: [],
  audioClips: [],
  vfxClips: [],
  cameraKeyframes: [
    { id: 'cam-1', label: 'Ouverture', time: 0, position: [0.3, 2.8, 12.2], target: [0, 1.8, 0.5], fov: 48 },
  ],
};

export const STORY_TEMPLATES: StoryTemplate[] = [
  {
    id: 'vide',
    label: 'Projet vide',
    desc: 'Décor propre, sans foule ni circulation, avec 1 seul personnage prêt à animer.',
    category: 'Libre',
    project: EMPTY_PROJECT,
  },
  {
    id: 'ville',
    label: 'Dans cette ville',
    desc: '3 scènes avec transitions, rond-point ensoleillé et taxi-bus.',
    category: 'Storytelling',
    project: DEFAULT_PROJECT,
  },
  {
    id: 'battle',
    label: 'Battle de danse',
    desc: 'Chorégraphie synchronisée, heure dorée et couronne.',
    category: 'Danse',
    project: {
      ...DEFAULT_PROJECT,
      id: 'tpl-battle',
      title: 'Battle du quartier',
      lighting: 'golden',
      weather: 'wind',
      scenePreset: 'marche',
      scenes: [
        { id: 'bs1', name: 'Entrée des danseurs', start: 0, end: 7, scenePreset: 'marche', lighting: 'golden', weather: 'wind', transition: 'fade', transitionDuration: 0.45, busEnabled: true, motoEnabled: true, carEnabled: false, crowdEnabled: true },
        { id: 'bs2', name: 'Le climax', start: 7, end: 14, scenePreset: 'avenue', lighting: 'sunset', weather: 'wind', transition: 'zoom', transitionDuration: 0.4, busEnabled: true, motoEnabled: true, carEnabled: true, crowdEnabled: true },
      ],
      characters: DEFAULT_PROJECT.characters.map((ch, i) => ({
        ...ch,
        animation: i % 2 === 0 ? 'dance' : 'jump',
        hat: i === 0 ? 'crown' : i === 3 ? 'bucket' : ch.hat,
        actionClips: [
          { id: `bt-${i}-1`, start: 0, end: 7, animation: i % 2 === 0 ? 'dance' : 'wave', expression: 'happy', walkSpeed: 0 },
          { id: `bt-${i}-2`, start: 7, end: 14, animation: i % 2 === 0 ? 'jump' : 'dance', expression: 'happy', walkSpeed: 0 },
        ],
      })),
      subtitles: [
        { id: 'bs-1', text: 'Ce soir, c’est le battle !', start: 0.2, end: 4.5, style: 'tiktok-yellow', positionY: 72, speakerId: 'hero-1', showBubble: true, karaoke: true },
        { id: 'bs-2', text: 'Qui a les meilleurs pas ?', start: 4.5, end: 9.2, style: 'white-pop', positionY: 72, speakerId: 'char-4', showBubble: true, karaoke: true },
        { id: 'bs-3', text: 'Vote en commentaire !', start: 9.2, end: 14.0, style: 'cyan-glow', positionY: 72, speakerId: 'char-2', showBubble: true, karaoke: true },
      ],
    },
  },
  {
    id: 'pluie',
    label: 'Soirée sous la pluie',
    desc: 'Crépuscule tropical, averse, moto-taxi et course effrénée.',
    category: 'Cinéma',
    project: {
      ...DEFAULT_PROJECT,
      id: 'tpl-pluie',
      title: 'Sous la pluie',
      lighting: 'sunset',
      weather: 'rain',
      busSpeed: 1.35,
      scenePreset: 'lagune',
      scenes: [
        { id: 'ps1', name: 'L’averse', start: 0, end: 6, scenePreset: 'lagune', lighting: 'sunset', weather: 'rain', transition: 'fade', transitionDuration: 0.5, busEnabled: true, motoEnabled: true, carEnabled: true, crowdEnabled: true },
        { id: 'ps2', name: 'Dernier taxi-bus', start: 6, end: 14, scenePreset: 'avenue', lighting: 'night', weather: 'rain', transition: 'flash', transitionDuration: 0.35, busEnabled: true, motoEnabled: true, carEnabled: true, crowdEnabled: true },
      ],
      characters: DEFAULT_PROJECT.characters.map((ch, i) => ({
        ...ch,
        hat: i < 2 ? 'bucket' : ch.hat,
        actionClips: [
          { id: `pl-${i}-1`, start: 0, end: 5.5, animation: 'run', expression: 'shocked', walkSpeed: 0.55 },
          { id: `pl-${i}-2`, start: 5.5, end: 14, animation: 'surprised', expression: 'shocked', walkSpeed: 0 },
        ],
      })),
      subtitles: [
        { id: 'ps-1', text: 'La pluie a surpris tout le monde !', start: 0.2, end: 4.8, style: 'cyan-glow', positionY: 72, speakerId: 'char-2', showBubble: true, karaoke: true },
        { id: 'ps-2', text: 'Vite, le dernier taxi-bus !', start: 4.8, end: 9.6, style: 'tiktok-yellow', positionY: 72, speakerId: 'hero-1', showBubble: true, karaoke: true },
        { id: 'ps-3', text: 'Chauffeur, attends-nous !', start: 9.6, end: 14.0, style: 'white-pop', positionY: 72, speakerId: 'char-3', showBubble: true, karaoke: true },
      ],
    },
  },
];

export function createNewProjectFromScratch(title: string, format: AspectFormat, templateId?: string): StudioProject {
  const tpl = STORY_TEMPLATES.find((t) => t.id === templateId)?.project ?? EMPTY_PROJECT;
  const now = Date.now();
  return {
    ...JSON.parse(JSON.stringify(tpl)),
    id: `proj-${now}-${Math.floor(Math.random() * 1000)}`,
    title: title.trim() || 'Nouveau projet 3D',
    format,
    createdAt: now,
    updatedAt: now,
  };
}

export function createNewCharacter(index: number): CharacterConfig {
  const names = ['Chancelle', 'Junior', 'Mireille', 'Trésor', 'Nadine', 'Samuel', 'Aïcha', 'Jonathan'];
  const hairs: HairStyle[] = ['braids', 'fade_top', 'afro', 'dreads', 'flattop', 'twists'];
  const patterns: ShirtPattern[] = ['solid', 'plaid', 'stripes', 'wax', 'sport'];
  const anims: AnimationType[] = ['walk', 'dance', 'wave', 'talk', 'jump'];
  return {
    id: `char-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: names[index % names.length],
    x: Number((((index % 2 === 0 ? 1 : -1) * (1.2 + (index % 3) * 1.1))).toFixed(2)),
    z: Number((-1.5 + (index % 4) * 1.4).toFixed(2)),
    rotationY: 0,
    walkSpeed: 0.3,
    scale: 1,
    skinColor: SKIN_PALETTE[index % SKIN_PALETTE.length],
    hairColor: '#22150f',
    hairStyle: hairs[index % hairs.length],
    hat: 'none',
    glasses: 'none',
    prop: 'none',
    shirtColor: SHIRT_PALETTE[(index + 1) % SHIRT_PALETTE.length],
    shirtAccentColor: '#fef08a',
    shirtPattern: patterns[index % patterns.length],
    pantsColor: PANTS_PALETTE[index % PANTS_PALETTE.length],
    shoeColor: '#d4d4d8',
    animation: anims[index % anims.length],
    expression: 'happy',
    actionClips: [],
  };
}

export const CUSTOM_PART_SHAPES: { id: CustomAssetPartShape; label: string; group: 'base' | 'auto' | 'arch' }[] = [
  { id: 'box', label: 'Bloc / Mur', group: 'base' },
  { id: 'cylinder', label: 'Cylindre / Pilier', group: 'base' },
  { id: 'cone', label: 'Cône / Flèche', group: 'base' },
  { id: 'sphere', label: 'Sphère / Globe', group: 'base' },
  { id: 'wedge', label: 'Biseau / Rampe', group: 'base' },
  { id: 'dome', label: 'Dôme / Coupole', group: 'base' },
  { id: 'tire', label: 'Pneu sculpté', group: 'auto' },
  { id: 'rim', label: 'Jante à rayons', group: 'auto' },
  { id: 'axle', label: 'Essieu / Tube', group: 'auto' },
  { id: 'fender', label: 'Garde-boue / Aile', group: 'auto' },
  { id: 'roof_gable', label: 'Toit pointu', group: 'arch' },
  { id: 'arch', label: 'Arche / Portail', group: 'arch' },
  { id: 'window_panel', label: 'Panneau fenêtre', group: 'arch' },
  { id: 'door_panel', label: 'Panneau porte', group: 'arch' },
];

export const CUSTOM_PART_MATERIALS: { id: CustomAssetMaterial; label: string; swatch: string }[] = [
  { id: 'matte', label: 'Peinture', swatch: '#64748b' },
  { id: 'plastic', label: 'Plastique', swatch: '#ef4444' },
  { id: 'rubber', label: 'Caoutchouc', swatch: '#171a20' },
  { id: 'chrome', label: 'Chrome', swatch: '#e2e8f0' },
  { id: 'metal', label: 'Métal', swatch: '#94a3b8' },
  { id: 'wood', label: 'Bois', swatch: '#92400e' },
  { id: 'stone', label: 'Pierre', swatch: '#cbd5e1' },
  { id: 'glass', label: 'Verre', swatch: '#38bdf8' },
  { id: 'tinted_glass', label: 'Vitre teintée', swatch: '#1e293b' },
  { id: 'emissive', label: 'Lumineux', swatch: '#fde047' },
];

export const CUSTOM_ASSET_COLORS = [
  '#f8fafc',
  '#e2d9c5',
  '#cbd5e1',
  '#64748b',
  '#1e293b',
  '#14161a',
  '#ef4444',
  '#b45309',
  '#f59e0b',
  '#eab308',
  '#22c55e',
  '#0f766e',
  '#0284c7',
  '#38bdf8',
  '#1d4ed8',
  '#7c3aed',
  '#ec4899',
  '#78350f',
];

export interface WheelPresetConfig {
  id: 'city' | 'sport' | 'suv' | 'moto';
  label: string;
  desc: string;
  outerDiameter: number;
  width: number;
  rimRatio: number;
  spokes: number;
  tireColor: string;
  rimColor: string;
}

export const WHEEL_PRESETS: WheelPresetConfig[] = [
  {
    id: 'city',
    label: 'Citadine',
    desc: 'Pneu équilibré + jante 5 bâtons',
    outerDiameter: 0.92,
    width: 0.34,
    rimRatio: 0.62,
    spokes: 5,
    tireColor: '#181a1f',
    rimColor: '#cbd5e1',
  },
  {
    id: 'sport',
    label: 'Sport',
    desc: 'Flanc fin + jante chrome 8 rayons',
    outerDiameter: 0.96,
    width: 0.42,
    rimRatio: 0.74,
    spokes: 8,
    tireColor: '#121417',
    rimColor: '#f1f5f9',
  },
  {
    id: 'suv',
    label: 'SUV / 4×4',
    desc: 'Gros pneu cranté tout-terrain',
    outerDiameter: 1.24,
    width: 0.56,
    rimRatio: 0.52,
    spokes: 6,
    tireColor: '#15181c',
    rimColor: '#94a3b8',
  },
  {
    id: 'moto',
    label: 'Moto / Vélo',
    desc: 'Pneu étroit + jante 10 rayons',
    outerDiameter: 1.05,
    width: 0.2,
    rimRatio: 0.72,
    spokes: 10,
    tireColor: '#16181d',
    rimColor: '#f59e0b',
  },
];

export function buildWheelAssemblyParts(
  preset: WheelPresetConfig,
  offsetX = 0,
  offsetZ = 0,
  groupName = 'Roue'
): CustomAssetPart[] {
  const uid = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const r = preset.outerDiameter;
  const centerY = r / 2;
  const rimSize = Number((r * preset.rimRatio).toFixed(2));
  return [
    {
      id: `part-tire-${uid}`,
      label: `Pneu ${preset.label}`,
      shape: 'tire',
      x: offsetX,
      y: centerY,
      z: offsetZ,
      w: r,
      h: preset.width,
      d: r,
      rotX: 0,
      rotY: 0,
      rotZ: Math.PI / 2,
      color: preset.tireColor,
      material: 'rubber',
      group: groupName,
      detail: preset.id === 'suv' ? 18 : 12,
    },
    {
      id: `part-rim-${uid}`,
      label: `Jante ${preset.label}`,
      shape: 'rim',
      x: offsetX,
      y: centerY,
      z: offsetZ,
      w: rimSize,
      h: Number((preset.width * 0.86).toFixed(2)),
      d: rimSize,
      rotX: 0,
      rotY: 0,
      rotZ: Math.PI / 2,
      color: preset.rimColor,
      material: 'chrome',
      group: groupName,
      detail: preset.spokes,
    },
    {
      id: `part-hub-${uid}`,
      label: 'Moyeu',
      shape: 'cylinder',
      x: offsetX,
      y: centerY,
      z: offsetZ,
      w: Number((rimSize * 0.34).toFixed(2)),
      h: Number((preset.width * 0.96).toFixed(2)),
      d: Number((rimSize * 0.34).toFixed(2)),
      rotX: 0,
      rotY: 0,
      rotZ: Math.PI / 2,
      color: '#334155',
      material: 'metal',
      group: groupName,
    },
  ];
}

export interface AssetBlueprint {
  id: string;
  label: string;
  category: CustomAssetCategory;
  subCategory: 'building' | 'vehicle' | 'wheel' | 'furniture' | 'prop';
  primaryColor: string;
  desc: string;
  parts: Omit<CustomAssetPart, 'id'>[];
}

export const ASSET_BLUEPRINTS: AssetBlueprint[] = [
  {
    id: 'house_classic',
    label: 'Maison classique',
    category: 'house',
    subCategory: 'building',
    primaryColor: '#e2d9c5',
    desc: 'Murs crépis, toit en pente, porte bois, fenêtres et cheminée.',
    parts: [
      { label: 'Murs', shape: 'box', x: 0, y: 1.5, z: 0, w: 4.4, h: 3.0, d: 3.8, rotY: 0, color: '#e2d9c5', material: 'stone', group: 'Structure' },
      { label: 'Toit', shape: 'roof_gable', x: 0, y: 3.0, z: 0, w: 4.85, h: 1.5, d: 4.2, rotY: 0, color: '#b45309', material: 'matte', group: 'Toiture' },
      { label: 'Cheminée', shape: 'box', x: 1.25, y: 3.9, z: -0.7, w: 0.55, h: 1.2, d: 0.55, rotY: 0, color: '#7c2d12', material: 'stone', group: 'Toiture' },
      { label: 'Porte', shape: 'door_panel', x: 0, y: 0.9, z: 1.92, w: 0.95, h: 1.8, d: 0.16, rotY: 0, color: '#78350f', material: 'wood', group: 'Façade' },
      { label: 'Fenêtre G', shape: 'window_panel', x: -1.35, y: 1.7, z: 1.92, w: 0.9, h: 0.9, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Fenêtre D', shape: 'window_panel', x: 1.35, y: 1.7, z: 1.92, w: 0.9, h: 0.9, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Marche', shape: 'box', x: 0, y: 0.1, z: 2.15, w: 1.4, h: 0.2, d: 0.55, rotY: 0, color: '#94a3b8', material: 'stone', group: 'Façade' },
    ],
  },
  {
    id: 'house_two_story',
    label: 'Maison à étage',
    category: 'house',
    subCategory: 'building',
    primaryColor: '#f1f5f9',
    desc: 'Double niveau, balcon, toit en pente et garage.',
    parts: [
      { label: 'RDC', shape: 'box', x: 0, y: 1.4, z: 0, w: 5.2, h: 2.8, d: 4.0, rotY: 0, color: '#f1f5f9', material: 'stone', group: 'Structure' },
      { label: 'Étage', shape: 'box', x: 0, y: 4.0, z: 0, w: 5.0, h: 2.4, d: 3.8, rotY: 0, color: '#e2e8f0', material: 'stone', group: 'Structure' },
      { label: 'Toit', shape: 'roof_gable', x: 0, y: 5.2, z: 0, w: 5.45, h: 1.6, d: 4.25, rotY: 0, color: '#334155', material: 'matte', group: 'Toiture' },
      { label: 'Porte garage', shape: 'box', x: -1.35, y: 1.0, z: 2.02, w: 1.9, h: 2.0, d: 0.12, rotY: 0, color: '#94a3b8', material: 'metal', group: 'Façade' },
      { label: 'Porte entrée', shape: 'door_panel', x: 1.35, y: 0.95, z: 2.02, w: 0.95, h: 1.9, d: 0.16, rotY: 0, color: '#78350f', material: 'wood', group: 'Façade' },
      { label: 'Balcon', shape: 'box', x: 0, y: 2.88, z: 2.25, w: 3.4, h: 0.16, d: 0.95, rotY: 0, color: '#64748b', material: 'stone', group: 'Balcon' },
      { label: 'Baie étage', shape: 'window_panel', x: 0, y: 4.05, z: 1.92, w: 2.2, h: 1.15, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Balcon' },
    ],
  },
  {
    id: 'villa_modern',
    label: 'Villa moderne',
    category: 'house',
    subCategory: 'building',
    primaryColor: '#f8fafc',
    desc: 'Deux niveaux, toit plat, balcon vitré et terrasse bois.',
    parts: [
      { label: 'RDC', shape: 'box', x: 0, y: 1.35, z: 0, w: 5.2, h: 2.7, d: 3.8, rotY: 0, color: '#f8fafc', material: 'stone', group: 'Structure' },
      { label: 'Étage', shape: 'box', x: -0.6, y: 3.9, z: -0.2, w: 4.0, h: 2.4, d: 3.4, rotY: 0, color: '#e2e8f0', material: 'stone', group: 'Structure' },
      { label: 'Dalle toit', shape: 'box', x: -0.6, y: 5.22, z: -0.1, w: 4.5, h: 0.28, d: 3.9, rotY: 0, color: '#1e293b', material: 'metal', group: 'Toiture' },
      { label: 'Baie vitrée', shape: 'window_panel', x: -0.6, y: 1.3, z: 1.92, w: 2.8, h: 2.0, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Fenêtre étage', shape: 'window_panel', x: -0.6, y: 3.95, z: 1.52, w: 2.6, h: 1.3, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Garde-corps', shape: 'box', x: 1.9, y: 3.1, z: 0.9, w: 1.2, h: 0.75, d: 1.8, rotY: 0, color: '#94a3b8', material: 'tinted_glass', group: 'Terrasse' },
      { label: 'Terrasse', shape: 'box', x: 0, y: 0.1, z: 2.5, w: 5.2, h: 0.2, d: 1.4, rotY: 0, color: '#92400e', material: 'wood', group: 'Terrasse' },
    ],
  },
  {
    id: 'shop_front',
    label: 'Boutique / Magasin',
    category: 'house',
    subCategory: 'building',
    primaryColor: '#0284c7',
    desc: 'Devanture colorée, auvent, vitrine et enseigne.',
    parts: [
      { label: 'Façade', shape: 'box', x: 0, y: 1.75, z: 0, w: 4.6, h: 3.5, d: 3.2, rotY: 0, color: '#f8fafc', material: 'stone', group: 'Structure' },
      { label: 'Corniche', shape: 'box', x: 0, y: 3.65, z: 0, w: 4.9, h: 0.35, d: 3.5, rotY: 0, color: '#0284c7', material: 'plastic', group: 'Structure' },
      { label: 'Auvent', shape: 'wedge', x: 0, y: 2.4, z: 1.95, w: 4.2, h: 0.32, d: 0.95, rotY: Math.PI, color: '#ef4444', material: 'matte', group: 'Façade' },
      { label: 'Enseigne', shape: 'box', x: 0, y: 3.0, z: 1.68, w: 2.8, h: 0.65, d: 0.16, rotY: 0, color: '#f59e0b', material: 'emissive', group: 'Façade' },
      { label: 'Vitrine', shape: 'window_panel', x: -0.95, y: 1.15, z: 1.62, w: 1.9, h: 1.6, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Porte', shape: 'door_panel', x: 1.15, y: 1.0, z: 1.62, w: 0.95, h: 2.0, d: 0.16, rotY: 0, color: '#78350f', material: 'wood', group: 'Façade' },
    ],
  },
  {
    id: 'tower_block',
    label: 'Immeuble / Tour',
    category: 'house',
    subCategory: 'building',
    primaryColor: '#475569',
    desc: 'Bâtiment à étages idéal pour composer un quartier urbain.',
    parts: [
      { label: 'Tour', shape: 'box', x: 0, y: 3.6, z: 0, w: 3.6, h: 7.2, d: 3.4, rotY: 0, color: '#475569', material: 'stone', group: 'Structure' },
      { label: 'Toit', shape: 'box', x: 0, y: 7.35, z: 0, w: 3.9, h: 0.3, d: 3.7, rotY: 0, color: '#1e293b', material: 'metal', group: 'Toiture' },
      { label: 'Hall', shape: 'window_panel', x: 0, y: 0.85, z: 1.72, w: 1.6, h: 1.7, d: 0.14, rotY: 0, color: '#38bdf8', material: 'glass', group: 'Façade' },
      { label: 'Étage 1', shape: 'window_panel', x: 0, y: 2.9, z: 1.72, w: 2.6, h: 0.9, d: 0.12, rotY: 0, color: '#bae6fd', material: 'glass', group: 'Façade' },
      { label: 'Étage 2', shape: 'window_panel', x: 0, y: 4.5, z: 1.72, w: 2.6, h: 0.9, d: 0.12, rotY: 0, color: '#bae6fd', material: 'glass', group: 'Façade' },
      { label: 'Étage 3', shape: 'window_panel', x: 0, y: 6.1, z: 1.72, w: 2.6, h: 0.9, d: 0.12, rotY: 0, color: '#bae6fd', material: 'glass', group: 'Façade' },
      { label: 'Antenne', shape: 'axle', x: 0.9, y: 8.35, z: 0, w: 0.12, h: 1.8, d: 0.12, rotY: 0, color: '#cbd5e1', material: 'chrome', group: 'Toiture' },
    ],
  },
  {
    id: 'obj_wheel_suv',
    label: 'Roue SUV complète',
    category: 'object',
    subCategory: 'wheel',
    primaryColor: '#15181c',
    desc: 'Pneu cranté caoutchouc, jante chrome 6 rayons et moyeu.',
    parts: [
      { label: 'Pneu SUV', shape: 'tire', x: 0, y: 0.9, z: 0, w: 1.8, h: 0.8, d: 1.8, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#15181c', material: 'rubber', group: 'Roue', detail: 18 },
      { label: 'Jante 6 rayons', shape: 'rim', x: 0, y: 0.9, z: 0, w: 0.96, h: 0.68, d: 0.96, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#cbd5e1', material: 'chrome', group: 'Roue', detail: 6 },
      { label: 'Moyeu central', shape: 'cylinder', x: 0, y: 0.9, z: 0, w: 0.34, h: 0.78, d: 0.34, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#334155', material: 'metal', group: 'Roue' },
      { label: 'Écrou', shape: 'cylinder', x: 0, y: 0.9, z: 0, w: 0.14, h: 0.86, d: 0.14, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#f59e0b', material: 'chrome', group: 'Roue' },
    ],
  },
  {
    id: 'obj_chassis_4w',
    label: 'Châssis 4 roues',
    category: 'object',
    subCategory: 'vehicle',
    primaryColor: '#475569',
    desc: 'Base véhicule prête à carrosser avec 2 essieux et 4 pneus.',
    parts: [
      { label: 'Plancher', shape: 'box', x: 0, y: 0.62, z: 0, w: 2.0, h: 0.24, d: 4.1, rotY: 0, color: '#334155', material: 'metal', group: 'Châssis' },
      { label: 'Essieu AV', shape: 'axle', x: 0, y: 0.5, z: 1.28, w: 0.14, h: 2.35, d: 0.14, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#94a3b8', material: 'chrome', group: 'Châssis' },
      { label: 'Essieu AR', shape: 'axle', x: 0, y: 0.5, z: -1.28, w: 0.14, h: 2.35, d: 0.14, rotX: 0, rotY: 0, rotZ: Math.PI / 2, color: '#94a3b8', material: 'chrome', group: 'Châssis' },
      { label: 'Pneu AG', shape: 'tire', x: -1.12, y: 0.5, z: 1.28, w: 1.0, h: 0.42, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AG', detail: 14 },
      { label: 'Jante AG', shape: 'rim', x: -1.12, y: 0.5, z: 1.28, w: 0.58, h: 0.36, d: 0.58, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue AG', detail: 5 },
      { label: 'Pneu AD', shape: 'tire', x: 1.12, y: 0.5, z: 1.28, w: 1.0, h: 0.42, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AD', detail: 14 },
      { label: 'Jante AD', shape: 'rim', x: 1.12, y: 0.5, z: 1.28, w: 0.58, h: 0.36, d: 0.58, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue AD', detail: 5 },
      { label: 'Pneu RG', shape: 'tire', x: -1.12, y: 0.5, z: -1.28, w: 1.0, h: 0.42, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue RG', detail: 14 },
      { label: 'Jante RG', shape: 'rim', x: -1.12, y: 0.5, z: -1.28, w: 0.58, h: 0.36, d: 0.58, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue RG', detail: 5 },
      { label: 'Pneu RD', shape: 'tire', x: 1.12, y: 0.5, z: -1.28, w: 1.0, h: 0.42, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue RD', detail: 14 },
      { label: 'Jante RD', shape: 'rim', x: 1.12, y: 0.5, z: -1.28, w: 0.58, h: 0.36, d: 0.58, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue RD', detail: 5 },
    ],
  },
  {
    id: 'obj_car',
    label: 'Voiture neobloc',
    category: 'object',
    subCategory: 'vehicle',
    primaryColor: '#ef4444',
    desc: 'Carrosserie biseautée, jantes chrome, pneus caoutchouc et phares.',
    parts: [
      { label: 'Carrosserie', shape: 'box', x: 0, y: 0.72, z: 0, w: 2.1, h: 0.68, d: 4.1, rotY: 0, color: '#ef4444', material: 'plastic', group: 'Carrosserie' },
      { label: 'Capot avant', shape: 'wedge', x: 0, y: 1.12, z: 1.35, w: 1.98, h: 0.24, d: 1.25, rotY: Math.PI, color: '#dc2626', material: 'plastic', group: 'Carrosserie' },
      { label: 'Cabine', shape: 'box', x: 0, y: 1.35, z: -0.25, w: 1.85, h: 0.62, d: 2.05, rotY: 0, color: '#ef4444', material: 'plastic', group: 'Carrosserie' },
      { label: 'Vitres', shape: 'box', x: 0, y: 1.35, z: -0.25, w: 1.88, h: 0.44, d: 1.9, rotY: 0, color: '#1e293b', material: 'tinted_glass', group: 'Carrosserie' },
      { label: 'Pneu AG', shape: 'tire', x: -1.06, y: 0.44, z: 1.22, w: 0.88, h: 0.34, d: 0.88, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AG', detail: 14 },
      { label: 'Jante AG', shape: 'rim', x: -1.06, y: 0.44, z: 1.22, w: 0.54, h: 0.29, d: 0.54, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue AG', detail: 5 },
      { label: 'Pneu AD', shape: 'tire', x: 1.06, y: 0.44, z: 1.22, w: 0.88, h: 0.34, d: 0.88, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AD', detail: 14 },
      { label: 'Jante AD', shape: 'rim', x: 1.06, y: 0.44, z: 1.22, w: 0.54, h: 0.29, d: 0.54, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue AD', detail: 5 },
      { label: 'Pneu RG', shape: 'tire', x: -1.06, y: 0.44, z: -1.22, w: 0.88, h: 0.34, d: 0.88, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue RG', detail: 14 },
      { label: 'Jante RG', shape: 'rim', x: -1.06, y: 0.44, z: -1.22, w: 0.54, h: 0.29, d: 0.54, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue RG', detail: 5 },
      { label: 'Pneu RD', shape: 'tire', x: 1.06, y: 0.44, z: -1.22, w: 0.88, h: 0.34, d: 0.88, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue RD', detail: 14 },
      { label: 'Jante RD', shape: 'rim', x: 1.06, y: 0.44, z: -1.22, w: 0.54, h: 0.29, d: 0.54, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Roue RD', detail: 5 },
      { label: 'Phare G', shape: 'box', x: -0.7, y: 0.76, z: 2.07, w: 0.45, h: 0.18, d: 0.08, rotY: 0, color: '#fef08a', material: 'emissive', group: 'Éclairage' },
      { label: 'Phare D', shape: 'box', x: 0.7, y: 0.76, z: 2.07, w: 0.45, h: 0.18, d: 0.08, rotY: 0, color: '#fef08a', material: 'emissive', group: 'Éclairage' },
    ],
  },
  {
    id: 'obj_moto',
    label: 'Moto custom',
    category: 'object',
    subCategory: 'vehicle',
    primaryColor: '#f59e0b',
    desc: 'Deux roues sport à rayons, cadre, selle et guidon.',
    parts: [
      { label: 'Pneu AV', shape: 'tire', x: 0, y: 0.5, z: 1.05, w: 1.0, h: 0.24, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AV', detail: 14 },
      { label: 'Jante AV', shape: 'rim', x: 0, y: 0.5, z: 1.05, w: 0.68, h: 0.2, d: 0.68, rotZ: Math.PI / 2, rotY: 0, color: '#f59e0b', material: 'chrome', group: 'Roue AV', detail: 8 },
      { label: 'Pneu AR', shape: 'tire', x: 0, y: 0.5, z: -1.0, w: 1.0, h: 0.3, d: 1.0, rotZ: Math.PI / 2, rotY: 0, color: '#15181c', material: 'rubber', group: 'Roue AR', detail: 14 },
      { label: 'Jante AR', shape: 'rim', x: 0, y: 0.5, z: -1.0, w: 0.68, h: 0.24, d: 0.68, rotZ: Math.PI / 2, rotY: 0, color: '#f59e0b', material: 'chrome', group: 'Roue AR', detail: 8 },
      { label: 'Garde-boue AV', shape: 'fender', x: 0, y: 0.65, z: 1.05, w: 1.12, h: 0.45, d: 0.34, rotY: Math.PI / 2, color: '#f59e0b', material: 'plastic', group: 'Cadre' },
      { label: 'Réservoir', shape: 'box', x: 0, y: 1.02, z: 0.12, w: 0.52, h: 0.42, d: 1.35, rotY: 0, color: '#f59e0b', material: 'plastic', group: 'Cadre' },
      { label: 'Selle', shape: 'box', x: 0, y: 0.94, z: -0.62, w: 0.46, h: 0.18, d: 0.82, rotY: 0, color: '#1e293b', material: 'rubber', group: 'Cadre' },
      { label: 'Fourche', shape: 'axle', x: 0, y: 0.95, z: 0.88, w: 0.1, h: 1.05, d: 0.1, rotX: -0.35, rotY: 0, color: '#cbd5e1', material: 'chrome', group: 'Guidon' },
      { label: 'Guidon', shape: 'axle', x: 0, y: 1.4, z: 0.72, w: 0.08, h: 1.05, d: 0.08, rotZ: Math.PI / 2, rotY: 0, color: '#e2e8f0', material: 'chrome', group: 'Guidon' },
      { label: 'Phare', shape: 'sphere', x: 0, y: 1.12, z: 1.0, w: 0.28, h: 0.28, d: 0.28, rotY: 0, color: '#fef08a', material: 'emissive', group: 'Guidon' },
    ],
  },
  {
    id: 'obj_bench',
    label: 'Banc urbain',
    category: 'object',
    subCategory: 'furniture',
    primaryColor: '#92400e',
    desc: 'Assise et dossier bois montés sur pieds acier.',
    parts: [
      { label: 'Assise', shape: 'box', x: 0, y: 0.62, z: 0, w: 2.6, h: 0.14, d: 0.68, rotY: 0, color: '#92400e', material: 'wood', group: 'Banc' },
      { label: 'Dossier', shape: 'box', x: 0, y: 1.08, z: -0.28, w: 2.6, h: 0.56, d: 0.12, rotX: -0.15, rotY: 0, color: '#92400e', material: 'wood', group: 'Banc' },
      { label: 'Pied G', shape: 'box', x: -1.05, y: 0.31, z: 0, w: 0.12, h: 0.62, d: 0.58, rotY: 0, color: '#1e293b', material: 'metal', group: 'Pieds' },
      { label: 'Pied D', shape: 'box', x: 1.05, y: 0.31, z: 0, w: 0.12, h: 0.62, d: 0.58, rotY: 0, color: '#1e293b', material: 'metal', group: 'Pieds' },
    ],
  },
  {
    id: 'obj_counter',
    label: 'Comptoir / Stand',
    category: 'object',
    subCategory: 'furniture',
    primaryColor: '#b45309',
    desc: 'Comptoir bois avec plateau et enseigne avant.',
    parts: [
      { label: 'Base', shape: 'box', x: 0, y: 0.52, z: 0, w: 2.8, h: 1.04, d: 1.0, rotY: 0, color: '#78350f', material: 'wood', group: 'Stand' },
      { label: 'Plateau', shape: 'box', x: 0, y: 1.1, z: 0, w: 3.0, h: 0.14, d: 1.2, rotY: 0, color: '#f8fafc', material: 'stone', group: 'Stand' },
      { label: 'Façade', shape: 'box', x: 0, y: 0.55, z: 0.52, w: 2.4, h: 0.62, d: 0.06, rotY: 0, color: '#f59e0b', material: 'plastic', group: 'Stand' },
    ],
  },
  {
    id: 'obj_lamp',
    label: 'Lampadaire design',
    category: 'object',
    subCategory: 'prop',
    primaryColor: '#f59e0b',
    desc: 'Socle pierre, mât métal et globe lumineux.',
    parts: [
      { label: 'Socle', shape: 'cylinder', x: 0, y: 0.18, z: 0, w: 0.58, h: 0.36, d: 0.58, rotY: 0, color: '#334155', material: 'stone', group: 'Lampadaire' },
      { label: 'Mât', shape: 'axle', x: 0, y: 2.0, z: 0, w: 0.16, h: 3.6, d: 0.16, rotY: 0, color: '#1e293b', material: 'metal', group: 'Lampadaire' },
      { label: 'Globe', shape: 'sphere', x: 0, y: 3.95, z: 0, w: 0.72, h: 0.72, d: 0.72, rotY: 0, color: '#fde047', material: 'emissive', group: 'Lampadaire' },
    ],
  },
  {
    id: 'obj_arch',
    label: 'Arche / Portail',
    category: 'object',
    subCategory: 'prop',
    primaryColor: '#f59e0b',
    desc: 'Deux piliers et une grande arche décorative.',
    parts: [
      { label: 'Pilier G', shape: 'box', x: -1.4, y: 1.4, z: 0, w: 0.55, h: 2.8, d: 0.55, rotY: 0, color: '#e2d9c5', material: 'stone', group: 'Arche' },
      { label: 'Pilier D', shape: 'box', x: 1.4, y: 1.4, z: 0, w: 0.55, h: 2.8, d: 0.55, rotY: 0, color: '#e2d9c5', material: 'stone', group: 'Arche' },
      { label: 'Arche', shape: 'arch', x: 0, y: 2.6, z: 0, w: 3.3, h: 1.6, d: 0.55, rotY: 0, color: '#f59e0b', material: 'matte', group: 'Arche' },
    ],
  },
  {
    id: 'obj_tree',
    label: 'Arbre stylisé',
    category: 'object',
    subCategory: 'prop',
    primaryColor: '#22c55e',
    desc: 'Tronc bois et feuillage en plusieurs étages.',
    parts: [
      { label: 'Tronc', shape: 'cylinder', x: 0, y: 1.0, z: 0, w: 0.48, h: 2.0, d: 0.48, rotY: 0, color: '#78350f', material: 'wood', group: 'Arbre' },
      { label: 'Feuillage bas', shape: 'cone', x: 0, y: 2.5, z: 0, w: 2.2, h: 1.8, d: 2.2, rotY: 0, color: '#15803d', material: 'matte', group: 'Arbre' },
      { label: 'Feuillage haut', shape: 'cone', x: 0, y: 3.55, z: 0, w: 1.6, h: 1.5, d: 1.6, rotY: 0, color: '#22c55e', material: 'matte', group: 'Arbre' },
    ],
  },
  {
    id: 'obj_blank',
    label: 'Bloc vierge',
    category: 'object',
    subCategory: 'prop',
    primaryColor: '#38bdf8',
    desc: 'Partez d’un bloc simple et assemblez votre propre modèle.',
    parts: [
      { label: 'Socle', shape: 'box', x: 0, y: 0.6, z: 0, w: 1.2, h: 1.2, d: 1.2, rotY: 0, color: '#38bdf8', material: 'plastic', group: 'Base' },
    ],
  },
];

export function cloneBlueprintParts(blueprint: AssetBlueprint): CustomAssetPart[] {
  return blueprint.parts.map((part, i) => ({
    rotX: 0,
    rotZ: 0,
    visible: true,
    locked: false,
    ...part,
    id: `part-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`,
  }));
}

export function createMirroredPart(
  part: CustomAssetPart,
  axis: 'x' | 'y' | 'z'
): CustomAssetPart {
  const nextX = axis === 'x' ? -part.x : part.x;
  const nextY = axis === 'y' ? Math.max(0, 2 - part.y) : part.y;
  const nextZ = axis === 'z' ? -part.z : part.z;
  const nextRotX = axis === 'z' || axis === 'y' ? -(part.rotX ?? 0) : part.rotX ?? 0;
  const nextRotY = axis === 'x' || axis === 'z' ? -part.rotY : part.rotY;
  const nextRotZ = axis === 'x' || axis === 'y' ? -(part.rotZ ?? 0) : part.rotZ ?? 0;
  const suffix = axis === 'x' ? ' (Miroir X)' : axis === 'z' ? ' (Miroir Z)' : ' (Miroir Y)';
  return {
    ...part,
    id: `part-${Date.now()}-m-${Math.floor(Math.random() * 1000)}`,
    label: part.label.replace(/\s*\(Miroir [XYZ]\)$/, '') + suffix,
    x: Number(nextX.toFixed(2)),
    y: Number(nextY.toFixed(2)),
    z: Number(nextZ.toFixed(2)),
    rotX: Number(nextRotX.toFixed(3)),
    rotY: Number(nextRotY.toFixed(3)),
    rotZ: Number(nextRotZ.toFixed(3)),
    mirrorId: part.id,
  };
}

export function createSceneObjectFromAsset(asset: SavedAssetRecord, index: number): SceneObject {
  const spread = (index % 2 === 0 ? 1 : -1) * (2.2 + (index % 3) * 1.4);
  return {
    id: `obj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: 'custom_asset',
    name: asset.name,
    x: Number(spread.toFixed(1)),
    y: 0,
    z: Number((-1.2 + (index % 3) * 1.5).toFixed(1)),
    rotationY: 0,
    scale: 1,
    color: asset.primaryColor,
    customAssetId: asset.id,
    customParts: JSON.parse(JSON.stringify(asset.parts)),
  };
}
