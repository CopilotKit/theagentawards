"use client";

import { useEffect, useRef } from "react";

type Three = typeof import("three");
type Point = [number, number, number];

/** Words that float over the model. `at` is read every frame, so a label can ride a growing bar. */
type Label = {
  text: string;
  at: () => Point;
  kind: "name" | "value" | "axis" | "total";
  lead?: boolean;
};

type Kit = {
  THREE: Three;
  /** Everything the chart draws goes in here: it is what sways and turns. */
  pivot: import("three").Group;
  gold: import("three").Material;
  silver: import("three").Material;
  dark: import("three").Material;
};

type Built = {
  labels: Label[];
  /** How far the model reaches from its centre, and how tall it stands: the camera frames these. */
  radius: number;
  height: number;
  /** How deep the model is, front to back. */
  depth: number;
  /** Called with 0 to 1 as the chart rises. */
  grow: (progress: number) => void;
};

/** Draws one chart into the kit's pivot. */
export type Build = (kit: Kit) => Built;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/**
 * A gold-and-silver 3D chart: it rises when its data arrives, sways slowly,
 * and turns when dragged. One WebGL scene lives as long as the component;
 * new data only swaps the model, so a chart that streams in does not flicker.
 */
export function Chart3D({
  build,
  dataKey,
  label,
  className = "h-[30rem]",
}: {
  build: Build;
  /** Changes when the data does. */
  dataKey: string;
  /** What the chart shows, for screen readers. */
  label: string;
  className?: string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef(build);
  latest.current = build;
  /** Set once the scene is ready: swaps in the model for the latest data. */
  const rebuild = useRef<(() => void) | null>(null);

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
        element.dataset.failed = "true"; // No WebGL: the chart's title still reads.
        return;
      }
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const canvas = renderer.domElement;
      canvas.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:pan-y";
      canvas.setAttribute("aria-hidden", "true");
      element.appendChild(canvas);
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
      overlay.setAttribute("aria-hidden", "true");
      element.appendChild(overlay);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = environment.texture;
      const key = new THREE.DirectionalLight(0xfff1c9, 2.4);
      key.position.set(6, 12, 9);
      scene.add(key);

      const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.26 });
      const silver = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 1, roughness: 0.34 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.6, roughness: 0.55 });
      const pivot = new THREE.Group();
      scene.add(pivot);
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 500);

      let built: Built | null = null;
      let marks: { label: Label; node: HTMLDivElement }[] = [];
      let born = performance.now();

      const frame = () => {
        if (!built) return;
        const aspect = camera.aspect || 1;
        // Far enough to hold the model's width, and its height, in view.
        const half = Math.tan((camera.fov * Math.PI) / 360);
        const distance =
          Math.max(built.radius / (half * aspect), (built.height * 0.6 + built.depth * 0.2) / half) * 1.04;
        camera.position.set(0, built.height * 0.4 + distance * 0.36, distance * 0.93);
        camera.lookAt(0, built.height * 0.26, 0);
      };

      const clear = () => {
        for (const child of [...pivot.children]) {
          pivot.remove(child);
          const mesh = child as import("three").Mesh;
          mesh.geometry?.dispose();
        }
        overlay.replaceChildren();
        marks = [];
      };

      rebuild.current = () => {
        clear();
        built = latest.current({ THREE, pivot, gold, silver, dark });
        marks = built.labels.map((label) => {
          const node = document.createElement("div");
          node.className = `c3d-label c3d-${label.kind}${label.lead ? " c3d-lead" : ""}`;
          node.textContent = label.text;
          overlay.appendChild(node);
          return { label, node };
        });
        born = performance.now();
        frame();
        run();
      };

      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      let visible = true;
      let request = 0;
      let turned = 0; // Radians added by dragging.
      const spot = new THREE.Vector3();

      const draw = (now: number) => {
        if (!built) return;
        const age = (now - born) / 1000;
        built.grow(still.matches ? 1 : easeOut(Math.min(1, age / 1.5)));
        const sway = still.matches ? 0 : Math.sin(now / 2600) * 0.2;
        pivot.rotation.y = -0.3 + sway + turned;
        renderer.render(scene, camera);
        const { clientWidth, clientHeight } = element;
        for (const { label, node } of marks) {
          spot.set(...label.at());
          pivot.localToWorld(spot).project(camera);
          node.style.transform = `translate(${((spot.x + 1) / 2) * clientWidth}px, ${((1 - spot.y) / 2) * clientHeight}px)`;
          node.style.opacity = still.matches ? "1" : String(Math.min(1, Math.max(0, age * 1.6 - 0.7)));
        }
      };
      const tick = (now: number) => {
        request = 0;
        draw(now);
        run();
      };
      const run = () => {
        if (still.matches) return draw(performance.now());
        if (request || !visible || document.hidden) return;
        request = requestAnimationFrame(tick);
      };

      const resize = () => {
        const { clientWidth, clientHeight } = element;
        if (!clientWidth || !clientHeight) return;
        renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        camera.updateProjectionMatrix();
        frame();
        draw(performance.now());
      };
      const resizes = new ResizeObserver(resize);
      resizes.observe(element);

      // Drag to turn the chart. The window follows the pointer, so a drag that leaves the chart carries on.
      let lastX = 0;
      const onMove = (event: PointerEvent) => {
        if (event.pointerType === "mouse" && event.buttons === 0) return onUp();
        turned += (event.clientX - lastX) * 0.008;
        lastX = event.clientX;
        if (still.matches) draw(performance.now());
      };
      const onUp = () => {
        canvas.style.cursor = "grab";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
      const onDown = (event: PointerEvent) => {
        lastX = event.clientX;
        canvas.style.cursor = "grabbing";
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      };
      canvas.addEventListener("pointerdown", onDown);

      const sight = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        run();
      });
      sight.observe(element);
      document.addEventListener("visibilitychange", run);

      resize();
      rebuild.current();

      stop = () => {
        cancelAnimationFrame(request);
        onUp();
        rebuild.current = null;
        resizes.disconnect();
        sight.disconnect();
        document.removeEventListener("visibilitychange", run);
        clear();
        for (const material of [gold, silver, dark]) material.dispose();
        environment.dispose();
        pmrem.dispose();
        renderer.dispose();
        canvas.remove();
        overlay.remove();
      };
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  // New data: swap the model. Data that is still streaming in settles first.
  useEffect(() => {
    const timer = window.setTimeout(() => rebuild.current?.(), 180);
    return () => window.clearTimeout(timer);
  }, [dataKey]);

  return (
    <div
      ref={holder}
      role="img"
      aria-label={label}
      className={`c3d relative w-full ${className}`}
    />
  );
}

