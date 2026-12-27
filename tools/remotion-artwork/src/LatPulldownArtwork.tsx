import { useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import {
  DataTexture,
  AnimationMixer,
  Bone,
  DoubleSide,
  LinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  SRGBColorSpace,
  SkinnedMesh,
  UnsignedByteType,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fromRotations, Rig } from './MuscleRig';
import { interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import muscleRig from './human-muscle-rig.json';
import type { Meta } from './meta';

const meta = muscleRig as unknown as Meta;
const assetRoot = 'human-muscle-rig/human-muscle-rig-1.0.0/';

export const LatPulldownArtwork = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const pull = interpolate(frame, [0, 25, 37, 60], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ position: [2.1, 1.34, -3.85], fov: 31, near: 0.1, far: 30 }}
      gl={{ antialias: true, alpha: false }}
      style={{ width, height, backgroundColor: '#191a1d' }}
    >
      <color attach="background" args={['#191a1d']} />
      <CameraAim />
      <ambientLight intensity={1.05} />
      <directionalLight position={[-3, 5, -2]} intensity={2.8} color="#eff0f3" />
      <directionalLight position={[3, 3, 3]} intensity={1.1} color="#b6c0d3" />
      <pointLight position={[0, 2.2, -1.7]} intensity={0.8} color="#ffffff" />
      <LatPulldownMachine pull={pull} />
      <AnatomicalFigure pull={pull} />
      <PulldownBar pull={pull} />
      <Floor />
    </ThreeCanvas>
  );
};

function CameraAim() {
  const camera = useThree((state) => state.camera);
  camera.lookAt(0, 1.02, 0.25);
  camera.updateProjectionMatrix();
  return null;
}

function LatPulldownMachine({ pull }: { pull: number }) {
  const gltf = useLoader(GLTFLoader, staticFile('human-muscle-rig/lat-pulldown-machine.glb'));
  const machine = useMemo(() => cloneSkeleton(gltf.scene), [gltf.scene]);

  useMemo(() => {
    const bar = machine.getObjectByName('lat-pulldown-station_4');
    if (bar) {
      bar.userData.restY ??= bar.position.y;
      bar.position.y = bar.userData.restY - pull * 0.34;
    }
    for (const name of ['lat-pulldown-station_5', 'lat-pulldown-station_6']) {
      const pad = machine.getObjectByName(name);
      pad?.traverse((part) => {
        if ('material' in part && part.material instanceof MeshStandardMaterial) {
          part.material = new MeshStandardMaterial({ color: '#17181b', roughness: 0.84 });
        }
      });
    }
    return bar;
  }, [machine, pull]);

  return <primitive object={machine} position={[0.42, 0, 0.72]} rotation={[0, Math.PI, 0]} scale={[0.9, 0.98, 0.86]} />;
}

function AnatomicalFigure({ pull }: { pull: number }) {
  const gltf = useLoader(GLTFLoader, staticFile(`${assetRoot}human-muscle-rig.glb`));
  const palette = useMemo(() => createExercisePalette(), []);
  const figure = useMemo(() => {
    const scene = cloneSkeleton(gltf.scene);
    scene.traverse((object) => {
      if (object instanceof SkinnedMesh) {
        object.frustumCulled = false;
        object.material = new MeshStandardMaterial({
          map: palette,
          color: '#ffffff',
          roughness: 0.76,
          metalness: 0.025,
          side: DoubleSide,
        });
      }
    });
    return scene;
  }, [gltf.scene, palette]);
  const animation = useMemo(() => {
    const actionClip = gltf.animations.find((animation) => animation.name === 'chin_up');
    if (!actionClip) throw new Error('human-muscle-rig: chin_up animation is missing');
    const animationMixer = new AnimationMixer(figure);
    animationMixer.clipAction(actionClip).play();
    const bones = new Map<string, Bone>();
    figure.traverse((object) => {
      if (object instanceof Bone) bones.set(object.name, object);
    });
    return { mixer: animationMixer, duration: actionClip.duration, bones, rootPosition: bones.get('root')?.position.clone() };
  }, [figure, gltf.animations]);
  useMemo(() => {
    animation.mixer.setTime((pull * animation.duration) / 2);
    const armPose = new Map<string, import('three').Quaternion>();
    for (const [name, bone] of animation.bones) {
      if (/^(clavicle|scapula|upper_arm|upper_arm_ease|forearm|forearm_ease|hand)_/.test(name)) {
        armPose.set(name, bone.quaternion.clone());
      }
    }
    const rig = new Rig(meta);
    const pose = meta.poses.wall_sit;
    const seatedPose = fromRotations(rig, pose.rotations);
    rig.joints.forEach((joint, index) => animation.bones.get(joint.name)?.quaternion.copy(seatedPose[index]));
    for (const [name, rotation] of armPose) animation.bones.get(name)?.quaternion.copy(rotation);
    if (animation.rootPosition) {
      animation.bones
        .get('root')
        ?.position.copy(animation.rootPosition.clone().add(new Vector3(0, 0, pose.rootTranslation[2])));
    }
  }, [animation, pull]);

  return <primitive object={figure} position={[0.38, 0, 0.52]} scale={[0.86, 0.86, 0.86]} />;
}

function PulldownBar({ pull }: { pull: number }) {
  const y = 2.04 - pull * 0.8;
  return (
    <group position={[0.23, y, 0.25]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 1.2, 24]} />
        <meshStandardMaterial color="#b9bbc0" metalness={0.76} roughness={0.26} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.032, 0.19, 18]} />
          <meshStandardMaterial color="#33353a" metalness={0.3} roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

function createExercisePalette() {
  const { width, height, cells, cellPixels, rows, shadeMin } = meta.palette;
  const data = new Uint8Array(width * height * 4);
  const baseColors = new Array<[number, number, number]>(cells).fill([177, 180, 186]);
  for (const layer of meta.layers) {
    for (let cell = layer.cells[0]; cell <= layer.cells[1]; cell++) {
      baseColors[cell] = layer.id === 'bones' ? [210, 212, 216] : [177, 180, 186];
    }
  }
  const latIds = new Set(meta.groups.find((group) => group.id === 'lats')?.structures ?? []);
  const activeCells = new Set(meta.structures.filter((structure) => latIds.has(structure.id)).map((structure) => structure.cell));

  for (let cell = 0; cell < cells; cell++) {
    const color = activeCells.has(cell) ? [227, 67, 52] : baseColors[cell];
    for (let row = 0; row < rows; row++) {
      const shade = shadeMin + (1 - shadeMin) * (row / (rows - 1));
      for (let pixel = 0; pixel < cellPixels; pixel++) {
        const index = (row * width + cell * cellPixels + pixel) * 4;
        data[index] = Math.round(color[0] * shade);
        data[index + 1] = Math.round(color[1] * shade);
        data[index + 2] = Math.round(color[2] * shade);
        data[index + 3] = 255;
      }
    }
  }

  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function Floor() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} receiveShadow>
      <planeGeometry args={[7, 7]} />
      <meshStandardMaterial color="#202125" roughness={0.94} metalness={0.04} />
    </mesh>
  );
}
