"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The model, in its own units. The envelope is centred on the origin.
const W = 3.2;
const H = 2;
const T = 0.1; // How thick the envelope is.
const CARD_W = 2.9;
const CARD_H = 2.1;
const RISE = 1.95; // How far the card comes up out of the envelope.
// What the camera holds in view: the envelope, and the space above it for the card.
const VIEW_W = 3.9;
const VIEW_H = 4.25;
const CENTER_Y = 0.975;
const FOV = 30;

/** The box the scene is drawn in has this shape. */
export const ENVELOPE_ASPECT = `${VIEW_W} / ${VIEW_H}`;

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** The trophy mark, drawn in black for the seal. */
function sealMark() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const scale = 256 / 120;
  pen.translate(0, (256 - 88 * scale) / 2);
  pen.scale(scale, scale);
  pen.translate(0, 6);
  const wing = ["M72 55 113 18 110 31 80 59z", "M71 43 103 11 101 23 76 48z", "M70 31 92 6 91 17 73 37z"];
  pen.beginPath();
  pen.arc(60, -2, 3, 0, Math.PI * 2);
  pen.fill();
  for (const d of ["M58.5 0h3v8h-3z", "M54 33H66L69 58H51z", "M47 61H73V67H47z", "M42 70H78L82 80H38z", ...wing]) {
    pen.fill(new Path2D(d));
  }
  pen.fill(
    new Path2D("M49 12 53 8H67L71 12V26L67 30H53L49 26zM54 15h4.5v6H54zM61.5 15H66v6h-4.5z"),
    "evenodd",
  );
  pen.translate(120, 0);
  pen.scale(-1, 1);
  for (const d of wing) pen.fill(new Path2D(d));
  return canvas;
}

/**
 * The envelope, in 3D: a dark envelope with gold seams and a gold seal. It
 * sways slowly. When `open` turns true the flap swings back and a gold card
 * rises out. The card's words are the children: they are ordinary HTML, laid
 * on the card's face with the same perspective as the scene, so they stay
 * sharp and turn with it.
 */
