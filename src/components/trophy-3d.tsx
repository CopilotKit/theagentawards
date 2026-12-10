"use client";

import { useEffect, useRef, useState } from "react";
import { Trophy } from "./art";

type Point = [number, number];

// The trophy's outlines, in the same coordinates as the flat mark in art.tsx
// (x to the right, y down, centre line at x = 60).
const HEAD: Point[] = [[49, 12], [53, 8], [67, 8], [71, 12], [71, 26], [67, 30], [53, 30], [49, 26]];
const EYES: Point[][] = [
  [[54, 15], [58.5, 15], [58.5, 21], [54, 21]],
  [[61.5, 15], [66, 15], [66, 21], [61.5, 21]],
];
const BODY: Point[] = [[54, 33], [66, 33], [69, 58], [51, 58]];
// The right wing as one piece: three feathers that fan out from a root on the
// centre line. The left wing is its mirror, and the two join behind the agent.
const WING: Point[] = [
  [60, 58], [80, 59], [110, 31], [113, 18], [84, 44], [101, 23],
  [103, 11], [80, 34], [91, 17], [92, 6], [68, 32], [60, 30],
];
const PLINTH_TOP: Point[] = [[47, 61], [73, 61], [73, 67], [47, 67]];
const PLINTH_BASE: Point[] = [[42, 70], [78, 70], [82, 80], [38, 80]];

const CENTRE_X = 60;
const CENTRE_Y = 37;
const SECONDS_PER_TURN = 9;

/**
 * The Agent Awards trophy as a spinning gold model. It shows the flat mark
 * until the model is ready, and keeps it if WebGL is not available.
 */
