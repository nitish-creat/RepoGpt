"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

// Slowly-rotating node network — represents the repo's parsed knowledge graph.
export default function KnowledgeGraphBackground({ className = "" }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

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

    let raf;
    function animate() {
      raf = requestAnimationFrame(animate);
      group.rotation.y += 0.001;
      renderer.render(scene, camera);
    }
    animate();

    function onResize() {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className={className} style={{ width: "100%", height: "100%" }} />;
}
