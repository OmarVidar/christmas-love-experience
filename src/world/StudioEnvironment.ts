import * as THREE from 'three';

/**
 * Custom Warm Midnight-Plum Studio PMREM Environment Map & Atmospheric Sky Dome
 *
 * Gives Three.js PBR materials (velvet roses, cashmere wool coats, glossy crimson
 * wax seal, figurine porcelain skin, frozen pond ice, and antique brass) rich
 * image-based studio lighting matching the warm-amber-meets-midnight-plum aesthetic
 * of "A Modern Christmas Love Journey.png" — with zero external HDRI downloads!
 */
export function createTwilightStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1f1527);

  // Soft velvet plum-aubergine upper hemisphere glow
  const upperDome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({ color: 0x3b2a47, side: THREE.BackSide }),
  );
  envScene.add(upperDome);

  // Warm golden-peach key softbox (gives porcelain skin & cashmere wool a warm cinema wrap!)
  const keyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 5.5),
    new THREE.MeshBasicMaterial({ color: 0xffe0bd, side: THREE.DoubleSide }),
  );
  keyPanel.position.set(-4.5, 4.2, 5.8);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  // Soft dusty-rose rim backlight softbox (creates that signature glowing silhouette edge!)
  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(8.0, 5.0),
    new THREE.MeshBasicMaterial({ color: 0xf7b09d, side: THREE.DoubleSide }),
  );
  rimPanel.position.set(4.0, 4.5, -5.5);
  rimPanel.lookAt(0, 0, 0);
  envScene.add(rimPanel);

  // Cool lavender-moonlight fill bounce on opposite side
  const fillPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 4.5),
    new THREE.MeshBasicMaterial({ color: 0x9b8cc4, side: THREE.DoubleSide }),
  );
  fillPanel.position.set(5.5, 2.5, 4.2);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  // Warm subtle snow bounce from below so chins & under-coat hems never go harsh black!
  const snowBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0x6b5875, side: THREE.DoubleSide }),
  );
  snowBounce.rotation.x = -Math.PI * 0.5;
  snowBounce.position.y = -4.2;
  envScene.add(snowBounce);

  const envRT = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Velvety midnight-plum atmospheric gradient backdrop sphere
 * Faithfully matches the radial luminous aubergine studio atmosphere of all 6 reference panels.
 */
export function createMidnightPlumBackdrop(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x140d1a) },
      uHorizon: { value: new THREE.Color(0x302138) },
      uGround: { value: new THREE.Color(0x17101d) },
      uWarmth: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform float uWarmth;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 warmHorizon = mix(uHorizon, vec3(0.28, 0.16, 0.25), uWarmth * 0.65);
        vec3 col = h >= 0.0
          ? mix(warmHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.62))
          : mix(warmHorizon, uGround, pow(clamp(-h * 2.2, 0.0, 1.0), 0.75));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(72, 24, 16), mat);
  mesh.name = 'MidnightPlumBackdrop';
  mesh.frustumCulled = false;
  return mesh;
}