export function Trophy3D({
  className,
  spin,
}: {
  className?: string;
  /** Radians per second to start at. The trophy then eases to its resting spin. */
  spin?: number;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const openingSpin = useRef(spin);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let stop = () => {};
    let cancelled = false;

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import(
        "three/examples/jsm/environments/RoomEnvironment.js"
      );
      if (cancelled) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return; // No WebGL: the flat mark stays.
      }
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const canvas = renderer.domElement;
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      canvas.setAttribute("aria-hidden", "true");
      element.appendChild(canvas);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = environment.texture;

      const key = new THREE.DirectionalLight(0xfff1c9, 2.2);
      key.position.set(60, 90, 140);
      scene.add(key);

      const gold = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 1,
        roughness: 0.28,
      });

      const outline = (points: Point[]) =>
        points.map(([x, y]) => new THREE.Vector2(x - CENTRE_X, CENTRE_Y - y));
      // Both wings as one outline: down the right side, back up the mirrored left.
      const wings: Point[] = [
        ...WING,
        ...WING.slice(1, -1)
          .reverse()
          .map(([x, y]) => [2 * CENTRE_X - x, y] as Point),
      ];

      const trophy = new THREE.Group();
      const geometries: import("three").BufferGeometry[] = [];

      /** A flat outline given thickness, centred on z. */
      const slab = (points: Point[], depth: number, z = 0, holes: Point[][] = []) => {
        const shape = new THREE.Shape(outline(points));
        for (const hole of holes) shape.holes.push(new THREE.Path(outline(hole)));
        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelThickness: 0.7,
          bevelSize: 0.7,
          bevelSegments: 2,
        });
        geometry.translate(0, 0, z - depth / 2);
        geometries.push(geometry);
        trophy.add(new THREE.Mesh(geometry, gold));
      };

      slab(HEAD, 12, 0, EYES);
      slab(BODY, 9);
      slab(PLINTH_TOP, 18);
      slab(PLINTH_BASE, 26);
      // The wings sit against the agent's back.
      slab(wings, 3, -6.5);

      const stem = new THREE.CylinderGeometry(1.5, 1.5, 8, 16);
      stem.translate(0, CENTRE_Y - 4, 0);
      const bulb = new THREE.SphereGeometry(3.2, 24, 16);
      bulb.translate(0, CENTRE_Y + 2, 0);
      geometries.push(stem, bulb);
      trophy.add(new THREE.Mesh(stem, gold), new THREE.Mesh(bulb, gold));

      trophy.rotation.x = 0.08;
      scene.add(trophy);

      const camera = new THREE.PerspectiveCamera(24, 1, 1, 1000);
      camera.position.set(0, 0, 228);

      const resize = () => {
        const { clientWidth, clientHeight } = element;
        if (!clientWidth || !clientHeight) return;
        renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      };
      const resizes = new ResizeObserver(resize);
      resizes.observe(element);

      // Reduced motion: the trophy stands still at a three-quarter turn.
      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      let visible = true;
      let frame = 0;
      let last = performance.now();

      // Radians per second. A fling or a click changes it; it eases back to the resting spin.
      const resting = (Math.PI * 2) / SECONDS_PER_TURN;
      let speed = openingSpin.current ?? resting;
      let held = false;

      const tick = (now: number) => {
        frame = 0;
        const elapsed = Math.min(now - last, 100) / 1000;
        last = now;
        if (!held) {
          trophy.rotation.y += speed * elapsed;
          speed += (resting - speed) * Math.min(1, elapsed * 1.6);
        }
        renderer.render(scene, camera);
        run();
      };
      const run = () => {
        if (frame || !visible || still.matches || document.hidden) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      };

      // Grab the trophy to turn it, let go to fling it, or click it for a spin.
      const RADIANS_PER_PIXEL = 0.012;
      const MAX_SPEED = 26;
      let grabX = 0;
      let moved = 0;
      let lastX = 0;
      let lastMove = 0;
      let fling = 0;
      canvas.style.cursor = "grab";
      canvas.style.touchAction = "pan-y";

      const release = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("blur", onUp);
      };
      const onDown = (event: PointerEvent) => {
        held = true;
        moved = 0;
        fling = 0;
        grabX = lastX = event.clientX;
        lastMove = performance.now();
        canvas.style.cursor = "grabbing";
        // Follow the pointer on the window, not the canvas: the drag carries on
        // when the pointer leaves the trophy, and its release is never missed.
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        window.addEventListener("blur", onUp);
      };
      const onMove = (event: PointerEvent) => {
        if (!held) return;
        // The button came up somewhere that sent no event: let go now.
        if (event.pointerType === "mouse" && event.buttons === 0) return onUp();
        const now = performance.now();
        const delta = event.clientX - lastX;
        trophy.rotation.y += delta * RADIANS_PER_PIXEL;
        fling = (delta * RADIANS_PER_PIXEL) / Math.max((now - lastMove) / 1000, 0.008);
        moved = Math.max(moved, Math.abs(event.clientX - grabX));
        lastX = event.clientX;
        lastMove = now;
        // With reduced motion there is no running loop, so draw the turn here.
        if (still.matches) renderer.render(scene, camera);
      };
      const onUp = () => {
        if (!held) return;
        held = false;
        canvas.style.cursor = "grab";
        release();
        if (still.matches) return;
        const paused = performance.now() - lastMove > 120;
        speed =
          moved < 4
            ? Math.min(MAX_SPEED, Math.abs(speed) + 16) // A click: spin it up.
            : paused
              ? 0
              : Math.max(-MAX_SPEED, Math.min(MAX_SPEED, fling));
      };
      canvas.addEventListener("pointerdown", onDown);
      const settle = () => {
        if (still.matches) {
          trophy.rotation.y = -0.5;
          renderer.render(scene, camera);
        }
        run();
      };

      // Spin only while the trophy is on screen.
      const sight = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        run();
      });
      sight.observe(element);
      document.addEventListener("visibilitychange", run);
      still.addEventListener("change", settle);

      resize();
      settle();
      setReady(true);

      stop = () => {
        cancelAnimationFrame(frame);
        release();
        resizes.disconnect();
        sight.disconnect();
        document.removeEventListener("visibilitychange", run);
        still.removeEventListener("change", settle);
        for (const geometry of geometries) geometry.dispose();
        gold.dispose();
        environment.dispose();
        pmrem.dispose();
        renderer.dispose();
        canvas.remove();
      };
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <div
      ref={holder}
      className={className}
      style={{ position: "relative", aspectRatio: "120 / 88" }}
    >
      <Trophy className={`size-full text-gold ${ready ? "invisible" : ""}`} />
    </div>
  );
}