type Row = { name: string; votes: number };

/** A row of bars on a plinth. Ranked: the first bar with votes is gold. Unranked: the tallest is. */
export const bars =
  (rows: Row[], ranked = true): Build =>
  ({ THREE, pivot, gold, silver, dark }) => {
    const step = 1.75;
    const tall = 5;
    const max = Math.max(1, ...rows.map((row) => row.votes));
    const peak = rows.findIndex((row) => row.votes === max && row.votes > 0);
    const span = rows.length * step;
    const columns = rows.map((row, index) => {
      const x = (index - (rows.length - 1) / 2) * step;
      const height = Math.max(0.06, (row.votes / max) * tall);
      const leads = row.votes > 0 && (ranked ? index === 0 : index === peak);
      const geometry = new THREE.BoxGeometry(1.1, 1, 1.1);
      geometry.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(geometry, row.votes === 0 ? dark : leads ? gold : silver);
      mesh.position.x = x;
      pivot.add(mesh);
      return { row, x, height, leads, mesh };
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(span + 0.7, 0.36, 2.3), dark);
    plinth.position.y = -0.18;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(span + 1.1, 0.07, 2.7), gold);
    trim.position.y = -0.4;
    pivot.add(plinth, trim);

    let progress = 0;
    return {
      radius: span / 2 + 1.2,
      height: tall + 1,
      depth: 2.7,
      grow: (value) => {
        progress = value;
        columns.forEach(({ mesh, height }, index) => {
          // Each bar starts a little after the one before it.
          const own = Math.min(1, Math.max(0, value * 1.5 - (index / columns.length) * 0.5));
          mesh.scale.y = Math.max(0.001, height * own);
        });
      },
      labels: columns.flatMap(({ row, x, height, leads }) => [
        {
          text: String(row.votes),
          kind: "value" as const,
          lead: leads,
          at: (): Point => [x, height * progress + 0.55, 0],
        },
        { text: row.name, kind: "name" as const, lead: leads, at: (): Point => [x, -0.95, 1.5] },
      ]),
    };
  };

type Group = { label: string; total: number; rows: Row[] };

