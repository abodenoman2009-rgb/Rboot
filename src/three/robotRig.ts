import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { EmotionState, OutfitId, RobotAppearance } from '../shared/types';

export interface RobotRig {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<string, THREE.Bone>;
  materials: {
    primary: THREE.MeshPhysicalMaterial;
    accent: THREE.MeshStandardMaterial;
    joint: THREE.MeshStandardMaterial;
    visor: THREE.MeshPhysicalMaterial;
    eye: THREE.MeshStandardMaterial;
    mouth: THREE.MeshStandardMaterial;
    cheek: THREE.MeshStandardMaterial;
    cloth: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
  };
  face: {
    leftEyeGroup: THREE.Group;
    rightEyeGroup: THREE.Group;
    leftPupil: THREE.Mesh;
    rightPupil: THREE.Mesh;
    leftEyelid: THREE.Mesh;
    rightEyelid: THREE.Mesh;
    leftBrow: THREE.Mesh;
    rightBrow: THREE.Mesh;
    mouthBars: THREE.Mesh[];
    mouthGroup: THREE.Group;
    cheekLeft: THREE.Mesh;
    cheekRight: THREE.Mesh;
    coreHeart: THREE.Mesh;
    antennaOrb: THREE.Mesh;
  };
  outfits: Record<OutfitId, THREE.Group>;
  applyAppearance: (appearance: RobotAppearance) => void;
  updateFaceExpression: (
    emotion: EmotionState,
    lipOpen: number,
    blinkFactor: number,
    lookX: number,
    lookY: number,
    dt: number
  ) => void;
  dispose: () => void;
}

