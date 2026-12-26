import * as THREE from "three";
import { INGS, ING_IDS } from "../data/ingredients";
import { RECIPE_IDS } from "../data/recipes";
import type { IngState } from "../types";
import { CHEF_SKINS, PLAYER_COLORS, SKINS, buildCharacter } from "./characters";
import { buildCleanPlate, buildDirtyStack, buildDish, buildIng } from "./food";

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
    if (def.chopTime > 0) states.push("chopped");
    if (def.cookIn.length) states.push("cooked");
    for (const st of states) shoot(`ing:${ing}:${st}`, buildIng(ing, st));
  }
  shoot("ing:burnt", buildIng("meat", "burnt"));
  for (const id of RECIPE_IDS) shoot(`dish:${id}`, buildDish(id), 0.8, 0.5, undefined, 1.0);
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
