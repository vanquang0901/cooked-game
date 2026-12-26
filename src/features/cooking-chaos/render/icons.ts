import * as THREE from "three";
import { INGS, ING_IDS, WARE_IDS } from "../data/ingredients";
import { RECIPE_IDS } from "../data/recipes";
import type { IngState, Station } from "../types";
import { CHEF_SKINS, PLAYER_COLORS, SKINS, buildCharacter } from "./characters";
import { buildCleanPlate, buildDirtyStack, buildDish, buildIng } from "./food";
import { buildStation } from "./stations";

export interface IconSet {
  url: Record<string, string>;
  canvas: Record<string, HTMLCanvasElement>;
}

/**
 * Chụp chính các model 3D thành icon 2D cho HUD, thực đơn và bong bóng trên bếp.
 * Nhờ vậy icon luôn khớp với món đồ trong game mà không cần vẽ tay bộ asset thứ hai.
 */
export function bakeIcons(size = 160): IconSet {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe6c9, 2.0));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(2, 5, 4);
  scene.add(key);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  const set: IconSet = { url: {}, canvas: {} };
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const sphere = new THREE.Sphere();

  const shoot = (name: string, obj: THREE.Object3D, pitch = 0.82, yaw = 0.45, focus?: THREE.Object3D, pad = 1.08) => {
    scene.add(obj);
    obj.updateMatrixWorld(true);
    box.setFromObject(focus ?? obj);
    box.getCenter(center);
    box.getBoundingSphere(sphere);
    const r = sphere.radius * pad;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.position.set(
      center.x + Math.sin(yaw) * Math.cos(pitch) * 10,
      center.y + Math.sin(pitch) * 10,
      center.z + Math.cos(yaw) * Math.cos(pitch) * 10,
    );
    cam.lookAt(center);
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    const out = document.createElement("canvas");
    out.width = out.height = size;
    out.getContext("2d")!.drawImage(canvas, 0, 0);
    set.canvas[name] = out;
    set.url[name] = out.toDataURL("image/png");
    scene.remove(obj);
  };

  for (const ing of ING_IDS) {
    const def = INGS[ing];
    const states: IngState[] = ["raw"];
    if (def.prep) states.push("chopped");
    if (def.cookIn.length) states.push("cooked");
    for (const st of states) shoot(`ing:${ing}:${st}`, buildIng(ing, st));
  }
  shoot("ing:burnt", buildIng("meat", "burnt"));
  for (const id of RECIPE_IDS) shoot(`dish:${id}`, buildDish(id), 0.8, 0.5, undefined, 1.0);
  // Trạm bếp: để thẻ giới thiệu vùng đất và màn chơi chỉ cho người chơi dụng cụ mới trông ra sao.
  const stationIcon = (name: string, spec: Partial<Station>) => {
    const st: Station = { id: 0, kind: "counter", c: 0, r: 0, face: 0, item: null, ing: null, ware: null, bare: false, dir: -1, contents: [], cook: 0, cookState: "idle", dirty: 0, wash: 0, clean: 0, ...spec };
    const v = buildStation(st);
    const g = new THREE.Group();
    g.add(v.fixed, v.live);
    shoot(`station:${name}`, g, 0.62, 0.55, undefined, 1.0);
    g.traverse((n) => {
      const m = n as THREE.Mesh;
      if (m.isMesh && !m.geometry.userData.shared) m.geometry.dispose();
    });
  };
  for (const ware of WARE_IDS) stationIcon(ware, { kind: "stove", ware });
  for (const kind of ["board", "grinder", "mortar"] as const) stationIcon(kind, { kind });
  stationIcon("belt", { kind: "belt", dir: 1 });

  // Ba biểu tượng nhắc việc vẽ thẳng bằng canvas 2D.
  const draw = (name: string, paint: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    const out = document.createElement("canvas");
    out.width = out.height = size;
    const ctx = out.getContext("2d")!;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    paint(ctx, size);
    set.canvas[name] = out;
    set.url[name] = out.toDataURL("image/png");
  };
  const badge = (ctx: CanvasRenderingContext2D, s: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fffaf0";
    ctx.fillStyle = "#fffaf0";
    ctx.lineWidth = s * 0.085;
  };
  draw("ui:flip", (ctx, s) => {
    badge(ctx, s, "#ee5a3a");
    // Hai mũi tên cong đuổi nhau: lật mặt.
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.translate(s / 2, s / 2);
      ctx.rotate(turn);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, Math.PI * 1.1, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.27, -s * 0.2);
      ctx.lineTo(s * 0.12, -s * 0.21);
      ctx.lineTo(s * 0.25, -s * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  });
  draw("ui:power", (ctx, s) => {
    badge(ctx, s, "#3d8bd6");
    ctx.beginPath();
    ctx.arc(s / 2, s * 0.53, s * 0.2, -Math.PI * 0.28, Math.PI * 1.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s / 2, s * 0.24);
    ctx.lineTo(s / 2, s * 0.5);
    ctx.stroke();
  });
  draw("ui:fan", (ctx, s) => {
    badge(ctx, s, "#ff9f43");
    // Cái quạt nan: mặt quạt xòe và cán.
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.62);
    ctx.arc(s * 0.5, s * 0.62, s * 0.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.6);
    ctx.lineTo(s * 0.5, s * 0.8);
    ctx.stroke();
  });

  draw("ui:wrench", (ctx, s) => {
    badge(ctx, s, "#3d9be0");
    // Cờ lê: cán chéo, đầu ngàm chữ C.
    ctx.lineWidth = s * 0.11;
    ctx.beginPath();
    ctx.moveTo(s * 0.33, s * 0.69);
    ctx.lineTo(s * 0.58, s * 0.42);
    ctx.stroke();
    ctx.lineWidth = s * 0.085;
    ctx.beginPath();
    ctx.arc(s * 0.64, s * 0.36, s * 0.115, Math.PI * 0.05, Math.PI * 1.45);
    ctx.stroke();
  });

  shoot("plate:clean", buildCleanPlate(), 0.95, 0.3);
  shoot("plate:dirty", buildDirtyStack(1), 0.95, 0.3);

  [...CHEF_SKINS, "raccoon"].forEach((id) => {
    const rig = buildCharacter(SKINS[id], id === "raccoon" ? {} : { hat: true, scarf: PLAYER_COLORS[0], apron: true });
    shoot(`chef:${id}`, rig.root, 0.16, 0.38, rig.head, 0.98);
    const full = buildCharacter(SKINS[id], id === "raccoon" ? { sack: true } : { hat: true, scarf: PLAYER_COLORS[0], apron: true });
    shoot(`full:${id}`, full.root, 0.3, 0.45, undefined, 0.92);
  });

  renderer.dispose();
  renderer.forceContextLoss();
  return set;
}