/** A field of bars: one row of bars for each group of voters, one column for each nominee. */
export const matrix =
  (groups: Group[]): Build =>
  ({ THREE, pivot, gold, silver, dark }) => {
    // Columns: the nominees that anyone picked, most picked first. Eight at most, so the labels fit.
    const totals = new Map<string, number>();
    for (const group of groups) {
      for (const row of group.rows) totals.set(row.name, (totals.get(row.name) ?? 0) + row.votes);
    }
    const names = [...totals]
      .filter(([, votes]) => votes > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
    const shown = groups.slice(0, 8);
    const step = 1.5;
    const tall = 4;
    const max = Math.max(1, ...shown.flatMap((group) => group.rows.map((row) => row.votes)));
    const width = Math.max(1, names.length) * step;
    const depth = Math.max(1, shown.length) * step;
    const xOf = (index: number) => (index - (names.length - 1) / 2) * step;
    const zOf = (index: number) => (index - (shown.length - 1) / 2) * step;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.3, depth + 0.6), dark);
    floor.position.y = -0.15;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 1, 0.07, depth + 1), gold);
    trim.position.y = -0.34;
    pivot.add(floor, trim);

    const cells: { mesh: import("three").Mesh; height: number; order: number }[] = [];
    const tops: Label[] = [];
    let progress = 0;
    shown.forEach((group, row) => {
      const best = Math.max(...group.rows.map((entry) => entry.votes));
      names.forEach((name, column) => {
        const votes = group.rows.find((entry) => entry.name === name)?.votes ?? 0;
        if (votes === 0) return;
        const height = (votes / max) * tall;
        const leads = votes === best;
        const geometry = new THREE.BoxGeometry(0.95, 1, 0.95);
        geometry.translate(0, 0.5, 0);
        const mesh = new THREE.Mesh(geometry, leads ? gold : silver);
        mesh.position.set(xOf(column), 0, zOf(row));
        pivot.add(mesh);
        cells.push({ mesh, height, order: (row + column) / (shown.length + names.length) });
        if (leads) {
          tops.push({
            text: String(votes),
            kind: "value",
            lead: true,
            at: () => [xOf(column), height * progress + 0.5, zOf(row)],
          });
        }
      });
    });

    return {
      radius: Math.hypot(width, depth) / 2 + 1.6,
      height: tall + 1,
      depth: depth + 2,
      grow: (value) => {
        progress = value;
        for (const { mesh, height, order } of cells) {
          const own = Math.min(1, Math.max(0, value * 1.6 - order * 0.6));
          mesh.scale.y = Math.max(0.001, height * own);
        }
      },
      labels: [
        ...tops,
        ...names.map(
          (name, column): Label => ({
            text: name,
            kind: "name",
            at: () => [xOf(column), -0.5, depth / 2 + 1.1],
          }),
        ),
        ...shown.map(
          (group, row): Label => ({
            text: group.label,
            kind: "axis",
            at: () => [width / 2 + 0.7, 0, zOf(row)],
          }),
        ),
      ],
    };
  };

/** A ring cut into shares. The largest share is gold and stands tallest. */
export const ring =
  (slices: Row[]): Build =>
  ({ THREE, pivot, gold, silver, dark }) => {
    const shown = slices.filter((slice) => slice.votes > 0);
    const total = Math.max(1, shown.reduce((sum, slice) => sum + slice.votes, 0));
    const outer = 3.2;
    const inner = 1.85;
    const gap = shown.length > 1 ? 0.05 : 0;
    let from = Math.PI / 2;
    let progress = 0;
    const parts = shown.map((slice, index) => {
      const sweep = (slice.votes / total) * Math.PI * 2;
      const start = from + gap / 2;
      const end = from + sweep - gap / 2;
      from += sweep;
      const shape = new THREE.Shape();
      shape.absarc(0, 0, outer, start, end, false);
      shape.absarc(0, 0, inner, end, start, true);
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 48 });
      geometry.rotateX(-Math.PI / 2); // Lay the ring flat: its thickness is now its height.
      const mesh = new THREE.Mesh(geometry, index === 0 ? gold : index === 1 ? silver : dark);
      pivot.add(mesh);
      const middle = (start + end) / 2;
      const height = 1.5 - Math.min(index, 3) * 0.35;
      return { slice, mesh, middle, height, leads: index === 0 };
    });

    return {
      radius: outer + 2.4,
      height: 2.6,
      depth: outer * 2,
      grow: (value) => {
        progress = value;
        for (const { mesh, height } of parts) mesh.scale.y = Math.max(0.001, height * value);
      },
      labels: [
        ...parts.map(
          ({ slice, middle, height, leads }): Label => ({
            text: `${slice.name}  ${Math.round((slice.votes / total) * 100)}%`,
            kind: "name",
            lead: leads,
            at: () => [
              Math.cos(middle) * (outer + 1.5),
              height * progress + 0.2,
              -Math.sin(middle) * (outer + 1.5),
            ],
          }),
        ),
        { text: String(total), kind: "total", at: () => [0, 1.5 * progress + 1.6, 0] },
      ],
    };
  };
