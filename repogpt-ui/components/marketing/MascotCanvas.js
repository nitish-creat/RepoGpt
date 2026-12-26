"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function MascotCanvas({ onError }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    let rafId = 0;
    let observer = null;
    const geometries = [];
    const materials = [];

    const trackGeo = (g) => {
      geometries.push(g);
      return g;
    };
    const trackMat = (m) => {
      materials.push(m);
      return m;
    };

    try {
      const width = container.clientWidth || 320;
      const height = container.clientHeight || 360;

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
      camera.position.set(0, 0.1, 6.2);

      // Balanced soft lighting
      const ambient = new THREE.AmbientLight(0xffffff, 1.05);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
      keyLight.position.set(3, 4, 5);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.2);
      rimLight.position.set(-3.5, 1.5, -2.5);
      scene.add(rimLight);

      // Notebook-bot constructed strictly from basic Three.js primitives
      const bot = new THREE.Group();
      scene.add(bot);

      const coverMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x171923,
          roughness: 0.48,
          metalness: 0.18,
        })
      );
      const spineMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x262936,
          roughness: 0.42,
          metalness: 0.25,
        })
      );
      const pagesMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf5f3ef,
          roughness: 0.85,
          metalness: 0.02,
        })
      );
      const accentMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          emissive: 0x2563eb,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.15,
        })
      );
      const visorMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x09090b,
          roughness: 0.2,
          metalness: 0.4,
        })
      );
      const eyeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x93c5fd,
          emissive: 0x60a5fa,
          emissiveIntensity: 1.2,
          roughness: 0.15,
        })
      );

      // Main cover + spine + page block
      const bodyGeo = trackGeo(new THREE.BoxGeometry(1.75, 2.25, 0.46));
      const bodyMesh = new THREE.Mesh(bodyGeo, coverMat);
      bot.add(bodyMesh);

      const spineGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 2.24, 20));
      const spineMesh = new THREE.Mesh(spineGeo, spineMat);
      spineMesh.position.set(-0.84, 0, 0);
      bot.add(spineMesh);

      const pagesGeo = trackGeo(new THREE.BoxGeometry(0.16, 2.08, 0.36));
      const pagesMesh = new THREE.Mesh(pagesGeo, pagesMat);
      pagesMesh.position.set(0.84, 0, 0);
      bot.add(pagesMesh);

      // Bookmark ribbon tail
      const ribbonGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.08));
      const ribbonMesh = new THREE.Mesh(ribbonGeo, accentMat);
      ribbonMesh.position.set(0.38, -1.24, 0.06);
      bot.add(ribbonMesh);

      // Face visor + blinking eyes
      const visorGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.62, 0.08));
      const visorMesh = new THREE.Mesh(visorGeo, visorMat);
      visorMesh.position.set(0.06, 0.26, 0.24);
      bot.add(visorMesh);

      const eyeGeo = trackGeo(new THREE.SphereGeometry(0.1, 16, 16));
      const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
      leftEye.position.set(-0.18, 0.26, 0.3);
      const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
      rightEye.position.set(0.3, 0.26, 0.3);
      bot.add(leftEye, rightEye);

      // Small antenna on top
      const stemGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.035, 0.36, 12));
      const stemMesh = new THREE.Mesh(stemGeo, spineMat);
      stemMesh.position.set(0.06, 1.28, 0);
      bot.add(stemMesh);

      const tipGeo = trackGeo(new THREE.SphereGeometry(0.1, 16, 16));
      const tipMesh = new THREE.Mesh(tipGeo, accentMat);
      tipMesh.position.set(0.06, 1.5, 0);
      bot.add(tipMesh);

      // Pointer tracking (clamped subtle tilt)
      let targetRotX = 0.05;
      let targetRotY = -0.18;
      const onPointerMove = (e) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        targetRotY = -0.18 + Math.max(-0.26, Math.min(0.26, nx * 0.22));
        targetRotX = 0.05 + Math.max(-0.16, Math.min(0.16, ny * 0.14));
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      const onResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || 320;
        const h = container.clientHeight || 360;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      let isVisible = true;
      let isTabActive = !document.hidden;
      const startTime = performance.now();

      const updateLoop = () => {
        if (!isVisible || !isTabActive) {
          rafId = 0;
          return;
        }
        const elapsed = (performance.now() - startTime) / 1000;

        // 7-second gentle float
        bot.position.y = Math.sin((elapsed * Math.PI * 2) / 7) * 0.13;
        bot.rotation.y += (targetRotY - bot.rotation.y) * 0.06;
        bot.rotation.x += (targetRotX - bot.rotation.x) * 0.06;

        // Gentle eye blink every 4.5s
        const blinkCycle = elapsed % 4.5;
        const blinkScale =
          blinkCycle > 4.25 && blinkCycle < 4.42 ? 0.12 : 1.0;
        leftEye.scale.y = blinkScale;
        rightEye.scale.y = blinkScale;

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(updateLoop);
      };

      const startLoop = () => {
        if (!rafId && isVisible && isTabActive) {
          rafId = requestAnimationFrame(updateLoop);
        }
      };

      observer = new IntersectionObserver(
        ([entry]) => {
          isVisible = Boolean(entry?.isIntersecting);
          if (isVisible) startLoop();
        },
        { threshold: 0.05 }
      );
      observer.observe(container);

      const onVisibilityChange = () => {
        isTabActive = !document.hidden;
        if (isTabActive) startLoop();
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      startLoop();

      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("resize", onResize);
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        renderer?.dispose();
      };
    } catch {
      onError?.();
      return undefined;
    }
  }, [onError]);

  return (
    <div
      ref={containerRef}
      data-testid="mascot-3d-canvas"
      aria-hidden="true"
      className="w-full h-full"
    />
  );
}
