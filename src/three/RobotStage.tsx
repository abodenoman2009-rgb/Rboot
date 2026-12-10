import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type {
  AnimationState,
  EmotionState,
  RobotAppearance,
  RobotStateMode,
} from '../shared/types';
import { computeAudioEnergy, computeCadenceLipSync, dampValue } from '../shared/lipSync';
import { createBabyRobotRig, exportRobotGLB, type RobotRig } from './robotRig';
import { createRobotAnimationClips } from './robotAnimations';

interface RobotStageProps {
  animation: AnimationState;
  emotion: EmotionState;
  robotMode: RobotStateMode;
  appearance: RobotAppearance;
  ecoMode: boolean;
  moveTarget: { x: number; z: number } | null;
  analyserNode: AnalyserNode | null;
  isSpeaking: boolean;
  onExportReady?: (exportFn: () => Promise<void>) => void;
}

const _tempVec = new THREE.Vector3();
const _tempMatrix = new THREE.Matrix4();
const _tempQuat = new THREE.Quaternion();
const _tempScale = new THREE.Vector3(1, 1, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 8, 18, 0.72)');
  grad.addColorStop(0.5, 'rgba(3, 8, 18, 0.35)');
  grad.addColorStop(1, 'rgba(3, 8, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStageGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#091121';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export const RobotStage: React.FC<RobotStageProps> = ({
  animation,
  emotion,
  robotMode,
  appearance,
  ecoMode,
  moveTarget,
  analyserNode,
  isSpeaking,
  onExportReady,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Store latest props in refs so the mounted WebGL loop never tears down on UI updates
  const propsRef = useRef({
    animation,
    emotion,
    robotMode,
    appearance,
    ecoMode,
    moveTarget,
    analyserNode,
    isSpeaking,
  });
  propsRef.current = {
    animation,
    emotion,
    robotMode,
    appearance,
    ecoMode,
    moveTarget,
    analyserNode,
    isSpeaking,
  };

  const rigRef = useRef<RobotRig | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<AnimationState, THREE.AnimationAction> | null>(null);
  const activeAnimRef = useRef<AnimationState>('idle');
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const particlesRef = useRef<THREE.InstancedMesh | null>(null);

  // Sync appearance live without rebuilding scene
  useEffect(() => {
    if (rigRef.current) {
      rigRef.current.applyAppearance(appearance);
    }
  }, [appearance]);

  // Sync pixel ratio & particles when Eco Mode toggles
  useEffect(() => {
    const renderer = rendererRef.current;
    if (renderer) {
      const isSw = detectSoftwareWebGL();
      renderer.setPixelRatio(
        isSw || ecoMode ? 1 : Math.min(window.devicePixelRatio, 2)
      );
    }
    if (particlesRef.current) {
      particlesRef.current.visible = !ecoMode;
    }
  }, [ecoMode]);

  // Smooth crossfade whenever animation state changes
  useEffect(() => {
    const actions = actionsRef.current;
    if (!actions) return;
    const prevName = activeAnimRef.current;
    if (prevName === animation) return;

    const prevAction = actions[prevName];
    const nextAction = actions[animation];
    if (nextAction && prevAction && nextAction !== prevAction) {
      nextAction.reset();
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      prevAction.crossFadeTo(nextAction, 0.35, true);
      activeAnimRef.current = animation;
    }
  }, [animation]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL unavailable on this browser.');
      return;
    }
    rendererRef.current = renderer;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl || propsRef.current.ecoMode
        ? 1
        : Math.min(window.devicePixelRatio, 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D viewport context paused. Restoring...');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b14');
    scene.fog = new THREE.FogExp2('#070b14', 0.065);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(0, 1.46, 4.45);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.96, 0);
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.update();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.2);
    keyLight.position.set(3.2, 5.5, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      const d = 3.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.35);
    rimLight.position.set(-3.5, 3.2, -3.5);
    scene.add(rimLight);

    let studioSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      studioSoftbox = new THREE.RectAreaLight('#e0f2fe', 3.2, 3.2, 2.0);
      studioSoftbox.position.set(-2.4, 2.5, 2.8);
      studioSoftbox.lookAt(0, 0.9, 0);
      scene.add(studioSoftbox);
    }

    // Studio Floor + Holographic Pedestal Rings (Y offset >= 0.02, zero Z-fighting)
    const floorTex = createStageGridTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.CircleGeometry(14, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: floorTex,
      roughness: 0.72,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.04;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const stageBaseGeo = new THREE.CylinderGeometry(1.55, 1.72, 0.04, 48);
    const stageBaseMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.78,
    });
    const stageBase = new THREE.Mesh(stageBaseGeo, stageBaseMat);
    stageBase.position.y = -0.02;
    stageBase.receiveShadow = !isSoftwareGl;
    scene.add(stageBase);

    const ringGeo = new THREE.RingGeometry(1.42, 1.48, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const stageRing = new THREE.Mesh(ringGeo, ringMat);
    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.005;
    scene.add(stageRing);

    const innerRingGeo = new THREE.RingGeometry(0.95, 0.985, 64);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.008;
    scene.add(innerRing);

    // Floating holographic ambient light motes (InstancedMesh)
    const particleCount = 36;
    const moteGeo = new THREE.OctahedronGeometry(0.022, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
    });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, particleCount);
    motes.frustumCulled = false;
    motes.visible = !propsRef.current.ecoMode;
    const moteSeeds = Array.from({ length: particleCount }, (_, i) => ({
      angle: (i / particleCount) * Math.PI * 2,
      radius: 1.4 + (i % 5) * 0.42,
      baseY: 0.3 + (i % 7) * 0.32,
      speed: 0.25 + (i % 4) * 0.12,
    }));
    scene.add(motes);
    particlesRef.current = motes;

    // Build Articulated Baby Robot Rig & Contact Shadow
    const rig = createBabyRobotRig(propsRef.current.appearance);
    rigRef.current = rig;
    scene.add(rig.root);

    const shadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.CircleGeometry(0.55, 32);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.012;
    scene.add(contactShadow);

    // Animation Mixer & 15 Skeletal Clips
    const clips = createRobotAnimationClips();
    const mixer = new THREE.AnimationMixer(rig.root);
    mixerRef.current = mixer;
    const actions = {} as Record<AnimationState, THREE.AnimationAction>;
    for (const [key, clip] of Object.entries(clips) as [AnimationState, THREE.AnimationClip][]) {
      const action = mixer.clipAction(clip);
      action.loop = THREE.LoopRepeat;
      actions[key] = action;
    }
    actionsRef.current = actions;
    const initialAnim = propsRef.current.animation;
    activeAnimRef.current = initialAnim;
    actions[initialAnim].play();

    if (onExportReady) {
      onExportReady(async () => {
        const blob = await exportRobotGLB(rig.root, Object.values(clips));
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'robo-baby-ai.glb';
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for clean container resizing
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Scratch buffers outside render loop (Zero GC)
    const freqData = new Uint8Array(64);
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let blinkTimer = 2.4;
    let blinkAmount = 0;
    let pointerX = 0;
    let pointerY = 0;
    let frameId = 0;
    let disposed = false;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.08);
      elapsedTotal += dt;

      const {
        animation: currAnim,
        emotion: currEmotion,
        robotMode: currMode,
        ecoMode: currEco,
        moveTarget: currTarget,
        analyserNode: currAnalyser,
        isSpeaking: currSpeaking,
      } = propsRef.current;

      // Update skeletal animations
      mixer.update(dt);

      // Update stage movement for walking / running / come-here commands
      const targetX = currTarget ? currTarget.x : 0;
      const targetZ = currTarget ? currTarget.z : 0;
      const moveLambda = currAnim === 'running' ? 3.5 : 2.2;
      const prevX = rig.root.position.x;
      const prevZ = rig.root.position.z;
      rig.root.position.x = dampValue(prevX, targetX, moveLambda, dt);
      rig.root.position.z = dampValue(prevZ, targetZ, moveLambda, dt);

      const dx = targetX - prevX;
      const dz = targetZ - prevZ;
      const dist = Math.hypot(dx, dz);
      const targetYaw = dist > 0.06 ? Math.atan2(dx, dz) : 0;
      // Shortest angular interpolation
      let yawDiff = targetYaw - rig.root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      rig.root.rotation.y += yawDiff * (1 - Math.exp(-6 * dt));

      contactShadow.position.x = rig.root.position.x;
      contactShadow.position.z = rig.root.position.z;

      // Real-time audio Lip Sync
      let lipOpen = 0;
      if (currSpeaking) {
        if (currAnalyser) {
          currAnalyser.getByteFrequencyData(freqData);
          const audioEnergy = computeAudioEnergy(freqData);
          lipOpen = Math.max(audioEnergy, computeCadenceLipSync(elapsedTotal, true) * 0.4);
        } else {
          lipOpen = computeCadenceLipSync(elapsedTotal, true);
        }
      }

      // Natural blinking
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkAmount = 1;
        blinkTimer = 2.6 + (elapsedTotal % 2.1);
      } else {
        blinkAmount = Math.max(0, blinkAmount - dt * 6.5);
      }

      rig.updateFaceExpression(
        currEmotion,
        lipOpen,
        blinkAmount,
        pointerX,
        pointerY,
        dt
      );

      // Stage ring color reflects robot state mode (listening, thinking, talking, searching, idle)
      if (currMode === 'listening') {
        ringMat.color.set('#10b981');
        ringMat.opacity = 0.65 + Math.sin(elapsedTotal * 5) * 0.2;
      } else if (currMode === 'thinking' || currMode === 'searching') {
        ringMat.color.set('#f59e0b');
        ringMat.opacity = 0.65 + Math.sin(elapsedTotal * 7) * 0.2;
      } else if (currMode === 'talking') {
        ringMat.color.set('#38bdf8');
        ringMat.opacity = 0.6 + lipOpen * 0.35;
      } else {
        ringMat.color.set(propsRef.current.appearance.eyeColor);
        ringMat.opacity = 0.52;
      }

      // Animate floating ambient motes when not in Eco Mode
      if (!currEco) {
        for (let i = 0; i < particleCount; i++) {
          const s = moteSeeds[i];
          const angle = s.angle + elapsedTotal * s.speed * 0.35;
          _tempVec.set(
            Math.cos(angle) * s.radius,
            s.baseY + Math.sin(elapsedTotal * 1.4 + i) * 0.16,
            Math.sin(angle) * s.radius
          );
          _tempMatrix.compose(_tempVec, _tempQuat, _tempScale);
          motes.setMatrixAt(i, _tempMatrix);
        }
        motes.instanceMatrix.needsUpdate = true;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else if (currEco) {
        frameId = window.setTimeout(() => {
          if (!disposed) requestAnimationFrame(tick);
        }, 33);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      rig.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      floorTex.dispose();
      stageBaseGeo.dispose();
      stageBaseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      shadowTex.dispose();
      envTexture.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
    };
  }, [onExportReady]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        data-testid="robot-3d-canvas-mount"
        className="w-full h-full"
      />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070b14]/90 text-slate-200 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6">
            <p className="text-base font-semibold">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
};