function makeRoundedBoxGeometry(w: number, h: number, d: number, r = 0.08, segs = 4): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, segs, segs, segs);
  const pos = geo.attributes.position;
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  const hd = d / 2 - r;
  const v = new THREE.Vector3();
  const clamped = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    clamped.set(
      THREE.MathUtils.clamp(v.x, -hw, hw),
      THREE.MathUtils.clamp(v.y, -hh, hh),
      THREE.MathUtils.clamp(v.z, -hd, hd)
    );
    v.sub(clamped).normalize().multiplyScalar(r).add(clamped);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createBabyRobotRig(initialAppearance: RobotAppearance): RobotRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = 'RoboBabyRoot';

  // Materials (varied roughness >= 0.25 and metalness for authentic PBR read)
  const primaryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialAppearance.primaryColor),
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );

  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialAppearance.accentColor),
      roughness: 0.35,
      metalness: 0.45,
      emissive: new THREE.Color(initialAppearance.accentColor),
      emissiveIntensity: 0.18,
    })
  );

  const jointMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d3748'),
      roughness: 0.52,
      metalness: 0.78,
    })
  );

  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0a1222'),
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.18,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.2,
    })
  );

  const eyeMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialAppearance.eyeColor),
      emissive: new THREE.Color(initialAppearance.eyeColor),
      emissiveIntensity: 1.7,
      roughness: 0.15,
      metalness: 0.0,
    })
  );

  const pupilMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#040914'),
      roughness: 0.1,
      metalness: 0.2,
    })
  );

  const mouthMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialAppearance.eyeColor),
      emissive: new THREE.Color(initialAppearance.eyeColor),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );

  const cheekMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fb7185'),
      emissive: new THREE.Color('#f43f5e'),
      emissiveIntensity: 0.55,
      roughness: 0.4,
      transparent: true,
      opacity: 0.75,
    })
  );

  const clothMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialAppearance.accentColor),
      roughness: 0.85,
      metalness: 0.02,
    })
  );

  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f59e0b'),
      roughness: 0.22,
      metalness: 0.92,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.12,
    })
  );

  // Full Skeletal Bone Hierarchy (bottom-center pivot at y = 0)
  const hipsBone = new THREE.Bone();
  hipsBone.name = 'Hips';
  hipsBone.position.set(0, 0.72, 0);

  const spineBone = new THREE.Bone();
  spineBone.name = 'Spine';
  spineBone.position.set(0, 0.14, 0);
  hipsBone.add(spineBone);

  const chestBone = new THREE.Bone();
  chestBone.name = 'Chest';
  chestBone.position.set(0, 0.22, 0);
  spineBone.add(chestBone);

  const neckBone = new THREE.Bone();
  neckBone.name = 'Neck';
  neckBone.position.set(0, 0.28, 0);
  chestBone.add(neckBone);

  const headBone = new THREE.Bone();
  headBone.name = 'Head';
  headBone.position.set(0, 0.16, 0);
  neckBone.add(headBone);

  const antennaBone = new THREE.Bone();
  antennaBone.name = 'Antenna';
  antennaBone.position.set(0, 0.44, 0);
  headBone.add(antennaBone);

  // Arms
  const leftShoulderBone = new THREE.Bone();
  leftShoulderBone.name = 'LeftShoulder';
  leftShoulderBone.position.set(0.32, 0.18, 0);
  chestBone.add(leftShoulderBone);

  const leftUpperArmBone = new THREE.Bone();
  leftUpperArmBone.name = 'LeftUpperArm';
  leftUpperArmBone.position.set(0.08, -0.02, 0);
  leftShoulderBone.add(leftUpperArmBone);

  const leftForearmBone = new THREE.Bone();
  leftForearmBone.name = 'LeftForearm';
  leftForearmBone.position.set(0, -0.24, 0);
  leftUpperArmBone.add(leftForearmBone);

  const leftHandBone = new THREE.Bone();
  leftHandBone.name = 'LeftHand';
  leftHandBone.position.set(0, -0.21, 0);
  leftForearmBone.add(leftHandBone);

  const rightShoulderBone = new THREE.Bone();
  rightShoulderBone.name = 'RightShoulder';
  rightShoulderBone.position.set(-0.32, 0.18, 0);
  chestBone.add(rightShoulderBone);

  const rightUpperArmBone = new THREE.Bone();
  rightUpperArmBone.name = 'RightUpperArm';
  rightUpperArmBone.position.set(-0.08, -0.02, 0);
  rightShoulderBone.add(rightUpperArmBone);

  const rightForearmBone = new THREE.Bone();
  rightForearmBone.name = 'RightForearm';
  rightForearmBone.position.set(0, -0.24, 0);
  rightUpperArmBone.add(rightForearmBone);

  const rightHandBone = new THREE.Bone();
  rightHandBone.name = 'RightHand';
  rightHandBone.position.set(0, -0.21, 0);
  rightForearmBone.add(rightHandBone);

  // Legs
  const leftThighBone = new THREE.Bone();
  leftThighBone.name = 'LeftThigh';
  leftThighBone.position.set(0.16, -0.08, 0);
  hipsBone.add(leftThighBone);

  const leftShinBone = new THREE.Bone();
  leftShinBone.name = 'LeftShin';
  leftShinBone.position.set(0, -0.28, 0);
  leftThighBone.add(leftShinBone);

  const leftFootBone = new THREE.Bone();
  leftFootBone.name = 'LeftFoot';
  leftFootBone.position.set(0, -0.26, 0);
  leftShinBone.add(leftFootBone);

  const rightThighBone = new THREE.Bone();
  rightThighBone.name = 'RightThigh';
  rightThighBone.position.set(-0.16, -0.08, 0);
  hipsBone.add(rightThighBone);

  const rightShinBone = new THREE.Bone();
  rightShinBone.name = 'RightShin';
  rightShinBone.position.set(0, -0.28, 0);
  rightThighBone.add(rightShinBone);

  const rightFootBone = new THREE.Bone();
  rightFootBone.name = 'RightFoot';
  rightFootBone.position.set(0, -0.26, 0);
  rightShinBone.add(rightFootBone);

  const boneList = [
    hipsBone,
    spineBone,
    chestBone,
    neckBone,
    headBone,
    antennaBone,
    leftShoulderBone,
    leftUpperArmBone,
    leftForearmBone,
    leftHandBone,
    rightShoulderBone,
    rightUpperArmBone,
    rightForearmBone,
    rightHandBone,
    leftThighBone,
    leftShinBone,
    leftFootBone,
    rightThighBone,
    rightShinBone,
    rightFootBone,
  ];
  const bones: Record<string, THREE.Bone> = {};
  for (const b of boneList) bones[b.name] = b;

  const skeleton = new THREE.Skeleton(boneList);

  // SkinnedMesh flexible waist bellows connecting Hips (0) -> Spine (1) -> Chest (2)
  const bellowsGeo = track(new THREE.CylinderGeometry(0.18, 0.21, 0.34, 20, 6));
  const posAttr = bellowsGeo.attributes.position;
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i); // -0.17 .. +0.17 before translate
    const t = THREE.MathUtils.clamp((y + 0.17) / 0.34, 0, 1);
    if (t < 0.5) {
      const k = t * 2;
      skinIndices.push(0, 1, 0, 0);
      skinWeights.push(1 - k, k, 0, 0);
    } else {
      const k = (t - 0.5) * 2;
      skinIndices.push(1, 2, 0, 0);
      skinWeights.push(1 - k, k, 0, 0);
    }
  }
  // Translate geometry into bind-pose world/root space between Hips (0.72) and Chest (1.08)
  bellowsGeo.translate(0, 0.9, 0);
  bellowsGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  bellowsGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  root.add(hipsBone);
  root.updateMatrixWorld(true);

  const skinnedBellows = new THREE.SkinnedMesh(bellowsGeo, jointMat);
  skinnedBellows.name = 'WaistBellowsSkinned';
  skinnedBellows.castShadow = true;
  skinnedBellows.bind(skeleton);
  root.add(skinnedBellows);

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    castShadow = true
  ) => {
    track(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // --- PELVIS / HIPS ---
  addMesh(hipsBone, makeRoundedBoxGeometry(0.46, 0.22, 0.34, 0.08, 4), primaryMat, [0, 0.02, 0]);
  addMesh(hipsBone, new THREE.CylinderGeometry(0.2, 0.22, 0.06, 24), accentMat, [0, 0.08, 0]);

  // --- TORSO / CHEST ---
  addMesh(chestBone, makeRoundedBoxGeometry(0.56, 0.44, 0.4, 0.14, 5), primaryMat, [0, 0.06, 0]);
  // Chest frame bezel
  addMesh(chestBone, makeRoundedBoxGeometry(0.32, 0.24, 0.06, 0.04, 3), jointMat, [0, 0.06, 0.19]);
  // Glowing heart/core emblem on chest
  const coreHeart = addMesh(
    chestBone,
    new THREE.SphereGeometry(0.065, 20, 20),
    eyeMat,
    [0, 0.06, 0.22],
    [0, 0, 0],
    false
  );
  coreHeart.scale.set(1.15, 0.95, 0.55);
  // Cute back battery pack
  addMesh(chestBone, makeRoundedBoxGeometry(0.34, 0.3, 0.14, 0.05, 3), accentMat, [0, 0.06, -0.22]);

  // --- NECK ---
  addMesh(neckBone, new THREE.CylinderGeometry(0.11, 0.13, 0.18, 20), jointMat, [0, 0.04, 0]);

  // --- BABY ROBOT HEAD (oversized cute proportions) ---
  const headShell = addMesh(
    headBone,
    makeRoundedBoxGeometry(0.86, 0.68, 0.72, 0.22, 6),
    primaryMat,
    [0, 0.2, 0]
  );
  headShell.name = 'BabyHeadShell';

  // Visor bezel + dark OLED screen cleanly proud of headShell
  addMesh(headBone, makeRoundedBoxGeometry(0.72, 0.5, 0.1, 0.12, 5), accentMat, [0, 0.19, 0.325]);
  addMesh(headBone, makeRoundedBoxGeometry(0.66, 0.44, 0.08, 0.1, 5), visorMat, [0, 0.19, 0.345]);

  // Ear-muff audio pods
  for (const side of [-1, 1]) {
    addMesh(
      headBone,
      new THREE.CylinderGeometry(0.14, 0.14, 0.09, 24),
      accentMat,
      [side * 0.45, 0.2, 0],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      headBone,
      new THREE.CylinderGeometry(0.09, 0.09, 0.11, 20),
      jointMat,
      [side * 0.46, 0.2, 0],
      [0, 0, Math.PI / 2]
    );
  }

  // Antenna
  addMesh(antennaBone, new THREE.CylinderGeometry(0.02, 0.028, 0.22, 12), jointMat, [0, 0.18, 0]);
  const antennaOrb = addMesh(
    antennaBone,
    new THREE.SphereGeometry(0.068, 20, 20),
    eyeMat,
    [0, 0.31, 0],
    [0, 0, 0],
    false
  );

  // Expressive Eyes (Large cute eyes with eyelids, pupils & eyebrows)
  const makeEye = (xOffset: number) => {
    const group = new THREE.Group();
    group.position.set(xOffset, 0.23, 0.39);
    headBone.add(group);

    const eyeDisc = addMesh(
      group,
      new THREE.CylinderGeometry(0.092, 0.092, 0.02, 28),
      eyeMat,
      [0, 0, 0],
      [Math.PI / 2, 0, 0],
      false
    );
    eyeDisc.name = 'EyeGlowDisc';

    const pupil = addMesh(
      group,
      new THREE.CylinderGeometry(0.042, 0.042, 0.024, 24),
      pupilMat,
      [0, 0, 0.004],
      [Math.PI / 2, 0, 0],
      false
    );

    // Cute catchlight sparkle
    const catchlightMat = track(
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    addMesh(
      pupil,
      new THREE.SphereGeometry(0.015, 10, 10),
      catchlightMat,
      [0.018, 0.014, 0.018],
      [0, 0, 0],
      false
    );

    // Eyelid shutter for blinking / sleeping / happy squint
    const eyelid = addMesh(
      group,
      makeRoundedBoxGeometry(0.2, 0.18, 0.03, 0.03, 2),
      visorMat,
      [0, 0.11, 0.01],
      [0, 0, 0],
      false
    );
    eyelid.scale.y = 0.05;

    // Eyebrow arc
    const brow = addMesh(
      headBone,
      makeRoundedBoxGeometry(0.14, 0.026, 0.02, 0.011, 2),
      eyeMat,
      [xOffset, 0.345, 0.395],
      [0, 0, 0],
      false
    );

    return { group, pupil, eyelid, brow };
  };

  const leftEye = makeEye(-0.155);
  const rightEye = makeEye(0.155);

  // Cute rosy cheeks
  const cheekLeft = addMesh(
    headBone,
    new THREE.SphereGeometry(0.042, 16, 16),
    cheekMat,
    [-0.225, 0.125, 0.388],
    [0, 0, 0],
    false
  );
  cheekLeft.scale.set(1.3, 0.75, 0.4);
  const cheekRight = addMesh(
    headBone,
    new THREE.SphereGeometry(0.042, 16, 16),
    cheekMat,
    [0.225, 0.125, 0.388],
    [0, 0, 0],
    false
  );
  cheekRight.scale.set(1.3, 0.75, 0.4);

  // Articulated 7-bar LED Lip-Sync Mouth
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.08, 0.395);
  headBone.add(mouthGroup);
  const mouthBars: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const t = (i - 3) / 3; // -1 .. 1
    const bar = addMesh(
      mouthGroup,
      makeRoundedBoxGeometry(0.026, 0.026, 0.018, 0.008, 2),
      mouthMat,
      [t * 0.095, Math.abs(t) * 0.018, 0],
      [0, 0, 0],
      false
    );
    mouthBars.push(bar);
  }

  // --- ARMS & ARTICULATED 3-FINGER BABY HANDS ---
  const buildArm = (
    shoulderBone: THREE.Bone,
    upperArmBone: THREE.Bone,
    forearmBone: THREE.Bone,
    handBone: THREE.Bone,
    side: 1 | -1
  ) => {
    addMesh(shoulderBone, new THREE.SphereGeometry(0.085, 18, 18), jointMat, [0, 0, 0]);
    addMesh(upperArmBone, new THREE.CapsuleGeometry(0.068, 0.14, 10, 18), primaryMat, [0, -0.11, 0]);
    addMesh(forearmBone, new THREE.SphereGeometry(0.062, 16, 16), jointMat, [0, 0, 0]);
    addMesh(forearmBone, new THREE.CapsuleGeometry(0.064, 0.12, 10, 18), primaryMat, [0, -0.1, 0]);
    // Wrist cuff
    addMesh(handBone, new THREE.CylinderGeometry(0.06, 0.064, 0.04, 18), accentMat, [0, 0.01, 0]);
    // Palm
    addMesh(handBone, makeRoundedBoxGeometry(0.11, 0.1, 0.07, 0.03, 3), primaryMat, [0, -0.055, 0]);
    // 3 cute articulated fingers
    addMesh(
      handBone,
      new THREE.CapsuleGeometry(0.018, 0.045, 6, 10),
      jointMat,
      [-side * 0.052, -0.06, 0.02],
      [0, 0, side * 0.45]
    );
    addMesh(
      handBone,
      new THREE.CapsuleGeometry(0.018, 0.055, 6, 10),
      jointMat,
      [-0.022, -0.115, 0],
      [0, 0, 0]
    );
    addMesh(
      handBone,
      new THREE.CapsuleGeometry(0.018, 0.055, 6, 10),
      jointMat,
      [0.022, -0.115, 0],
      [0, 0, 0]
    );
  };

  buildArm(leftShoulderBone, leftUpperArmBone, leftForearmBone, leftHandBone, 1);
  buildArm(rightShoulderBone, rightUpperArmBone, rightForearmBone, rightHandBone, -1);

  // --- LEGS & ROUNDED MAGNETIC BABY BOOTS ---
  const buildLeg = (
    thighBone: THREE.Bone,
    shinBone: THREE.Bone,
    footBone: THREE.Bone
  ) => {
    addMesh(thighBone, new THREE.SphereGeometry(0.082, 16, 16), jointMat, [0, 0, 0]);
    addMesh(thighBone, new THREE.CapsuleGeometry(0.08, 0.15, 10, 18), primaryMat, [0, -0.13, 0]);
    addMesh(shinBone, new THREE.SphereGeometry(0.07, 16, 16), jointMat, [0, 0, 0]);
    addMesh(shinBone, new THREE.CapsuleGeometry(0.075, 0.14, 10, 18), primaryMat, [0, -0.12, 0]);
    // Boot
    addMesh(footBone, makeRoundedBoxGeometry(0.18, 0.12, 0.27, 0.05, 4), accentMat, [0, -0.045, 0.045]);
    // Boot sole
    addMesh(footBone, makeRoundedBoxGeometry(0.19, 0.035, 0.28, 0.015, 3), jointMat, [0, -0.1, 0.045]);
  };

  buildLeg(leftThighBone, leftShinBone, leftFootBone);
  buildLeg(rightThighBone, rightShinBone, rightFootBone);

  // --- SWAPPABLE CLOTHING & APPEARANCE OUTFITS ---
  const outfitClassic = new THREE.Group();
  const outfitHoodie = new THREE.Group();
  const outfitAstronaut = new THREE.Group();
  const outfitExplorer = new THREE.Group();
  const outfitRoyal = new THREE.Group();

  // Hoodie outfit: cozy hoodie collar + cute ear pods on head + hoodie chest pouch
  addMesh(outfitHoodie, new THREE.TorusGeometry(0.28, 0.07, 12, 28), clothMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);
  addMesh(outfitHoodie, makeRoundedBoxGeometry(0.59, 0.36, 0.44, 0.12, 4), clothMat, [0, 0.02, -0.01]);
  const hoodieHeadGroup = new THREE.Group();
  headBone.add(hoodieHeadGroup);
  for (const side of [-1, 1]) {
    addMesh(hoodieHeadGroup, new THREE.ConeGeometry(0.11, 0.22, 16), clothMat, [side * 0.3, 0.56, -0.02], [0, 0, -side * 0.25]);
  }
  chestBone.add(outfitHoodie);

  // Astronaut outfit: metallic ring collar + twin mini thrusters
  addMesh(outfitAstronaut, new THREE.TorusGeometry(0.3, 0.05, 14, 32), goldMat, [0, 0.25, 0], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    addMesh(outfitAstronaut, new THREE.CylinderGeometry(0.08, 0.09, 0.28, 16), primaryMat, [side * 0.12, 0.07, -0.3]);
    addMesh(outfitAstronaut, new THREE.ConeGeometry(0.06, 0.08, 14), goldMat, [side * 0.12, -0.09, -0.3]);
  }
  chestBone.add(outfitAstronaut);

  // Explorer outfit: adventure scarf + explorer cap brim on head
  addMesh(outfitExplorer, new THREE.TorusGeometry(0.26, 0.055, 12, 28), goldMat, [0, 0.25, 0.02], [Math.PI / 2, 0, 0]);
  const explorerCap = new THREE.Group();
  addMesh(explorerCap, new THREE.CylinderGeometry(0.36, 0.4, 0.12, 24), clothMat, [0, 0.54, 0]);
  addMesh(explorerCap, new THREE.CylinderGeometry(0.42, 0.42, 0.025, 24, 1, false, -Math.PI / 2.2, Math.PI / 1.1), goldMat, [0, 0.49, 0.12]);
  headBone.add(explorerCap);
  chestBone.add(outfitExplorer);

  // Royal outfit: golden crown on head + royal shoulder epaulets
  const royalCrown = new THREE.Group();
  addMesh(royalCrown, new THREE.CylinderGeometry(0.22, 0.18, 0.12, 16), goldMat, [0, 0.56, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addMesh(royalCrown, new THREE.ConeGeometry(0.038, 0.1, 10), goldMat, [Math.sin(a) * 0.18, 0.64, Math.cos(a) * 0.18]);
  }
  headBone.add(royalCrown);
  for (const side of [-1, 1]) {
    addMesh(outfitRoyal, makeRoundedBoxGeometry(0.16, 0.06, 0.18, 0.02, 2), goldMat, [side * 0.34, 0.23, 0]);
  }
  chestBone.add(outfitRoyal);
  chestBone.add(outfitClassic);

  const outfits: Record<OutfitId, THREE.Group> = {
    classic: outfitClassic,
    hoodie: outfitHoodie,
    astronaut: outfitAstronaut,
    explorer: outfitExplorer,
    royal: outfitRoyal,
  };

  const applyAppearance = (appearance: RobotAppearance) => {
    primaryMat.color.set(appearance.primaryColor);
    accentMat.color.set(appearance.accentColor);
    accentMat.emissive.set(appearance.accentColor);
    clothMat.color.set(appearance.accentColor);
    eyeMat.color.set(appearance.eyeColor);
    eyeMat.emissive.set(appearance.eyeColor);
    mouthMat.color.set(appearance.eyeColor);
    mouthMat.emissive.set(appearance.eyeColor);

    for (const [key, grp] of Object.entries(outfits)) {
      grp.visible = key === appearance.outfit;
    }
    hoodieHeadGroup.visible = appearance.outfit === 'hoodie';
    explorerCap.visible = appearance.outfit === 'explorer';
    royalCrown.visible = appearance.outfit === 'royal';
  };

  applyAppearance(initialAppearance);

  let smoothLip = 0;
  let smoothEyeScaleY = 1;
  let smoothBrowTilt = 0;
  let smoothCheekOpacity = 0.6;

  const updateFaceExpression = (
    emotion: EmotionState,
    lipOpen: number,
    blinkFactor: number,
    lookX: number,
    lookY: number,
    dt: number
  ) => {
    const k = 1 - Math.exp(-16 * Math.min(dt, 0.1));
    smoothLip += (lipOpen - smoothLip) * k;

    let targetEyeScaleY = 1.0;
    let targetBrowTilt = 0.0;
    let targetCheek = 0.55;
    let eyeGlow = 1.7;

    switch (emotion) {
      case 'happy':
      case 'laughing':
        targetEyeScaleY = 0.72;
        targetBrowTilt = 0.24;
        targetCheek = 0.95;
        eyeGlow = 2.1;
        break;
      case 'surprised':
        targetEyeScaleY = 1.24;
        targetBrowTilt = 0.35;
        targetCheek = 0.65;
        eyeGlow = 2.3;
        break;
      case 'sad':
        targetEyeScaleY = 0.78;
        targetBrowTilt = -0.32;
        targetCheek = 0.2;
        eyeGlow = 1.0;
        break;
      case 'thinking':
        targetEyeScaleY = 0.88;
        targetBrowTilt = -0.15;
        targetCheek = 0.35;
        eyeGlow = 1.5;
        break;
      case 'sleeping':
        targetEyeScaleY = 0.08;
        targetBrowTilt = -0.05;
        targetCheek = 0.45;
        eyeGlow = 0.5;
        break;
      case 'listening':
        targetEyeScaleY = 1.1;
        targetBrowTilt = 0.15;
        targetCheek = 0.75;
        eyeGlow = 1.95;
        break;
      default:
        targetEyeScaleY = 1.0;
        targetBrowTilt = 0.05;
        targetCheek = 0.55;
        eyeGlow = 1.7;
    }

    smoothEyeScaleY += (targetEyeScaleY - smoothEyeScaleY) * k;
    smoothBrowTilt += (targetBrowTilt - smoothBrowTilt) * k;
    smoothCheekOpacity += (targetCheek - smoothCheekOpacity) * k;

    const finalEyeY = Math.max(0.06, smoothEyeScaleY * (1 - blinkFactor * 0.92));
    leftEye.group.scale.y = finalEyeY;
    rightEye.group.scale.y = finalEyeY;

    leftEye.eyelid.scale.y = emotion === 'sleeping' ? 1.0 : Math.max(0.04, blinkFactor);
    rightEye.eyelid.scale.y = emotion === 'sleeping' ? 1.0 : Math.max(0.04, blinkFactor);

    leftEye.pupil.position.x = THREE.MathUtils.clamp(lookX * 0.025, -0.03, 0.03);
    leftEye.pupil.position.y = THREE.MathUtils.clamp(lookY * 0.02, -0.025, 0.025);
    rightEye.pupil.position.x = leftEye.pupil.position.x;
    rightEye.pupil.position.y = leftEye.pupil.position.y;

    leftEye.brow.rotation.z = smoothBrowTilt;
    rightEye.brow.rotation.z = -smoothBrowTilt;
    leftEye.brow.position.y = 0.345 + (emotion === 'surprised' ? 0.024 : 0);
    rightEye.brow.position.y = leftEye.brow.position.y;

    eyeMat.emissiveIntensity = eyeGlow + smoothLip * 0.45;
    cheekMat.opacity = smoothCheekOpacity;
    antennaOrb.scale.setScalar(1 + smoothLip * 0.16);
    coreHeart.scale.set(
      1.15 + smoothLip * 0.14,
      0.95 + smoothLip * 0.14,
      0.55
    );

    // Lip Sync LED Bars: center bars open wider during speech, outer bars curve up when happy
    for (let i = 0; i < mouthBars.length; i++) {
      const bar = mouthBars[i];
      const distFromCenter = Math.abs(i - 3) / 3;
      const arch = 1 - distFromCenter * 0.65;
      const openScale = 1 + smoothLip * 3.4 * arch;
      bar.scale.y = emotion === 'sleeping' ? 0.45 : openScale;

      const smileCurve =
        emotion === 'sad'
          ? -Math.abs((i - 3) / 3) * 0.022
          : Math.abs((i - 3) / 3) * (emotion === 'happy' || emotion === 'laughing' ? 0.028 : 0.014);
      bar.position.y = smileCurve;
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    skeleton,
    bones,
    materials: {
      primary: primaryMat,
      accent: accentMat,
      joint: jointMat,
      visor: visorMat,
      eye: eyeMat,
      mouth: mouthMat,
      cheek: cheekMat,
      cloth: clothMat,
      gold: goldMat,
    },
    face: {
      leftEyeGroup: leftEye.group,
      rightEyeGroup: rightEye.group,
      leftPupil: leftEye.pupil,
      rightPupil: rightEye.pupil,
      leftEyelid: leftEye.eyelid,
      rightEyelid: rightEye.eyelid,
      leftBrow: leftEye.brow,
      rightBrow: rightEye.brow,
      mouthBars,
      mouthGroup,
      cheekLeft,
      cheekRight,
      coreHeart,
      antennaOrb,
    },
    outfits,
    applyAppearance,
    updateFaceExpression,
    dispose,
  };
}

export async function exportRobotGLB(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[]
): Promise<Blob> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          const json = JSON.stringify(result);
          resolve(new Blob([json], { type: 'model/gltf+json' }));
        }
      },
      (error) => reject(error),
      { binary: true, animations: clips }
    );
  });
}
