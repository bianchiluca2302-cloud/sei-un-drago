// Aspetto comune: smalto lucido da giocattolo e luce calda da tardo pomeriggio.

/** Riflessi: una piccola scena di pannelli luminosi, cosi' non serve scaricare immagini HDR. */
export function envMap(THREE, renderer) {
  const s = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float t = p.y * .5 + .5; vec3 c = mix(vec3(.36,.22,.30), vec3(1.05,.82,.62), smoothstep(.25,.62,t)); c = mix(c, vec3(.62,.80,1.12), smoothstep(.6,1.,t)); gl_FragColor = vec4(c, 1.); }',
  }));
  s.add(sky);
  const panel = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.96, k * 0.88), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel(-4, 7, 3, 4, 3, 9); panel(5, 6, -2, 2.5, 4, 5); panel(0, 5, 7, 6, 1, 4);
  const gen = new THREE.PMREMGenerator(renderer);
  const t = gen.fromScene(s, 0.03).texture;
  gen.dispose();
  return t;
}
const envs = new WeakMap();
export function toyLight(THREE, scene, renderer, { shadow = false } = {}) {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12;
  if (!envs.has(renderer)) envs.set(renderer, envMap(THREE, renderer));
  scene.environment = envs.get(renderer); scene.environmentIntensity = 0.62;
  const hemi = new THREE.HemisphereLight('#cfe4ff', '#8a4a3a', 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffdfae', 2.5); sun.position.set(-4.5, 9, 5.5); sun.castShadow = shadow; scene.add(sun, sun.target);
  return { sun, hemi };
}
export const toyMaterial = THREE => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.02 });
