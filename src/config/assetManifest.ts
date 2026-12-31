/**
 * ============================================================================
 * 3D ASSET MANIFEST & DROP-IN SPECIFICATION
 * ============================================================================
 *
 * Place your external binary glTF 2.0 (.glb) assets inside `public/models/`.
 * Every asset listed below loads automatically when present and degrades
 * gracefully to a lightweight interactive stand-in while developing or before
 * assets are supplied, so the entire 11-chapter story stays playable at all times.
 */

export interface ExternalAssetSpec {
  id: string;
  filename: string;
  url: string;
  priority: 'critical' | 'secondary';
  summary: string;
  coordinateConvention: string;
  targetHeightMeters?: string;
  polyBudgetTriangles: string;
  requiredNodesOrBones: string[];
}

export const EXTERNAL_3D_ASSETS: ExternalAssetSpec[] = [
  {
    id: 'girlfriend',
    filename: 'girlfriend.glb',
    url: './models/girlfriend.glb',
    priority: 'critical',
    summary:
      'Miniature 3D anime-inspired girlfriend in cream wool winter coat, chunky burgundy knit scarf with trailing tail, wavy dark hair, warm expressive eyes, and winter boots.',
    coordinateConvention: 'glTF 2.0 Y-up, facing +Z, boot soles resting at Y = 0',
    targetHeightMeters: '~1.06 m (chibi/miniature figurine proportion ~2.7 heads tall)',
    polyBudgetTriangles: '8,000 – 18,000 tris (1K PBR textures, WebP/PNG embedded)',
    requiredNodesOrBones: [
      'Root, Hips, Spine, Chest, Neck, Head',
      'Shoulder_L/R, UpperArm_L/R, Forearm_L/R, Hand_L/R (Mixamo names also auto-mapped)',
      'Thigh_L/R, Shin_L/R, Foot_L/R',
      'Optional expressive nodes: Scarf_1, Scarf_2, Scarf_3; HairBack_L/C/R; Eyelid_L/R; SmileCrescents',
    ],
  },
  {
    id: 'boyfriend',
    filename: 'boyfriend.glb',
    url: './models/boyfriend.glb',
    priority: 'secondary',
    summary:
      'Matching miniature 3D anime-inspired boyfriend in dark charcoal wool overcoat, subtle charcoal-slate scarf, layered dark hair, mature warm expression, and dark winter boots.',
    coordinateConvention: 'glTF 2.0 Y-up, facing +Z, boot soles resting at Y = 0',
    targetHeightMeters: '~1.15 m (~8% taller than girlfriend, matching head scale)',
    polyBudgetTriangles: '8,000 – 18,000 tris (1K PBR textures)',
    requiredNodesOrBones: [
      'Root, Hips, Spine, Chest, Neck, Head',
      'Shoulder_L/R, UpperArm_L/R, Forearm_L/R, Hand_L/R (Mixamo names also auto-mapped)',
      'Thigh_L/R, Shin_L/R, Foot_L/R',
      'Optional expressive nodes: Eyelid_L/R; SmileCrescents',
    ],
  },
  {
    id: 'rose_bloom',
    filename: 'rose_bloom.glb',
    url: './models/rose_bloom.glb',
    priority: 'critical',
    summary:
      'Sculpted multi-layered 3D rose with curved stem, snow-dusted leaves, sepals, and neutral white/velvet-shaded petals (tinted at runtime into burgundy, ivory, pink, and winter blossom).',
    coordinateConvention: 'glTF 2.0 Y-up, stem base at (0,0,0), blossom head around Y = 0.42',
    polyBudgetTriangles: '2,000 – 5,000 tris',
    requiredNodesOrBones: [
      'BlossomHead (parent node of calyx, sepals, and petals — detached automatically in Chapter 6)',
      'Petal_00_R0 .. Petal_17_R3 (individual petals pivoted at base; _R0 inner -> _R3 outer ring)',
      'Sepal_0 .. Sepal_4, Leaf_0, Leaf_1',
    ],
  },
  {
    id: 'bouquet_wrap',
    filename: 'bouquet_wrap.glb',
    url: './models/bouquet_wrap.glb',
    priority: 'secondary',
    summary:
      'Layered translucent-cream kraft parchment bouquet wrapping cone, satin burgundy waist ribbon & puffy bow with tails, collar leaves, and baby’s-breath pearl sprigs.',
    coordinateConvention: 'glTF 2.0 Y-up, ribbon waist centered at (0,0,0), cone opening upward (+Y)',
    polyBudgetTriangles: '2,500 – 6,000 tris',
    requiredNodesOrBones: [
      'WrapPivot_0 .. WrapPivot_3 (each wrapping panel pivoted at waist so it folds inward)',
      'RibbonGroup (waist band + bow + tails)',
      'BabysBreath, BqLeaf_0 .. BqLeaf_7',
    ],
  },
  {
    id: 'props_world',
    filename: 'props_world.glb',
    url: './models/props_world.glb',
    priority: 'critical',
    summary:
      'Shared miniature world props bundle containing the lantern post, romantic burgundy mailbox, cozy bench, secret garden archway, and close-up wax-sealed envelope.',
    coordinateConvention: 'glTF 2.0 Y-up, each prop centered cleanly at local origin with base at Y = 0',
    polyBudgetTriangles: '4,000 – 12,000 tris combined',
    requiredNodesOrBones: [
      'Prop_LanternPost (with child mesh LanternGlass at approx (-0.34, 1.18, 0))',
      'Prop_Mailbox (with hinged Prop_MailboxDoorPivot at front-bottom edge and MailboxHeart mesh)',
      'Prop_Bench (width ~1.36 m, seat Y ~0.34 m, optional Prop_BenchSecretHeart underneath)',
      'Prop_Archway (inner span ~2.5 m, height ~2.5 m)',
      'Prop_Envelope (width ~0.68 m, facing +Z, with Env_TopFlapPivot, Env_WaxLeft, Env_WaxRight, Env_LetterCard)',
    ],
  },
  {
    id: 'gift_box',
    filename: 'gift_box.glb',
    url: './models/gift_box.glb',
    priority: 'critical',
    summary:
      'Miniature cream wrapped Christmas gift box with burgundy satin ribbon & bow held behind the girlfriend’s back in Chapter 1.',
    coordinateConvention: 'glTF 2.0 Y-up, centered at (0,0,0), size ~0.12 m cube',
    polyBudgetTriangles: '300 – 1,000 tris',
    requiredNodesOrBones: ['GF_GiftBox (root mesh/group)'],
  },
];
