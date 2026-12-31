import * as THREE from 'three';

/**
 * Single Authoritative Spatial Layout for the Persistent Miniature Winter World
 *
 * Every destination sits along one continuous S-curved snowy promenade from
 * z = +21 (Starting Clearing) down to z = -19.5 (Final Mailbox Clearing).
 * Maintaining spatial continuity ensures smooth camera glides between chapters
 * and lets Chapter 11's elevated pullback reveal the entire connected landscape!
 */

export interface WaypointStop {
  t: number; // Normalized parameter [0..1] along main CatmullRomCurve3
  label: string;
}

// Smooth winding snowy trail control points (Y = 0.05 slight snow trail crown)
const PATH_CONTROL_POINTS = [
  new THREE.Vector3(0.0, 0.0, 20.5),   // t = 0.00 — Chapter 1 Starting Clearing
  new THREE.Vector3(1.4, 0.0, 17.2),   // Gentle S-curve right
  new THREE.Vector3(2.4, 0.0, 13.6),   // t ~ 0.19 — Chapter 3 Christmas Tree Stop
  new THREE.Vector3(1.6, 0.0, 9.8),    // Sweeping back left toward Archway
  new THREE.Vector3(0.2, 0.0, 6.2),    // t ~ 0.39 — Chapter 4 Dormant Rose Archway
  new THREE.Vector3(-1.3, 0.0, 2.8),   // Entering Secret Rose Garden
  new THREE.Vector3(-1.6, 0.0, 0.2),   // t ~ 0.54 — Chapter 5/6 Secret Rose Garden Center
  new THREE.Vector3(-0.4, 0.0, -4.4),  // Exiting garden, curving right toward frozen pond
  new THREE.Vector3(1.2, 0.0, -8.8),   // t ~ 0.76 — Chapter 7 Frozen Pond & Cozy Bench
  new THREE.Vector3(0.4, 0.0, -13.8),  // Quiet flower-blooming lantern path
  new THREE.Vector3(-0.6, 0.0, -18.5), // t = 1.00 — Chapter 8-11 Mailbox & Final Clearing
];

export class WorldLayout {
  public readonly pathCurve: THREE.CatmullRomCurve3;

  // Normalized stops along pathCurve (calibrated to exact landmarks)
  public readonly T_START = 0.0;
  public readonly T_TREE = 0.195;
  public readonly T_ARCH_BEFORE = 0.365;
  public readonly T_ARCH_CENTER = 0.398;
  public readonly T_GARDEN = 0.545;
  public readonly T_POND = 0.762;
  public readonly T_MAILBOX = 0.985;

  // Key landmark world coordinates
  public readonly treePos = new THREE.Vector3(4.15, 0.0, 13.2);
  public readonly ornamentPedestalPos = new THREE.Vector3(3.45, 0.36, 13.85);

  public readonly archPos = new THREE.Vector3(0.22, 0.0, 6.15);
  public readonly archYaw = 0.30; // Tangential to path entering garden
  public readonly archBudPos = new THREE.Vector3(1.38, 1.05, 6.45);

  public readonly gardenCenter = new THREE.Vector3(-1.65, 0.0, 0.2);

  public readonly benchPos = new THREE.Vector3(0.75, 0.0, -9.15);
  public readonly benchYaw = Math.PI * 0.32; // Facing out across the frozen pond!
  public readonly pondCenter = new THREE.Vector3(3.35, 0.01, -9.95);

  public readonly mailboxPos = new THREE.Vector3(-1.72, 0.0, -19.25);
  public readonly mailboxYaw = 0.58; // Angled welcomingly toward couple

