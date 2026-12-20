"use client";

import * as THREE from "three";
import { useThreeScene } from "@/lib/useThreeScene";

// Particles that drift and collapse toward the center — represents
// chunking + embedding generation during repo ingestion.
export default function ParticleBackground({ className = "" }) {
  const containerRef = useThreeScene(({ scene, camera }) => {
    const count = 1000;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      positions[i] = (Math.random() - 0.5) * 10;
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: 0x6366f1,
      size: 0.05,
      transparent: true,
      opacity: 0.8,
    });

    const particles = new THREE.Points(geometry, material);
    scene.add(particles);
    camera.position.z = 5;

    return () => {
      particles.rotation.y += 0.002;
      particles.rotation.x += 0.001;

      const pos = geometry.attributes.position.array;
      for (let i = 0; i < count * 3; i++) {
        pos[i] *= 0.99;
        if (Math.abs(pos[i]) < 0.1) {
          pos[i] = (Math.random() - 0.5) * 10;
        }
      }
      geometry.attributes.position.needsUpdate = true;
    };
  });

  return <div ref={containerRef} className={`w-full h-full ${className}`} />;
}
