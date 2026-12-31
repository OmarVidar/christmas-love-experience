/**
 * ============================================================================
 * MODULAR CHARACTER ASSET SPECIFICATION
 * ============================================================================
 *
 * Character appearance and rigging are intentionally decoupled from gameplay
 * and animation code so custom 3D GLB characters (e.g., personalized models)
 * can replace public/models/girlfriend.glb or public/models/boyfriend.glb
 * without rewriting scene, walking, hand-holding, or storytelling logic.
 *
 * Expected GLB requirements for drop-in replacement models:
 * - Format: Binary glTF 2.0 (.glb), Y-up, facing +Z in rest pose.
 * - Height: ~1.05 units (girlfriend) and ~1.14 units (boyfriend), soles at Y=0.
 * - Standard skeleton bone names (fallbacks are also auto-matched for Mixamo):
 *     Root, Hips, Spine, Chest, Neck, Head,
 *     Shoulder_L/R, UpperArm_L/R, Forearm_L/R, Hand_L/R,
 *     Thigh_L/R, Shin_L/R, Foot_L/R
 * - Optional expressive bones/nodes:
 *     Scarf_1, Scarf_2, Scarf_3 (secondary trailing scarf motion)
 *     HairBack_L, HairBack_C, HairBack_R (secondary hair sway)
 *     Eyelid_L, Eyelid_R (blinking)
 *     SmileCrescents (joyful closed-eye smile)
 */

export type CharacterId = 'girlfriend' | 'boyfriend';

export interface CharacterAssetSpec {
  id: CharacterId;
  modelUrl: string;
  targetHeight: number;
  /** Local-space offset from Hand_L / Hand_R bone to palm grip center */
  handGripOffset: [number, number, number];
  /** Whether the model uses secondary flowing scarf bones */
  hasTrailingScarf: boolean;
  /** Fallback palette used only if an external model fails to load */
  fallbackColors: {
    coat: number;
    scarf: number;
    hair: number;
    skin: number;
    boots: number;
  };
}

export const CHARACTER_SPECS: Record<CharacterId, CharacterAssetSpec> = {
  girlfriend: {
    id: 'girlfriend',
    modelUrl: './models/girlfriend.glb',
    targetHeight: 1.06,
    handGripOffset: [0, -0.055, 0.025],
    hasTrailingScarf: true,
    fallbackColors: {
      coat: 0xe3d4c2,
      scarf: 0x6f1c30,
      hair: 0x261b20,
      skin: 0xf6d8c8,
      boots: 0x3b2a26,
    },
  },
  boyfriend: {
    id: 'boyfriend',
    modelUrl: './models/boyfriend.glb',
    targetHeight: 1.15,
    handGripOffset: [0, -0.06, 0.025],
    hasTrailingScarf: false,
    fallbackColors: {
      coat: 0x312f36,
      scarf: 0x413c48,
      hair: 0x1e191e,
      skin: 0xf2d2c0,
      boots: 0x262124,
    },
  },
};

export const BONE_ALIASES: Record<string, string[]> = {
  Root: ['Root', 'Armature', 'mixamorigHips'],
  Hips: ['Hips', 'Pelvis', 'mixamorigHips'],
  Spine: ['Spine', 'Spine1', 'mixamorigSpine'],
  Chest: ['Chest', 'Spine2', 'UpperChest', 'mixamorigSpine2'],
  Neck: ['Neck', 'mixamorigNeck'],
  Head: ['Head', 'mixamorigHead'],
  Shoulder_L: ['Shoulder_L', 'LeftShoulder', 'mixamorigLeftShoulder'],
  UpperArm_L: ['UpperArm_L', 'LeftArm', 'mixamorigLeftArm'],
  Forearm_L: ['Forearm_L', 'LeftForeArm', 'mixamorigLeftForeArm'],
  Hand_L: ['Hand_L', 'LeftHand', 'mixamorigLeftHand'],
  Shoulder_R: ['Shoulder_R', 'RightShoulder', 'mixamorigRightShoulder'],
  UpperArm_R: ['UpperArm_R', 'RightArm', 'mixamorigRightArm'],
  Forearm_R: ['Forearm_R', 'RightForeArm', 'mixamorigRightForeArm'],
  Hand_R: ['Hand_R', 'RightHand', 'mixamorigRightHand'],
  Thigh_L: ['Thigh_L', 'LeftUpLeg', 'mixamorigLeftUpLeg'],
  Shin_L: ['Shin_L', 'LeftLeg', 'mixamorigLeftLeg'],
  Foot_L: ['Foot_L', 'LeftFoot', 'mixamorigLeftFoot'],
  Thigh_R: ['Thigh_R', 'RightUpLeg', 'mixamorigRightUpLeg'],
  Shin_R: ['Shin_R', 'RightLeg', 'mixamorigRightLeg'],
  Foot_R: ['Foot_R', 'RightFoot', 'mixamorigRightFoot'],
  Scarf_1: ['Scarf_1'],
  Scarf_2: ['Scarf_2'],
  Scarf_3: ['Scarf_3'],
  HairBack_L: ['HairBack_L'],
  HairBack_C: ['HairBack_C'],
  HairBack_R: ['HairBack_R'],
};
