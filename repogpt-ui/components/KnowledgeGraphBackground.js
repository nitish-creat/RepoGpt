"use client";

import * as THREE from "three";
import { useThreeScene } from "@/lib/useThreeScene";

// Slowly-rotating node network — represents the repo's parsed knowledge graph.
export default function KnowledgeGraphBackground({ className = "" }) {
  const containerRef = useThreeScene(({ scene, camera }) => {
    const group = new THREE.Group();
    scene.add(group);

    const nodes = [];
    const nodeMaterial = new THREE.MeshBasicMaterial({ color: 0x6366f1 });
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.3,
    });

    for (let i = 0; i < 50; i++) {
      const geo = new THREE.SphereGeometry(0.05, 8, 8);
      const node = new THREE.Mesh(geo, nodeMaterial);
      node.position.set(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8
      );
      group.add(node);
      nodes.push(node);
    }

    for (let i = 0; i < 40; i++) {
      const points = [nodes[i].position, nodes[i + 1].position];
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, lineMaterial);
      group.add(line);
    }

    camera.position.z = 10;

    return () => {
      group.rotation.y += 0.001;
    };
  });

  return <div ref={containerRef} className={`w-full h-full ${className}`} />;
}