  // 4 Hero Interactive Roses flanking a wide 1.8m open snowy aisle so Billur & Turan NEVER walk through or clip any flower!
  // Every bud also stays comfortably inside narrow 360px portrait mobile screens!
  public readonly gardenRoses: Array<{
    id: 'burgundy' | 'ivory' | 'pink' | 'blossom';
    pos: THREE.Vector3;
    colorHex: number;
    emissiveHex: number;
    interaction: 'tap' | 'hold' | 'tap_spring' | 'swipe';
    scale: number;
  }> = [
    {
      id: 'burgundy',
      pos: new THREE.Vector3(-2.52, 0.0, 0.68),
      colorHex: 0x8a1c34,
      emissiveHex: 0x691428,
      interaction: 'tap',
      scale: 1.46,
    },
    {
      id: 'ivory',
      pos: new THREE.Vector3(-0.66, 0.0, 0.45),
      colorHex: 0xf6ead8,
      emissiveHex: 0x856f58,
      interaction: 'tap',
      scale: 1.48,
    },
    {
      id: 'pink',
      pos: new THREE.Vector3(-2.55, 0.0, -0.78),
      colorHex: 0xd98496,
      emissiveHex: 0x823748,
      interaction: 'tap_spring',
      scale: 1.46,
    },
    {
      id: 'blossom',
      pos: new THREE.Vector3(-0.45, 0.0, -0.96),
      colorHex: 0xf3dce5,
      emissiveHex: 0x916072,
      interaction: 'swipe',
      scale: 1.44,
    },
  ];

  // Handcrafted lanterns placed along the journey (with activation t)
  public readonly lanterns: Array<{ pos: THREE.Vector3; yaw: number; triggerT: number; id: string }> = [
    { id: 'lan_start_1', pos: new THREE.Vector3(1.55, 0.0, 19.8), yaw: 0.15, triggerT: -1 },
    { id: 'lan_start_2', pos: new THREE.Vector3(-1.55, 0.0, 19.0), yaw: Math.PI - 0.12, triggerT: -1 },
    { id: 'lan_path_1', pos: new THREE.Vector3(3.15, 0.0, 16.0), yaw: 0.25, triggerT: 0.08 },
    { id: 'lan_tree', pos: new THREE.Vector3(1.25, 0.0, 12.1), yaw: Math.PI + 0.2, triggerT: 0.16 },
    { id: 'lan_arch', pos: new THREE.Vector3(-1.35, 0.0, 7.6), yaw: Math.PI - 0.25, triggerT: 0.30 },
    { id: 'lan_garden', pos: new THREE.Vector3(-3.85, 0.0, 0.25), yaw: Math.PI, triggerT: 0.43 },
    { id: 'lan_pond', pos: new THREE.Vector3(-0.18, 0.0, -9.95), yaw: -0.45, triggerT: 0.68 },
    { id: 'lan_final_path', pos: new THREE.Vector3(1.85, 0.0, -14.3), yaw: 0.2, triggerT: 0.85 },
    { id: 'lan_mailbox', pos: new THREE.Vector3(-2.45, 0.0, -18.55), yaw: Math.PI + 0.55, triggerT: 0.93 },
  ];

  constructor() {
    this.pathCurve = new THREE.CatmullRomCurve3(PATH_CONTROL_POINTS, false, 'catmullrom', 0.45);
  }

  public getPointAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.pathCurve.getPointAt(Math.max(0, Math.min(1, t)), out);
  }

  public getTangentAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.pathCurve.getTangentAt(Math.max(0, Math.min(1, t)), out).normalize();
  }

  /** Computes side-by-side hand-holding world positions for girlfriend (right/inner) and boyfriend (left/inner) */
  public getCouplePositionsAt(
    t: number,
    spacing = 0.26,
  ): {
    center: THREE.Vector3;
    forward: THREE.Vector3;
    yaw: number;
    girlfriendPos: THREE.Vector3;
    boyfriendPos: THREE.Vector3;
  } {
    const center = this.getPointAt(t);
    const forward = this.getTangentAt(t);
    const yaw = Math.atan2(forward.x, forward.z);
    // Right vector relative to forward facing (+Z local -> forward)
    // In Three.js right-handed Y-up: left = up × forward, right = forward × up
    const left = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
    // Girlfriend walks on the LEFT side (+left) so her RIGHT hand (-X local) connects cleanly to Boyfriend's LEFT hand (+X local)!
    const girlfriendPos = center.clone().addScaledVector(left, spacing);
    const boyfriendPos = center.clone().addScaledVector(left, -spacing);
    return { center, forward, yaw, girlfriendPos, boyfriendPos };
  }
}
