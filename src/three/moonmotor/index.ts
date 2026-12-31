/**
 * Moonbloc 3D Engine — Independent Public Library Entry Point
 * Zero React/DOM framework dependency (uses Three.js + Canvas2D for procedural PBR textures).
 */

export * from './types';
export * from './QualityProfile';
export * from './MorphologyEngine';
export * from './GeometryEngine';
export * from './MaterialEngine';
export * from './SkeletonEngine';
export * from './FacialEngine';
export * from './CharacterEngine';
export * from './ObjectEngine';
export * from './AnimationEngine';
export * from './InspectionEngine';
export * from './Exporter';
export * from './presets';
export type { HairGroupMetadata, HairFollicle, ScalpZone } from './HairEngine';
export { MoonblocEngine, CharacterInstance, moonbloc } from './MoonblocEngine';