export function Envelope3D({ open, children }: { open: boolean; children: ReactNode }) {
  const holder = useRef<HTMLSpanElement>(null);
  const plane = useRef<HTMLSpanElement>(null);
  const letter = useRef<HTMLSpanElement>(null);
  /** When the envelope was opened, in the clock of performance.now(). */
  const openedAt = useRef<number | null>(null);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    if (open && openedAt.current === null) openedAt.current = performance.now();
    wake.current();
  }, [open]);

  useEffect(() => {
    const element = holder.current;
    const host = element?.parentElement;
    if (!element || !host || !plane.current || !letter.current) return;
    const planeNode = plane.current;
    const letterNode = letter.current;
    let stop = () => {};
    let cancelled = false;

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (cancelled) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        host.dataset.failed = "true"; // No WebGL: the card still shows, flat.
        return;
      }
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const canvas = renderer.domElement;
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      canvas.setAttribute("aria-hidden", "true");
      element.prepend(canvas);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = environment.texture;
      const key = new THREE.DirectionalLight(0xfff1c9, 2.4);
      key.position.set(4, 8, 10);
      scene.add(key);
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

      const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.26 });
      const paper = new THREE.MeshStandardMaterial({ color: 0x161616, metalness: 0.35, roughness: 0.62, envMapIntensity: 0.5 });
      const coal = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, metalness: 0.35, roughness: 0.7, envMapIntensity: 0.5 });
      // The card is the page's own gold, unlit: under the lights it washes out to cream, and black words must read on it.
      const plate = new THREE.MeshBasicMaterial({ color: 0xd4af37, toneMapped: false });
      const mark = new THREE.CanvasTexture(sealMark());
      mark.colorSpace = THREE.SRGBColorSpace;
      const ink = new THREE.MeshBasicMaterial({ map: mark, transparent: true });
      const made: { dispose(): void }[] = [gold, paper, coal, plate, mark, ink, environment, pmrem];

      const pivot = new THREE.Group();
      scene.add(pivot);
      const add = (
        parent: import("three").Object3D,
        geometry: import("three").BufferGeometry,
        material: import("three").Material,
        at: [number, number, number],
      ) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...at);
        parent.add(mesh);
        made.push(geometry);
        return mesh;
      };
      /** A gold seam from one point to another, lying on a face at depth z. */
      const seam = (parent: import("three").Object3D, a: [number, number], b: [number, number], z: number) => {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const line = add(parent, new THREE.BoxGeometry(length, 0.016, 0.008), gold, [
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2,
          z,
        ]);
        line.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      };
      const sheet = (points: [number, number][]) => {
        const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
        return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
      };

      // The back, and a gold rim around the sides and the foot.
      add(pivot, new THREE.BoxGeometry(W, H, 0.02), coal, [0, 0, -T / 2]);
      add(pivot, new THREE.BoxGeometry(0.02, H, T + 0.04), gold, [-W / 2, 0, 0.01]);
      add(pivot, new THREE.BoxGeometry(0.02, H, T + 0.04), gold, [W / 2, 0, 0.01]);
      add(pivot, new THREE.BoxGeometry(W, 0.02, T + 0.04), gold, [0, -H / 2, 0.01]);

      // The front pocket, cut in a V, with its folds picked out in gold.
      const notch: [number, number] = [0, H / 2 - 0.544 * H];
      const front = T / 2 + 0.024;
      add(pivot, sheet([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], notch, [-W / 2, H / 2]]), paper, [0, 0, T / 2]);
      seam(pivot, [-W / 2, H / 2], notch, front);
      seam(pivot, [W / 2, H / 2], notch, front);
      seam(pivot, [-W / 2, -H / 2], [-0.13 * W, H / 2 - 0.4032 * H], front);
      seam(pivot, [W / 2, -H / 2], [0.13 * W, H / 2 - 0.4032 * H], front);

      // The card.
      const card = add(pivot, new THREE.BoxGeometry(CARD_W, CARD_H, 0.02), plate, [0, 0, 0]);

      // The flap hangs from the back's top edge and folds down over the front.
      const hinge = new THREE.Group();
      hinge.position.set(0, H / 2, -T / 2);
      pivot.add(hinge);
      const tip: [number, number] = [0, -0.576 * H];
      const flapZ = T + 0.03;
      add(hinge, sheet([[-W / 2, 0], [W / 2, 0], tip]), coal, [0, 0, flapZ]);
      add(hinge, new THREE.BoxGeometry(W, 0.02, flapZ + 0.02), gold, [0, 0.01, (flapZ + 0.02) / 2]);
      for (const z of [flapZ + 0.024, flapZ - 0.004]) {
        seam(hinge, [-W / 2, 0], tip, z);
        seam(hinge, [W / 2, 0], tip, z);
      }
      const seal = add(hinge, new THREE.CylinderGeometry(0.29, 0.29, 0.05, 64), gold, [0, tip[1] + 0.02, flapZ + 0.045]);
      seal.rotation.x = Math.PI / 2;
      add(hinge, new THREE.CircleGeometry(0.2, 48), ink, [0, tip[1] + 0.02, flapZ + 0.072]);

      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      const half = Math.tan((FOV * Math.PI) / 360);
      let unit = 1; // Pixels for one unit of the model, at the model's own depth.
      let visible = true;
      let hovered = false;
      let lift = 0;
      // Where the pointer is over the envelope, -1 to 1 each way, and the eased copy that the model follows.
      const pointer = { x: 0, y: 0 };
      const lean = { x: 0, y: 0 };
      let request = 0;
      const phase = Math.random() * 6000; // So a row of envelopes does not sway as one.

      const draw = (now: number) => {
        const since = openedAt.current === null ? -1 : still.matches ? 99 : (now - openedAt.current) / 1000;
        const flap = easeOut(since / 0.9);
        const rise = easeOut((since - 0.42) / 1.4);
        hinge.rotation.x = -flap * (Math.PI + 0.12);
        card.position.y = rise * RISE;
        lift += ((hovered ? 1 : 0) - lift) * 0.12;
        pivot.scale.setScalar(1 + lift * (since < 0 ? 0.035 : 0));
        // It sways. Open, it turns to face the audience, so the card reads.
        const sway = still.matches ? 0 : Math.sin((now + phase) / 2600);
        // Under the pointer it stops swaying and leans: the corner that is pointed at tips away.
        lean.x += ((hovered ? pointer.x : 0) - lean.x) * 0.09;
        lean.y += ((hovered ? pointer.y : 0) - lean.y) * 0.09;
        const reach = mix(1, 0.45, rise); // Open, it leans less, so the card stays easy to read.
        const turn = sway * mix(0.3, 0.07, rise) * (1 - lift * 0.8) + lean.x * 0.34 * reach;
        const tilt =
          mix(-0.16, -0.04, rise) +
          (still.matches ? 0 : Math.sin((now + phase) / 3400) * 0.02) -
          lean.y * 0.26 * reach;
        pivot.rotation.set(tilt, turn, 0);
        renderer.render(scene, camera);

        letterNode.style.transform =
          `translate(-50%, -50%) rotateX(${-tilt}rad) rotateY(${turn}rad) ` +
          `translate3d(0, ${-card.position.y * unit}px, ${0.012 * unit}px)`;
        letterNode.style.opacity = String(Math.min(1, Math.max(0, (rise - 0.5) / 0.3)));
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
      wake.current = run;

      const resize = () => {
        const { clientWidth, clientHeight } = element;
        if (!clientWidth || !clientHeight) return;
        renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        // Far enough to hold the view's height, and its width.
        const distance = Math.max(VIEW_H / 2 / half, VIEW_W / 2 / (half * camera.aspect));
        camera.position.set(0, CENTER_Y, distance);
        camera.lookAt(0, CENTER_Y, 0);
        camera.updateProjectionMatrix();
        // The words share the camera: the same eye distance, and the same scale.
        unit = clientHeight / (2 * distance * half);
        planeNode.style.perspective = `${distance * unit}px`;
        letterNode.style.top = `${clientHeight / 2 + CENTER_Y * unit}px`;
        letterNode.style.width = `${CARD_W * unit}px`;
        letterNode.style.height = `${CARD_H * unit}px`;
        host.style.setProperty("--w", `${W * unit}px`);
        draw(performance.now());
      };
      const resizes = new ResizeObserver(resize);
      resizes.observe(element);

      const onEnter = () => {
        hovered = true;
      };
      const onLeave = () => {
        hovered = false;
      };
      const onMove = (event: PointerEvent) => {
        if (still.matches) return;
        const box = element.getBoundingClientRect();
        // Measured from the envelope's own centre, which sits low in the box.
        const middle = box.top + box.height * (0.5 + CENTER_Y / VIEW_H);
        pointer.x = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / (box.width * 0.42)));
        pointer.y = Math.max(-1, Math.min(1, (middle - event.clientY) / (box.height * 0.28)));
        hovered = true;
      };
      host.addEventListener("pointerenter", onEnter);
      host.addEventListener("pointerleave", onLeave);
      host.addEventListener("pointermove", onMove);
      const sight = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        run();
      });
      sight.observe(element);
      document.addEventListener("visibilitychange", run);

      resize();
      run();

      stop = () => {
        cancelAnimationFrame(request);
        wake.current = () => {};
        resizes.disconnect();
        sight.disconnect();
        document.removeEventListener("visibilitychange", run);
        host.removeEventListener("pointerenter", onEnter);
        host.removeEventListener("pointerleave", onLeave);
        host.removeEventListener("pointermove", onMove);
        for (const thing of made) thing.dispose();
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
    <span ref={holder} className="envelope-3d">
      <span ref={plane} className="envelope-plane">
        <span ref={letter} className="envelope-letter">
          {children}
        </span>
      </span>
    </span>
  );
}
