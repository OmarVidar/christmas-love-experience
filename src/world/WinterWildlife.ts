import * as THREE from 'three';

interface AnimatedDog {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Object3D[];
  mode: 'patrol' | 'sit';
  anchor: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  baseYaw: number;
  excitedTimer: number;
  hitTarget?: THREE.Mesh;
}

interface AnimatedBunny {
  root: THREE.Group;
  ears: THREE.Object3D[];
  anchor: THREE.Vector3;
  radius: number;
  phase: number;
  speed: number;
}

interface AnimatedFox {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Object3D[];
  anchor: THREE.Vector3;
  spanX: number;
  spanZ: number;
  phase: number;
}

interface AnimatedDeer {
  root: THREE.Group;
  neck: THREE.Group;
  tail: THREE.Object3D;
  phase: number;
}

interface AnimatedBird {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  center: THREE.Vector3;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
}

/**
 * Handcrafted Miniature Winter Wildlife & Cozy Valley Life
 * Brings the open world alive with stylized Pixar-miniature proportions matching Billur & Turan:
 *  - 2 adorable fluffy winter dogs (one happily trotting with wagging tail along the snowy clearing,
 *    one sitting warmly beside the frozen pond bench that hops with joy when tapped!)
 *  - 3 gentle hopping snow bunnies near the clearing, garden edge, and final trail
 *  - 1 graceful russet winter fox wandering the moonlit pine ridge across the pond
 *  - 2 peaceful grazing winter deer on the far hillside beside the glowing cottages
 *  - 3 tiny gliding winter snow-birds circling softly above the lanterns
 *  - 2 cozy miniature snowmen wearing tiny burgundy scarves
 *
 * Uses shared geometries & materials and zero per-frame allocations for effortless 60 FPS!
 */
export class WinterWildlife {
  public readonly group = new THREE.Group();
  public readonly interactiveTargets: THREE.Object3D[] = [];

  private dogs: AnimatedDog[] = [];
  private bunnies: AnimatedBunny[] = [];
  private foxes: AnimatedFox[] = [];
  private deer: AnimatedDeer[] = [];
  private birds: AnimatedBird[] = [];

  // Shared materials for minimal GPU state switches
  private readonly darkEyeMat = new THREE.MeshStandardMaterial({ color: 0x161015, roughness: 0.25 });
  private readonly noseMat = new THREE.MeshStandardMaterial({ color: 0x24191e, roughness: 0.35 });
  private readonly scarfBurgundyMat = new THREE.MeshStandardMaterial({ color: 0x7a1c31, roughness: 0.82 });
  private readonly snowMat = new THREE.MeshStandardMaterial({ color: 0xede7f5, roughness: 0.82 });

