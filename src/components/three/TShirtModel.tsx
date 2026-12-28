import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GarmentFit, SideArtwork } from '../../types';
import { TSHIRT_MODEL_ASSETS } from '../../lib/three/modelAssets';
import { getCottonFabricMaps, paintGarmentPanelCanvas } from '../../lib/three/fabricTextures';

interface TShirtModelProps {
  fit: GarmentFit;
  colorHex: string;
  frontArtwork: SideArtwork | null;
  backArtwork: SideArtwork | null;
  autoRotate?: boolean;
}

export function TShirtModel({
  fit,
  colorHex,
  frontArtwork,
  backArtwork,
  autoRotate = false,
}: TShirtModelProps) {
  const asset = TSHIRT_MODEL_ASSETS[fit];
  const gltf = useGLTF(asset.glbUrl);
  const groupRef = useRef<THREE.Group>(null);

  const { normalMap, roughnessMap } = useMemo(() => getCottonFabricMaps(), []);

  // Dedicated 1024x1024 offscreen canvases for front & back live artwork compositing
  const { frontCanvas, backCanvas, frontTexture, backTexture } = useMemo(() => {
    const fc = document.createElement('canvas');
    fc.width = 1024;
    fc.height = 1024;
    const bc = document.createElement('canvas');
    bc.width = 1024;
    bc.height = 1024;

    const ft = new THREE.CanvasTexture(fc);
    ft.colorSpace = THREE.SRGBColorSpace;
    ft.anisotropy = 8;
    ft.flipY = true;

    const bt = new THREE.CanvasTexture(bc);
    bt.colorSpace = THREE.SRGBColorSpace;
    bt.anisotropy = 8;
    bt.flipY = true;

    return { frontCanvas: fc, backCanvas: bc, frontTexture: ft, backTexture: bt };
  }, []);

  // Cleanly clone the GLB scene per component instance so materials remain isolated
  const { clonedScene, frontMat, backMat, bodyMat, innerMat } = useMemo(() => {
    const clone = gltf.scene.clone(true);

    const fMat = new THREE.MeshStandardMaterial({
      map: frontTexture,
      normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const bMat = new THREE.MeshStandardMaterial({
      map: backTexture,
      normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const sMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const iMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(0.55),
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (mesh.name === asset.meshNames.frontPanel) {
          mesh.material = fMat;
        } else if (mesh.name === asset.meshNames.backPanel) {
          mesh.material = bMat;
        } else if (asset.meshNames.innerParts.includes(mesh.name)) {
          mesh.material = iMat;
        } else {
          mesh.material = sMat;
        }
      }
    });

    return { clonedScene: clone, frontMat: fMat, backMat: bMat, bodyMat: sMat, innerMat: iMat };
  }, [gltf.scene, asset, frontTexture, backTexture, normalMap, roughnessMap]);

  // Dispose GPU textures/materials on unmount or fit switch
  useEffect(() => {
    return () => {
      frontMat.dispose();
      backMat.dispose();
      bodyMat.dispose();
      innerMat.dispose();
    };
  }, [frontMat, backMat, bodyMat, innerMat]);

  useEffect(() => {
    return () => {
      frontTexture.dispose();
      backTexture.dispose();
    };
  }, [frontTexture, backTexture]);

  // Update sleeve/collar/hem color & inner shadow color immediately
  useEffect(() => {
    bodyMat.color.set(colorHex);
    const innerColor = new THREE.Color(colorHex);
    innerColor.multiplyScalar(0.52);
    innerMat.color.copy(innerColor);
  }, [colorHex, bodyMat, innerMat]);

  // Repaint front panel canvas whenever color or front artwork/placement changes
  useEffect(() => {
    let cancelled = false;
    paintGarmentPanelCanvas(frontCanvas, colorHex, frontArtwork, asset.printableArea).then(() => {
      if (!cancelled) {
        frontTexture.needsUpdate = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [colorHex, frontArtwork, frontCanvas, frontTexture, asset.printableArea]);

  // Repaint back panel canvas whenever color or back artwork/placement changes
  useEffect(() => {
    let cancelled = false;
    paintGarmentPanelCanvas(backCanvas, colorHex, backArtwork, asset.printableArea).then(() => {
      if (!cancelled) {
        backTexture.needsUpdate = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [colorHex, backArtwork, backCanvas, backTexture, asset.printableArea]);

  // Gentle studio float + optional slow showcase rotation
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.1) * 0.012;
    if (autoRotate) {
      groupRef.current.rotation.y += delta * 0.35;
    } else {
      // Smoothly return group Y rotation to 0 when autoRotate turns off so camera presets stay accurate
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, 0, Math.min(1, delta * 5));
    }
  });

  return (
    <group ref={groupRef} scale={1.32} position={[0, 0.05, 0]}>
      <primitive object={clonedScene} />
    </group>
  );
}

useGLTF.preload('/models/tshirt-oversized.glb');
useGLTF.preload('/models/tshirt-regular.glb');
