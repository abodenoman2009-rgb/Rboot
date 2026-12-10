import * as THREE from 'three';
import type { AnimationState } from '../shared/types';

type EulerPose = [number, number, number];

function quatTrack(
  boneName: string,
  times: number[],
  eulers: EulerPose[]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posTrack(
  boneName: string,
  times: number[],
  positions: [number, number, number][]
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

const BASE_HIP_Y = 0.72;

export function createRobotAnimationClips(): Record<AnimationState, THREE.AnimationClip> {
  // 1. IDLE (gentle breathing & curious head sway)
  const idle = new THREE.AnimationClip('idle', 3.2, [
    posTrack('Hips', [0, 1.6, 3.2], [
      [0, BASE_HIP_Y, 0],
      [0, BASE_HIP_Y + 0.018, 0],
      [0, BASE_HIP_Y, 0],
    ]),
    quatTrack('Hips', [0, 1.6, 3.2], [[0, 0, 0], [0, 0.04, 0], [0, 0, 0]]),
    quatTrack('Chest', [0, 1.6, 3.2], [[0, 0, 0], [0.03, 0, 0.02], [0, 0, 0]]),
    quatTrack('Head', [0, 0.8, 1.6, 2.4, 3.2], [
      [0.02, 0, 0],
      [0, 0.09, 0.06],
      [-0.02, 0, 0],
      [0, -0.09, -0.06],
      [0.02, 0, 0],
    ]),
    quatTrack('Antenna', [0, 1.6, 3.2], [[0, 0, 0.06], [0, 0, -0.08], [0, 0, 0.06]]),
    quatTrack('LeftUpperArm', [0, 1.6, 3.2], [[0, 0, -0.18], [0.06, 0, -0.24], [0, 0, -0.18]]),
    quatTrack('RightUpperArm', [0, 1.6, 3.2], [[0, 0, 0.18], [0.06, 0, 0.24], [0, 0, 0.18]]),
    quatTrack('LeftForearm', [0, 1.6, 3.2], [[-0.25, 0, 0], [-0.32, 0, 0], [-0.25, 0, 0]]),
    quatTrack('RightForearm', [0, 1.6, 3.2], [[-0.25, 0, 0], [-0.32, 0, 0], [-0.25, 0, 0]]),
    quatTrack('LeftThigh', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('RightThigh', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('LeftShin', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('RightShin', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 2. WALKING (bouncy toddler robot walk cycle)
  const walking = new THREE.AnimationClip('walking', 0.9, [
    posTrack('Hips', [0, 0.225, 0.45, 0.675, 0.9], [
      [0, BASE_HIP_Y, 0],
      [0, BASE_HIP_Y + 0.045, 0],
      [0, BASE_HIP_Y, 0],
      [0, BASE_HIP_Y + 0.045, 0],
      [0, BASE_HIP_Y, 0],
    ]),
    quatTrack('Hips', [0, 0.225, 0.45, 0.675, 0.9], [
      [0.05, 0.12, 0.04],
      [0.03, 0, 0],
      [0.05, -0.12, -0.04],
      [0.03, 0, 0],
      [0.05, 0.12, 0.04],
    ]),
    quatTrack('Head', [0, 0.225, 0.45, 0.675, 0.9], [
      [-0.04, -0.08, -0.04],
      [0.02, 0, 0],
      [-0.04, 0.08, 0.04],
      [0.02, 0, 0],
      [-0.04, -0.08, -0.04],
    ]),
    quatTrack('LeftThigh', [0, 0.225, 0.45, 0.675, 0.9], [
      [-0.55, 0, 0],
      [0, 0, 0],
      [0.52, 0, 0],
      [0.1, 0, 0],
      [-0.55, 0, 0],
    ]),
    quatTrack('LeftShin', [0, 0.225, 0.45, 0.675, 0.9], [
      [0.12, 0, 0],
      [0.45, 0, 0],
      [0.18, 0, 0],
      [0.65, 0, 0],
      [0.12, 0, 0],
    ]),
    quatTrack('RightThigh', [0, 0.225, 0.45, 0.675, 0.9], [
      [0.52, 0, 0],
      [0.1, 0, 0],
      [-0.55, 0, 0],
      [0, 0, 0],
      [0.52, 0, 0],
    ]),
    quatTrack('RightShin', [0, 0.225, 0.45, 0.675, 0.9], [
      [0.18, 0, 0],
      [0.65, 0, 0],
      [0.12, 0, 0],
      [0.45, 0, 0],
      [0.18, 0, 0],
    ]),
    quatTrack('LeftUpperArm', [0, 0.45, 0.9], [
      [0.55, 0, -0.18],
      [-0.5, 0, -0.18],
      [0.55, 0, -0.18],
    ]),
    quatTrack('RightUpperArm', [0, 0.45, 0.9], [
      [-0.5, 0, 0.18],
      [0.55, 0, 0.18],
      [-0.5, 0, 0.18],
    ]),
    quatTrack('LeftForearm', [0, 0.9], [[-0.4, 0, 0], [-0.4, 0, 0]]),
    quatTrack('RightForearm', [0, 0.9], [[-0.4, 0, 0], [-0.4, 0, 0]]),
  ]);

  // 3. RUNNING (forward lean, fast energetic stride)
  const running = new THREE.AnimationClip('running', 0.52, [
    posTrack('Hips', [0, 0.13, 0.26, 0.39, 0.52], [
      [0, BASE_HIP_Y + 0.02, 0],
      [0, BASE_HIP_Y + 0.11, 0],
      [0, BASE_HIP_Y + 0.02, 0],
      [0, BASE_HIP_Y + 0.11, 0],
      [0, BASE_HIP_Y + 0.02, 0],
    ]),
    quatTrack('Spine', [0, 0.52], [[0.22, 0, 0], [0.22, 0, 0]]),
    quatTrack('Head', [0, 0.26, 0.52], [[-0.18, 0, 0], [-0.14, 0, 0], [-0.18, 0, 0]]),
    quatTrack('LeftThigh', [0, 0.26, 0.52], [[-0.9, 0, 0], [0.85, 0, 0], [-0.9, 0, 0]]),
    quatTrack('LeftShin', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.2, 0, 0],
      [1.1, 0, 0],
      [0.5, 0, 0],
      [1.2, 0, 0],
      [0.2, 0, 0],
    ]),
    quatTrack('RightThigh', [0, 0.26, 0.52], [[0.85, 0, 0], [-0.9, 0, 0], [0.85, 0, 0]]),
    quatTrack('RightShin', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.5, 0, 0],
      [1.2, 0, 0],
      [0.2, 0, 0],
      [1.1, 0, 0],
      [0.5, 0, 0],
    ]),
    quatTrack('LeftUpperArm', [0, 0.26, 0.52], [[0.95, 0, -0.22], [-0.9, 0, -0.22], [0.95, 0, -0.22]]),
    quatTrack('RightUpperArm', [0, 0.26, 0.52], [[-0.9, 0, 0.22], [0.95, 0, 0.22], [-0.9, 0, 0.22]]),
    quatTrack('LeftForearm', [0, 0.52], [[-1.15, 0, 0], [-1.15, 0, 0]]),
    quatTrack('RightForearm', [0, 0.52], [[-1.15, 0, 0], [-1.15, 0, 0]]),
  ]);

  // 4. SITTING (seated comfortably on stage with gentle leg kick & breathing)
  const sitting = new THREE.AnimationClip('sitting', 2.6, [
    posTrack('Hips', [0, 1.3, 2.6], [
      [0, 0.22, -0.05],
      [0, 0.235, -0.05],
      [0, 0.22, -0.05],
    ]),
    quatTrack('Spine', [0, 1.3, 2.6], [[-0.08, 0, 0], [-0.04, 0, 0], [-0.08, 0, 0]]),
    quatTrack('Head', [0, 1.3, 2.6], [[0.06, 0.08, 0.04], [0.04, -0.08, -0.04], [0.06, 0.08, 0.04]]),
    quatTrack('LeftThigh', [0, 2.6], [[-1.42, -0.12, 0], [-1.42, -0.12, 0]]),
    quatTrack('RightThigh', [0, 2.6], [[-1.42, 0.12, 0], [-1.42, 0.12, 0]]),
    quatTrack('LeftShin', [0, 1.3, 2.6], [[0.25, 0, 0], [0.08, 0, 0], [0.25, 0, 0]]),
    quatTrack('RightShin', [0, 1.3, 2.6], [[0.08, 0, 0], [0.25, 0, 0], [0.08, 0, 0]]),
    quatTrack('LeftUpperArm', [0, 1.3, 2.6], [[-0.2, 0, -0.25], [-0.25, 0, -0.28], [-0.2, 0, -0.25]]),
    quatTrack('RightUpperArm', [0, 1.3, 2.6], [[-0.2, 0, 0.25], [-0.25, 0, 0.28], [-0.2, 0, 0.25]]),
    quatTrack('LeftForearm', [0, 2.6], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    quatTrack('RightForearm', [0, 2.6], [[-0.55, 0, 0], [-0.55, 0, 0]]),
  ]);

  // 5. STANDING (poised upright ready stance)
  const standing = new THREE.AnimationClip('standing', 2.4, [
    posTrack('Hips', [0, 1.2, 2.4], [
      [0, BASE_HIP_Y + 0.02, 0],
      [0, BASE_HIP_Y + 0.032, 0],
      [0, BASE_HIP_Y + 0.02, 0],
    ]),
    quatTrack('Spine', [0, 2.4], [[-0.03, 0, 0], [-0.03, 0, 0]]),
    quatTrack('Head', [0, 1.2, 2.4], [[0, 0, 0], [-0.03, 0, 0], [0, 0, 0]]),
    quatTrack('LeftUpperArm', [0, 2.4], [[0, 0, -0.12], [0, 0, -0.12]]),
    quatTrack('RightUpperArm', [0, 2.4], [[0, 0, 0.12], [0, 0, 0.12]]),
    quatTrack('LeftForearm', [0, 2.4], [[-0.15, 0, 0], [-0.15, 0, 0]]),
    quatTrack('RightForearm', [0, 2.4], [[-0.15, 0, 0], [-0.15, 0, 0]]),
    quatTrack('LeftThigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('RightThigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('LeftShin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('RightShin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 6. DANCING (joyful rhythmic groove & raised arms)
  const dancing = new THREE.AnimationClip('dancing', 1.2, [
    posTrack('Hips', [0, 0.3, 0.6, 0.9, 1.2], [
      [0, BASE_HIP_Y - 0.03, 0],
      [0.06, BASE_HIP_Y + 0.07, 0],
      [0, BASE_HIP_Y - 0.03, 0],
      [-0.06, BASE_HIP_Y + 0.07, 0],
      [0, BASE_HIP_Y - 0.03, 0],
    ]),
    quatTrack('Hips', [0, 0.3, 0.6, 0.9, 1.2], [
      [0, -0.25, -0.1],
      [0, 0.25, 0.12],
      [0, -0.25, -0.1],
      [0, 0.25, 0.12],
      [0, -0.25, -0.1],
    ]),
    quatTrack('Head', [0, 0.3, 0.6, 0.9, 1.2], [
      [0.05, 0.12, 0.15],
      [-0.05, -0.12, -0.15],
      [0.05, 0.12, 0.15],
      [-0.05, -0.12, -0.15],
      [0.05, 0.12, 0.15],
    ]),
    quatTrack('LeftUpperArm', [0, 0.6, 1.2], [
      [-0.3, 0, -2.1],
      [-0.2, 0, -0.9],
      [-0.3, 0, -2.1],
    ]),
    quatTrack('RightUpperArm', [0, 0.6, 1.2], [
      [-0.2, 0, 0.9],
      [-0.3, 0, 2.1],
      [-0.2, 0, 0.9],
    ]),
    quatTrack('LeftForearm', [0, 0.6, 1.2], [[-0.9, 0, 0], [-0.4, 0, 0], [-0.9, 0, 0]]),
    quatTrack('RightForearm', [0, 0.6, 1.2], [[-0.4, 0, 0], [-0.9, 0, 0], [-0.4, 0, 0]]),
    quatTrack('LeftThigh', [0, 0.3, 0.6, 0.9, 1.2], [
      [-0.22, 0, 0],
      [-0.05, 0, 0],
      [-0.22, 0, 0],
      [-0.05, 0, 0],
      [-0.22, 0, 0],
    ]),
    quatTrack('RightThigh', [0, 0.3, 0.6, 0.9, 1.2], [
      [-0.05, 0, 0],
      [-0.22, 0, 0],
      [-0.05, 0, 0],
      [-0.22, 0, 0],
      [-0.05, 0, 0],
    ]),
  ]);

  // 7. WAVING (friendly wave with right hand raised)
  const waving = new THREE.AnimationClip('waving', 1.1, [
    posTrack('Hips', [0, 0.55, 1.1], [
      [0, BASE_HIP_Y, 0],
      [0, BASE_HIP_Y + 0.03, 0],
      [0, BASE_HIP_Y, 0],
    ]),
    quatTrack('Head', [0, 0.55, 1.1], [[0, 0.08, -0.14], [0, -0.05, -0.1], [0, 0.08, -0.14]]),
    quatTrack('RightUpperArm', [0, 0.55, 1.1], [[-0.2, 0, 2.35], [-0.2, 0, 2.15], [-0.2, 0, 2.35]]),
    quatTrack('RightForearm', [0, 0.275, 0.55, 0.825, 1.1], [
      [0, 0, -0.45],
      [0, 0, 0.45],
      [0, 0, -0.45],
      [0, 0, 0.45],
      [0, 0, -0.45],
    ]),
    quatTrack('LeftUpperArm', [0, 1.1], [[0, 0, -0.25], [0, 0, -0.25]]),
    quatTrack('LeftForearm', [0, 1.1], [[-0.35, 0, 0], [-0.35, 0, 0]]),
  ]);

  // 8. LAUGHING (head thrown back, belly shake, joyful hands)
  const laughing = new THREE.AnimationClip('laughing', 0.65, [
    posTrack('Hips', [0, 0.16, 0.32, 0.48, 0.65], [
      [0, BASE_HIP_Y - 0.03, 0],
      [0, BASE_HIP_Y + 0.03, 0],
      [0, BASE_HIP_Y - 0.03, 0],
      [0, BASE_HIP_Y + 0.03, 0],
      [0, BASE_HIP_Y - 0.03, 0],
    ]),
    quatTrack('Spine', [0, 0.32, 0.65], [[-0.18, 0, 0], [-0.08, 0, 0], [-0.18, 0, 0]]),
    quatTrack('Head', [0, 0.16, 0.32, 0.48, 0.65], [
      [-0.25, 0, 0.06],
      [-0.14, 0, -0.06],
      [-0.25, 0, 0.06],
      [-0.14, 0, -0.06],
      [-0.25, 0, 0.06],
    ]),
    quatTrack('LeftUpperArm', [0, 0.32, 0.65], [[-0.5, 0, -0.8], [-0.7, 0, -0.5], [-0.5, 0, -0.8]]),
    quatTrack('RightUpperArm', [0, 0.32, 0.65], [[-0.5, 0, 0.8], [-0.7, 0, 0.5], [-0.5, 0, 0.8]]),
    quatTrack('LeftForearm', [0, 0.65], [[-1.2, 0, 0], [-1.2, 0, 0]]),
    quatTrack('RightForearm', [0, 0.65], [[-1.2, 0, 0], [-1.2, 0, 0]]),
  ]);

  // 9. THINKING (hand near chin, tilted head, slow contemplative nod)
  const thinking = new THREE.AnimationClip('thinking', 2.4, [
    posTrack('Hips', [0, 1.2, 2.4], [[0, BASE_HIP_Y, 0], [0, BASE_HIP_Y + 0.012, 0], [0, BASE_HIP_Y, 0]]),
    quatTrack('Head', [0, 1.2, 2.4], [[0.08, 0.18, 0.18], [0.14, 0.24, 0.22], [0.08, 0.18, 0.18]]),
    quatTrack('RightUpperArm', [0, 2.4], [[-0.85, 0.25, 0.35], [-0.85, 0.25, 0.35]]),
    quatTrack('RightForearm', [0, 1.2, 2.4], [[-1.65, 0, -0.3], [-1.75, 0, -0.35], [-1.65, 0, -0.3]]),
    quatTrack('LeftUpperArm', [0, 2.4], [[0.1, 0, -0.45], [0.1, 0, -0.45]]),
    quatTrack('LeftForearm', [0, 2.4], [[-0.85, 0, 0.3], [-0.85, 0, 0.3]]),
    quatTrack('Antenna', [0, 1.2, 2.4], [[0.15, 0, 0.1], [-0.1, 0, -0.1], [0.15, 0, 0.1]]),
  ]);

  // 10. LISTENING (leaning slightly forward, attentive head cock)
  const listening = new THREE.AnimationClip('listening', 1.8, [
    posTrack('Hips', [0, 0.9, 1.8], [[0, BASE_HIP_Y, 0], [0, BASE_HIP_Y + 0.015, 0], [0, BASE_HIP_Y, 0]]),
    quatTrack('Spine', [0, 1.8], [[0.09, 0, 0], [0.09, 0, 0]]),
    quatTrack('Head', [0, 0.9, 1.8], [[0.05, 0.08, 0.18], [0.08, 0.12, 0.22], [0.05, 0.08, 0.18]]),
    quatTrack('Antenna', [0, 0.9, 1.8], [[0.1, 0, 0.08], [0.15, 0, -0.08], [0.1, 0, 0.08]]),
    quatTrack('LeftUpperArm', [0, 1.8], [[-0.15, 0, -0.28], [-0.15, 0, -0.28]]),
    quatTrack('RightUpperArm', [0, 1.8], [[-0.15, 0, 0.28], [-0.15, 0, 0.28]]),
    quatTrack('LeftForearm', [0, 1.8], [[-0.5, 0, 0], [-0.5, 0, 0]]),
    quatTrack('RightForearm', [0, 1.8], [[-0.5, 0, 0], [-0.5, 0, 0]]),
  ]);

  // 11. TALKING (expressive animated conversational gestures)
  const talking = new THREE.AnimationClip('talking', 1.6, [
    posTrack('Hips', [0, 0.8, 1.6], [[0, BASE_HIP_Y, 0], [0, BASE_HIP_Y + 0.02, 0], [0, BASE_HIP_Y, 0]]),
    quatTrack('Head', [0, 0.4, 0.8, 1.2, 1.6], [
      [0.02, 0.06, 0.04],
      [-0.04, -0.05, -0.05],
      [0.04, 0.05, 0.06],
      [-0.02, -0.06, -0.03],
      [0.02, 0.06, 0.04],
    ]),
    quatTrack('LeftUpperArm', [0, 0.8, 1.6], [[-0.5, 0, -0.4], [-0.75, 0, -0.55], [-0.5, 0, -0.4]]),
    quatTrack('RightUpperArm', [0, 0.8, 1.6], [[-0.75, 0, 0.55], [-0.45, 0, 0.4], [-0.75, 0, 0.55]]),
    quatTrack('LeftForearm', [0, 0.8, 1.6], [[-0.85, 0, 0], [-1.15, 0, 0], [-0.85, 0, 0]]),
    quatTrack('RightForearm', [0, 0.8, 1.6], [[-1.15, 0, 0], [-0.85, 0, 0], [-1.15, 0, 0]]),
  ]);

  // 12. SLEEPING (seated/drooped slow breathing nap)
  const sleeping = new THREE.AnimationClip('sleeping', 3.4, [
    posTrack('Hips', [0, 1.7, 3.4], [
      [0, 0.22, -0.05],
      [0, 0.24, -0.05],
      [0, 0.22, -0.05],
    ]),
    quatTrack('Spine', [0, 1.7, 3.4], [[0.24, 0, 0], [0.28, 0, 0], [0.24, 0, 0]]),
    quatTrack('Head', [0, 1.7, 3.4], [[0.42, 0, 0.12], [0.48, 0, 0.14], [0.42, 0, 0.12]]),
    quatTrack('LeftThigh', [0, 3.4], [[-1.4, -0.15, 0], [-1.4, -0.15, 0]]),
    quatTrack('RightThigh', [0, 3.4], [[-1.4, 0.15, 0], [-1.4, 0.15, 0]]),
    quatTrack('LeftShin', [0, 3.4], [[0.35, 0, 0], [0.35, 0, 0]]),
    quatTrack('RightShin', [0, 3.4], [[0.35, 0, 0], [0.35, 0, 0]]),
    quatTrack('LeftUpperArm', [0, 3.4], [[0.15, 0, -0.35], [0.15, 0, -0.35]]),
    quatTrack('RightUpperArm', [0, 3.4], [[0.15, 0, 0.35], [0.15, 0, 0.35]]),
    quatTrack('LeftForearm', [0, 3.4], [[-0.6, 0, 0], [-0.6, 0, 0]]),
    quatTrack('RightForearm', [0, 3.4], [[-0.6, 0, 0], [-0.6, 0, 0]]),
  ]);

  // 13. HAPPY (excited little hop & cheering arms)
  const happy = new THREE.AnimationClip('happy', 1.0, [
    posTrack('Hips', [0, 0.25, 0.5, 0.75, 1.0], [
      [0, BASE_HIP_Y - 0.04, 0],
      [0, BASE_HIP_Y + 0.14, 0],
      [0, BASE_HIP_Y - 0.02, 0],
      [0, BASE_HIP_Y + 0.14, 0],
      [0, BASE_HIP_Y - 0.04, 0],
    ]),
    quatTrack('Head', [0, 0.5, 1.0], [[-0.1, 0, 0.12], [-0.1, 0, -0.12], [-0.1, 0, 0.12]]),
    quatTrack('LeftUpperArm', [0, 0.5, 1.0], [[0, 0, -2.3], [0, 0, -1.9], [0, 0, -2.3]]),
    quatTrack('RightUpperArm', [0, 0.5, 1.0], [[0, 0, 2.3], [0, 0, 1.9], [0, 0, 2.3]]),
    quatTrack('LeftForearm', [0, 1.0], [[-0.35, 0, 0], [-0.35, 0, 0]]),
    quatTrack('RightForearm', [0, 1.0], [[-0.35, 0, 0], [-0.35, 0, 0]]),
  ]);

  // 14. SAD (drooped shoulders & lowered head)
  const sad = new THREE.AnimationClip('sad', 2.8, [
    posTrack('Hips', [0, 1.4, 2.8], [
      [0, BASE_HIP_Y - 0.06, 0],
      [0, BASE_HIP_Y - 0.075, 0],
      [0, BASE_HIP_Y - 0.06, 0],
    ]),
    quatTrack('Spine', [0, 1.4, 2.8], [[0.2, 0, 0], [0.24, 0, 0], [0.2, 0, 0]]),
    quatTrack('Head', [0, 1.4, 2.8], [[0.35, -0.08, 0.08], [0.38, 0.08, -0.08], [0.35, -0.08, 0.08]]),
    quatTrack('LeftUpperArm', [0, 2.8], [[0.22, 0, -0.08], [0.22, 0, -0.08]]),
    quatTrack('RightUpperArm', [0, 2.8], [[0.22, 0, 0.08], [0.22, 0, 0.08]]),
    quatTrack('LeftForearm', [0, 2.8], [[-0.1, 0, 0], [-0.1, 0, 0]]),
    quatTrack('RightForearm', [0, 2.8], [[-0.1, 0, 0], [-0.1, 0, 0]]),
    quatTrack('Antenna', [0, 2.8], [[0.35, 0, 0], [0.35, 0, 0]]),
  ]);

  // 15. SURPRISED (quick startled lean back & arms flung wide)
  const surprised = new THREE.AnimationClip('surprised', 1.4, [
    posTrack('Hips', [0, 0.25, 0.7, 1.4], [
      [0, BASE_HIP_Y, 0],
      [0, BASE_HIP_Y + 0.1, -0.08],
      [0, BASE_HIP_Y + 0.04, -0.04],
      [0, BASE_HIP_Y, 0],
    ]),
    quatTrack('Spine', [0, 0.25, 1.4], [[0, 0, 0], [-0.2, 0, 0], [-0.12, 0, 0]]),
    quatTrack('Head', [0, 0.25, 1.4], [[0, 0, 0], [-0.22, 0, 0], [-0.14, 0, 0]]),
    quatTrack('LeftUpperArm', [0, 0.25, 1.4], [[0, 0, -0.3], [-0.3, 0, -1.6], [-0.2, 0, -1.3]]),
    quatTrack('RightUpperArm', [0, 0.25, 1.4], [[0, 0, 0.3], [-0.3, 0, 1.6], [-0.2, 0, 1.3]]),
    quatTrack('LeftForearm', [0, 0.25, 1.4], [[-0.2, 0, 0], [-0.6, 0, 0], [-0.5, 0, 0]]),
    quatTrack('RightForearm', [0, 0.25, 1.4], [[-0.2, 0, 0], [-0.6, 0, 0], [-0.5, 0, 0]]),
  ]);

  return {
    idle,
    walking,
    running,
    sitting,
    standing,
    dancing,
    waving,
    laughing,
    thinking,
    listening,
    talking,
    sleeping,
    happy,
    sad,
    surprised,
  };
}