  constructor() {
    this.group.name = 'WinterWildlife';

    // 1. Fluffy Cream Puppy trotting playfully near the early clearing & Christmas tree!
    const clearingDog = this.createDog({
      id: 'dog_clearing',
      furHex: 0xeddcc8,
      earHex: 0xc99c74,
      collarHex: 0x7a1c31,
      mode: 'patrol',
      anchor: new THREE.Vector3(-2.65, 0, 15.8),
      radiusX: 1.15,
      radiusZ: 1.45,
      speed: 0.55,
      phase: 0.4,
      baseYaw: 0.5,
      scale: 1.0,
    });
    this.dogs.push(clearingDog);
    if (clearingDog.hitTarget) this.interactiveTargets.push(clearingDog.hitTarget);

    // 2. Cozy Golden-Caramel Puppy sitting warmly beside the pond bench (interactive!)
    const pondDog = this.createDog({
      id: 'dog_pond',
      furHex: 0xd9a876,
      earHex: 0x996540,
      collarHex: 0x872038,
      mode: 'sit',
      anchor: new THREE.Vector3(-0.32, 0, -8.38),
      radiusX: 0,
      radiusZ: 0,
      speed: 0,
      phase: 1.2,
      baseYaw: 0.92,
      scale: 0.96,
    });
    this.dogs.push(pondDog);
    if (pondDog.hitTarget) this.interactiveTargets.push(pondDog.hitTarget);

    // 3. Playful Snowy Husky-Style Dog trotting gently near the final clearing!
    const finaleDog = this.createDog({
      id: 'dog_finale',
      furHex: 0xe6e2ec,
      earHex: 0x5c5868,
      collarHex: 0x7a1c31,
      mode: 'patrol',
      anchor: new THREE.Vector3(2.35, 0, -16.8),
      radiusX: 1.05,
      radiusZ: 1.35,
      speed: 0.48,
      phase: 2.1,
      baseYaw: -0.6,
      scale: 1.06,
    });
    this.dogs.push(finaleDog);
    if (finaleDog.hitTarget) this.interactiveTargets.push(finaleDog.hitTarget);

    // 4. Three Hopping Winter Snow Bunnies
    this.bunnies.push(
      this.createBunny(new THREE.Vector3(2.85, 0, 18.0), 0.75, 0.0, 0.75),
      this.createBunny(new THREE.Vector3(-3.35, 0, 2.35), 0.68, 2.1, 0.68),
      this.createBunny(new THREE.Vector3(-2.65, 0, -13.4), 0.78, 4.0, 0.72),
    );

    // 5. Graceful Curious Winter Fox pacing softly near the frozen pond far bank
    this.foxes.push(
      this.createFox(new THREE.Vector3(5.25, 0, -11.4), 1.4, 0.85, 0.8),
    );

    // 6. Peaceful Moonlit Winter Deer Pair near the pines & hillside cottages
    this.deer.push(
      this.createDeer(new THREE.Vector3(-5.8, 0.08, 9.2), 1.15, 1.0, 0.0),
      this.createDeer(new THREE.Vector3(6.2, 0.06, -5.8), -1.45, 0.84, 2.4),
    );

    // 7. Three Tiny Winter Snow-Birds gliding serenely above the lanterns & garden
    this.birds.push(
      this.createBird(new THREE.Vector3(0.4, 0, 14.5), 3.4, 2.4, 2.9, 0.42, 0.0),
      this.createBird(new THREE.Vector3(-1.4, 0, 0.8), 2.8, 2.2, 3.1, 0.36, 2.2),
      this.createBird(new THREE.Vector3(1.6, 0, -10.5), 3.2, 2.6, 2.7, 0.38, 4.1),
    );

    // 8. Two Charming Miniature Snowmen tucked beside the trail
    this.createSnowman(new THREE.Vector3(-2.75, 0, 19.2), 0.58, 0.92);
    this.createSnowman(new THREE.Vector3(2.85, 0, -12.6), -0.65, 0.88);
  }

  private createDog(cfg: {
    id: string;
    furHex: number;
    earHex: number;
    collarHex: number;
    mode: 'patrol' | 'sit';
    anchor: THREE.Vector3;
    radiusX: number;
    radiusZ: number;
    speed: number;
    phase: number;
    baseYaw: number;
    scale: number;
  }): AnimatedDog {
    const root = new THREE.Group();
    root.name = `Wildlife_${cfg.id}`;
    root.position.copy(cfg.anchor);
    root.rotation.y = cfg.baseYaw;
    root.scale.setScalar(cfg.scale);

    const furMat = new THREE.MeshStandardMaterial({ color: cfg.furHex, roughness: 0.84 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf7efe4, roughness: 0.86 });
    const earMat = new THREE.MeshStandardMaterial({ color: cfg.earHex, roughness: 0.82 });
    const collarMat = new THREE.MeshStandardMaterial({ color: cfg.collarHex, roughness: 0.65 });

    const body = new THREE.Group();
    root.add(body);

    // Plush rounded miniature dog torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), furMat);
    torso.scale.set(0.92, 0.88, 1.42);
    torso.position.set(0, 0.165, 0);
    torso.castShadow = true;
    body.add(torso);

    // Soft cream chest ruff
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bellyMat);
    chest.position.set(0, 0.175, 0.115);
    body.add(chest);

    // Tiny cozy winter bandana / collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 16), collarMat);
    collar.rotation.x = Math.PI * 0.42;
    collar.position.set(0, 0.22, 0.105);
    body.add(collar);

    // Adorable expressive head group
    const head = new THREE.Group();
    head.position.set(0, 0.265, 0.135);
    body.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), furMat);
    skull.scale.set(1.02, 0.96, 1.04);
    skull.castShadow = true;
    head.add(skull);

    // Cute cream snout & button nose
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bellyMat);
    snout.scale.set(1.05, 0.78, 1.15);
    snout.position.set(0, -0.022, 0.085);
    head.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), this.noseMat);
    nose.position.set(0, -0.008, 0.135);
    head.add(nose);

    // Crisp dark button eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), this.darkEyeMat);
      eye.position.set(side * 0.042, 0.022, 0.084);
      head.add(eye);

      // Cute fluffy floppy/perky ears
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.082, 8), earMat);
      ear.position.set(side * 0.068, 0.068, 0.01);
      ear.rotation.z = -side * 0.36;
      ear.rotation.x = 0.18;
      head.add(ear);
    }

    // Fluffy curled wagging tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.20, -0.145);
    body.add(tail);
    const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.085, 6, 8), furMat);
    tailMesh.position.set(0, 0.048, -0.025);
    tailMesh.rotation.x = -0.55;
    tail.add(tailMesh);

    // Four petite animated paws
    const legs: THREE.Object3D[] = [];
    const legGeo = new THREE.CapsuleGeometry(0.024, 0.085, 6, 8);
    const legCoords: Array<[number, number, number]> = [
      [-0.056, 0.095, 0.095],
      [0.056, 0.095, 0.095],
      [-0.056, 0.095, -0.095],
      [0.056, 0.095, -0.095],
    ];
    for (let i = 0; i < legCoords.length; i++) {
      const [lx, ly, lz] = legCoords[i];
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const lm = new THREE.Mesh(legGeo, i < 2 ? bellyMat : furMat);
      lm.position.y = -0.042;
      legPivot.add(lm);
      body.add(legPivot);
      legs.push(legPivot);
    }

    if (cfg.mode === 'sit') {
      // Adorable seated puppy posture
      torso.rotation.x = -0.42;
      torso.position.set(0, 0.155, -0.015);
      head.position.set(0, 0.285, 0.095);
      legs[2].position.set(-0.068, 0.065, -0.055);
      legs[2].rotation.x = -1.25;
      legs[3].position.set(0.068, 0.065, -0.055);
      legs[3].rotation.x = -1.25;
      legs[0].position.set(-0.052, 0.11, 0.085);
      legs[1].position.set(0.052, 0.11, 0.085);
      tail.position.set(0, 0.09, -0.14);
    }

    // Touch hit target for petting the puppy!
    const hitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitTarget.position.set(0, 0.20, 0.04);
    hitTarget.userData = { interactableId: `wildlife:${cfg.id}`, wildlifeId: cfg.id };
    root.add(hitTarget);

    this.group.add(root);
    return {
      root,
      body,
      head,
      tail,
      legs,
      mode: cfg.mode,
      anchor: cfg.anchor.clone(),
      radiusX: cfg.radiusX,
      radiusZ: cfg.radiusZ,
      speed: cfg.speed,
      phase: cfg.phase,
      baseYaw: cfg.baseYaw,
      excitedTimer: 0,
      hitTarget,
    };
  }

  private createBunny(anchor: THREE.Vector3, radius: number, phase: number, speed: number): AnimatedBunny {
    const root = new THREE.Group();
    root.position.copy(anchor);

    const furMat = new THREE.MeshStandardMaterial({ color: 0xf4eff7, roughness: 0.86 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xe6a8b4, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), furMat);
    body.scale.set(0.95, 0.88, 1.22);
    body.position.set(0, 0.075, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), furMat);
    head.position.set(0, 0.145, 0.072);
    root.add(head);

    const cottonTail = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), furMat);
    cottonTail.position.set(0, 0.072, -0.105);
    root.add(cottonTail);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 6), this.darkEyeMat);
      eye.position.set(side * 0.032, 0.155, 0.122);
      root.add(eye);

      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.028, 0.195, 0.055);
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.075, 5, 8), furMat);
      ear.position.y = 0.045;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.055, 4, 6), innerEarMat);
      inner.position.set(0, 0.045, 0.009);
      earPivot.add(ear, inner);
      earPivot.rotation.z = -side * 0.18;
      earPivot.rotation.x = -0.14;
      root.add(earPivot);
      ears.push(earPivot);
    }

    this.group.add(root);
    return { root, ears, anchor: anchor.clone(), radius, phase, speed };
  }

  private createFox(anchor: THREE.Vector3, spanX: number, spanZ: number, phase: number): AnimatedFox {
    const root = new THREE.Group();
    root.position.copy(anchor);

    const russetMat = new THREE.MeshStandardMaterial({ color: 0xc26238, roughness: 0.82 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4ece4, roughness: 0.85 });
    const darkPawMat = new THREE.MeshStandardMaterial({ color: 0x2a2024, roughness: 0.8 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), russetMat);
    torso.scale.set(0.84, 0.82, 1.56);
    torso.position.set(0, 0.21, 0);
    torso.castShadow = true;
    root.add(torso);

    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), whiteMat);
    ruff.position.set(0, 0.22, 0.14);
    root.add(ruff);

    const head = new THREE.Group();
    head.position.set(0, 0.30, 0.18);
    root.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), russetMat);
    skull.scale.set(1.04, 0.86, 1.08);
    head.add(skull);

    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.11, 8), whiteMat);
    muzzle.rotation.x = Math.PI * 0.5;
    muzzle.position.set(0, -0.015, 0.095);
    head.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), this.noseMat);
    nose.position.set(0, -0.012, 0.15);
    head.add(nose);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), this.darkEyeMat);
      eye.position.set(side * 0.042, 0.018, 0.072);
      head.add(eye);

      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.088, 7), darkPawMat);
      ear.position.set(side * 0.056, 0.078, -0.01);
      ear.rotation.z = -side * 0.18;
      head.add(ear);
    }

    // Lush fluffy white-tipped fox brush tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.22, -0.17);
    root.add(tail);
    const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 8), russetMat);
    tailBase.rotation.x = -1.12;
    tailBase.position.set(0, 0.02, -0.11);
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.10, 8), whiteMat);
    tailTip.rotation.x = -Math.PI * 0.5;
    tailTip.position.set(0, 0.05, -0.23);
    tail.add(tailBase, tailTip);

    const legs: THREE.Object3D[] = [];
    const legGeo = new THREE.CapsuleGeometry(0.018, 0.13, 5, 6);
    for (const [lx, lz] of [[-0.052, 0.11], [0.052, 0.11], [-0.052, -0.11], [0.052, -0.11]]) {
      const piv = new THREE.Group();
      piv.position.set(lx, 0.15, lz);
      const lm = new THREE.Mesh(legGeo, darkPawMat);
      lm.position.y = -0.07;
      piv.add(lm);
      root.add(piv);
      legs.push(piv);
    }

    this.group.add(root);
    return { root, head, tail, legs, anchor: anchor.clone(), spanX, spanZ, phase };
  }

  private createDeer(pos: THREE.Vector3, yaw: number, scale: number, phase: number): AnimatedDeer {
    const root = new THREE.Group();
    root.position.copy(pos);
    root.rotation.y = yaw;
    root.scale.setScalar(scale);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x7c5844, roughness: 0.86 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xe6dac8, roughness: 0.86 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0x45342c, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), coatMat);
    body.scale.set(0.76, 0.84, 1.56);
    body.position.set(0, 0.58, 0);
    body.castShadow = true;
    root.add(body);

    const neck = new THREE.Group();
    neck.position.set(0, 0.68, 0.24);
    root.add(neck);

    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.105, 0.36, 8), coatMat);
    neckMesh.position.set(0, 0.15, 0.04);
    neckMesh.rotation.x = 0.24;
    neck.add(neckMesh);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), coatMat);
    head.scale.set(0.84, 0.82, 1.38);
    head.position.set(0, 0.33, 0.13);
    neck.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.10, 6), coatMat);
      ear.position.set(side * 0.075, 0.39, 0.06);
      ear.rotation.z = -side * 0.55;
      neck.add(ear);

      // Graceful petite branching antlers on the larger deer
      if (scale >= 0.95) {
        const mainA = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.22, 5), antlerMat);
        mainA.position.set(side * 0.06, 0.48, 0.07);
        mainA.rotation.z = -side * 0.34;
        mainA.rotation.x = -0.18;
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.010, 0.10, 5), antlerMat);
        tine.position.set(side * 0.11, 0.53, 0.09);
        tine.rotation.z = -side * 0.12;
        neck.add(mainA, tine);
      }
    }

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lightMat);
    tail.position.set(0, 0.62, -0.34);
    root.add(tail);

    const legGeo = new THREE.CylinderGeometry(0.024, 0.018, 0.52, 6);
    for (const [lx, lz] of [[-0.09, 0.20], [0.09, 0.20], [-0.09, -0.22], [0.09, -0.22]]) {
      const leg = new THREE.Mesh(legGeo, coatMat);
      leg.position.set(lx, 0.26, lz);
      root.add(leg);
    }

    this.group.add(root);
    return { root, neck, tail, phase };
  }

  private createBird(
    center: THREE.Vector3,
    rx: number,
    rz: number,
    baseY: number,
    speed: number,
    phase: number,
  ): AnimatedBird {
    const root = new THREE.Group();
    const featherMat = new THREE.MeshStandardMaterial({ color: 0xf4ece6, roughness: 0.72 });
    const breastMat = new THREE.MeshStandardMaterial({ color: 0xc9525e, roughness: 0.76 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), featherMat);
    body.scale.set(0.85, 0.78, 1.45);
    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), breastMat);
    breast.position.set(0, -0.01, 0.025);
    root.add(body, breast);

    const wingGeo = new THREE.BoxGeometry(0.11, 0.008, 0.048);
    const wingL = new THREE.Group();
    const wlm = new THREE.Mesh(wingGeo, featherMat);
    wlm.position.x = 0.055;
    wingL.add(wlm);
    const wingR = new THREE.Group();
    const wrm = new THREE.Mesh(wingGeo, featherMat);
    wrm.position.x = -0.055;
    wingR.add(wrm);
    root.add(wingL, wingR);

    this.group.add(root);
    return { root, wingL, wingR, center: center.clone(), rx, rz, baseY, speed, phase };
  }

  private createSnowman(pos: THREE.Vector3, yaw: number, scale: number): void {
    const sm = new THREE.Group();
    sm.position.copy(pos);
    sm.rotation.y = yaw;
    sm.scale.setScalar(scale);

    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe67c3a, roughness: 0.65 });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), this.snowMat);
    b1.position.y = 0.16;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), this.snowMat);
    b2.position.y = 0.40;
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), this.snowMat);
    b3.position.y = 0.59;

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.024, 8, 16), this.scarfBurgundyMat);
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.y = 0.50;

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.075, 7), carrotMat);
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, 0.59, 0.11);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), this.darkEyeMat);
      eye.position.set(side * 0.036, 0.62, 0.086);
      sm.add(eye);
    }

    sm.add(b1, b2, b3, scarf, nose);
    this.group.add(sm);
  }

  public triggerDogJoy(wildlifeId: string): THREE.Vector3 | null {
    const dog = this.dogs.find((d) => d.root.name === `Wildlife_${wildlifeId}`);
    if (!dog) return null;
    dog.excitedTimer = 2.2;
    return dog.root.position.clone().add(new THREE.Vector3(0, 0.35, 0));
  }

  public update(dt: number, time: number, reducedMotion: boolean): void {
    const motion = reducedMotion ? 0.25 : 1.0;

    // 1. Update playful winter dogs (wagging tails, trotting paws, happy bounces!)
    for (let i = 0; i < this.dogs.length; i++) {
      const d = this.dogs[i];
      if (d.excitedTimer > 0) d.excitedTimer = Math.max(0, d.excitedTimer - dt);
      const wagSpeed = d.excitedTimer > 0 ? 18.0 : 8.5;
      const wagAmp = d.excitedTimer > 0 ? 0.62 : 0.36;
      d.tail.rotation.z = Math.sin(time * wagSpeed + d.phase) * wagAmp * motion;
      d.head.rotation.z = Math.sin(time * 1.4 + d.phase) * 0.10 * motion;
      d.head.rotation.y = Math.sin(time * 0.9 + d.phase) * 0.24 * motion;

      if (d.mode === 'patrol') {
        const ang = time * d.speed * motion + d.phase;
        // Graceful smooth figure-8 / oval snow trot!
        const nx = d.anchor.x + Math.sin(ang) * d.radiusX;
        const nz = d.anchor.z + Math.sin(ang * 2) * 0.5 * d.radiusZ;
        const dx = Math.cos(ang) * d.radiusX * d.speed;
        const dz = Math.cos(ang * 2) * d.radiusZ * d.speed;
        d.root.position.x = nx;
        d.root.position.z = nz;
        d.root.position.y = Math.abs(Math.sin(time * 7.8 + d.phase)) * 0.032 * motion;
        d.root.rotation.y = Math.atan2(dx, dz);

        const stride = Math.sin(time * 7.8 + d.phase) * 0.52 * motion;
        d.legs[0].rotation.x = stride;
        d.legs[3].rotation.x = stride;
        d.legs[1].rotation.x = -stride;
        d.legs[2].rotation.x = -stride;
      } else {
        // Seated pondside puppy bounces joyfully when petted!
        const joyHop = d.excitedTimer > 0 ? Math.abs(Math.sin(time * 11.0)) * 0.11 : 0;
        d.body.position.y = joyHop;
        d.head.rotation.x = d.excitedTimer > 0 ? -0.22 : Math.sin(time * 1.8) * 0.06;
      }
    }

    // 2. Update hopping winter snow bunnies!
    for (let i = 0; i < this.bunnies.length; i++) {
      const b = this.bunnies[i];
      const t = time * b.speed * motion + b.phase;
      const cycle = t % 2.4;
      const hopping = cycle < 1.1;
      const ang = Math.floor(t / 2.4) * 1.15 + (hopping ? (cycle / 1.1) * 1.15 : 1.15);
      b.root.position.x = b.anchor.x + Math.cos(ang) * b.radius;
      b.root.position.z = b.anchor.z + Math.sin(ang) * b.radius;
      b.root.rotation.y = -ang;
      b.root.position.y = hopping ? Math.sin((cycle / 1.1) * Math.PI) * 0.14 * motion : 0;
      const earWiggle = Math.sin(time * 5.2 + b.phase) * 0.12 * motion;
      b.ears[0].rotation.x = -0.14 + earWiggle;
      b.ears[1].rotation.x = -0.14 - earWiggle;
    }

    // 3. Update curious winter fox
    for (let i = 0; i < this.foxes.length; i++) {
      const f = this.foxes[i];
      const ang = time * 0.34 * motion + f.phase;
      f.root.position.x = f.anchor.x + Math.cos(ang) * f.spanX;
      f.root.position.z = f.anchor.z + Math.sin(ang) * f.spanZ;
      const dx = -Math.sin(ang) * f.spanX;
      const dz = Math.cos(ang) * f.spanZ;
      f.root.rotation.y = Math.atan2(dx, dz);
      const stride = Math.sin(time * 5.8 + f.phase) * 0.42 * motion;
      f.legs[0].rotation.x = stride;
      f.legs[3].rotation.x = stride;
      f.legs[1].rotation.x = -stride;
      f.legs[2].rotation.x = -stride;
      f.tail.rotation.y = Math.sin(time * 2.8 + f.phase) * 0.22 * motion;
      f.head.rotation.y = Math.sin(time * 1.2 + f.phase) * 0.20 * motion;
    }

    // 4. Update peaceful grazing hillside deer
    for (let i = 0; i < this.deer.length; i++) {
      const dr = this.deer[i];
      const graze = Math.max(0, Math.sin(time * 0.45 + dr.phase));
      dr.neck.rotation.x = graze * 0.72 * motion;
      dr.neck.rotation.y = Math.sin(time * 0.8 + dr.phase) * 0.18 * motion;
      dr.tail.rotation.z = Math.sin(time * 4.5 + dr.phase) * 0.18 * motion;
    }

    // 5. Update gliding winter snow-birds overhead
    for (let i = 0; i < this.birds.length; i++) {
      const bd = this.birds[i];
      const a = time * bd.speed * motion + bd.phase;
      bd.root.position.x = bd.center.x + Math.cos(a) * bd.rx;
      bd.root.position.z = bd.center.z + Math.sin(a) * bd.rz;
      bd.root.position.y = bd.baseY + Math.sin(a * 2.0) * 0.26 * motion;
      bd.root.rotation.y = Math.atan2(-Math.sin(a) * bd.rx, Math.cos(a) * bd.rz);
      const flap = Math.sin(time * 9.5 + bd.phase) * 0.62 * motion;
      bd.wingL.rotation.z = flap;
      bd.wingR.rotation.z = -flap;
    }
  }
}
