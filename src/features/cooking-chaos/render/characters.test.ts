import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CHEF_SKINS, CharAnim, SKINS, buildCharacter, fuseRig, type Pose, type Rig } from "./characters";
import { aimSleeve } from "./noel";

const OPTS = { hat: true, scarf: 0xee5a3a, apron: true, ring: 0xee5a3a };
const POSES: Pose[] = ["idle", "carry", "chop", "wash", "cheer", "dizzy", "sneak"];

function meshes(root: THREE.Object3D) {
  const out: THREE.Mesh[] = [];
  root.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) out.push(n as THREE.Mesh);
  });
  return out;
}

/** `part` có còn nằm trong cây của `root` không. */
function attached(part: THREE.Object3D | null, root: THREE.Object3D) {
  for (let n = part; n; n = n.parent) if (n === root) return true;
  return false;
}

function parts(rig: Rig) {
  return [rig.body, rig.head, rig.handL, rig.handR, rig.footL, rig.footR, rig.hold, ...rig.eyes];
}

describe("đầu bếp chọn được", () => {
  it("mỗi mã trong danh sách chọn là một nhân vật riêng, có tên và mô tả", () => {
    expect(new Set(CHEF_SKINS).size).toBe(CHEF_SKINS.length);
    for (const id of CHEF_SKINS) {
      expect(SKINS[id]?.id).toBe(id);
      expect(SKINS[id].name.length).toBeGreaterThan(0);
      expect(SKINS[id].title.length).toBeGreaterThan(0);
    }
    expect(CHEF_SKINS).toContain("dudu");
    expect(CHEF_SKINS).toContain("bubu");
  });

  it.each(CHEF_SKINS)("%s: dựng đủ bộ phận, gộp lưới xong vẫn còn nguyên và cử động được", (id) => {
    const rig = fuseRig(buildCharacter(SKINS[id], OPTS));
    for (const part of parts(rig)) expect(attached(part, rig.root)).toBe(true);
    expect(rig.eyes).toHaveLength(2);
    expect(rig.ring).not.toBeNull();

    const anim = new CharAnim();
    for (const pose of POSES) {
      for (let i = 0; i < 30; i++) anim.update(rig, 1 / 60, pose === "idle" ? 3 : 0, pose, pose === "idle" && i > 20);
      rig.root.updateMatrixWorld(true);
      for (const part of parts(rig)) {
        expect(part.matrixWorld.elements.every(Number.isFinite)).toBe(true);
      }
    }
  });
});

describe("đôi gấu Noel", () => {
  it.each(["dudu", "bubu"])("%s mặc đồ riêng: có chóp mũ rủ, đuôi và tay áo, mỗi bàn tay gộp còn một lưới", (id) => {
    const rig = fuseRig(buildCharacter(SKINS[id], OPTS));
    expect(rig.sleeved).toBe(true);
    expect(attached(rig.plume, rig.head)).toBe(true);
    expect(attached(rig.tail, rig.body)).toBe(true);
    expect(meshes(rig.handL)).toHaveLength(1);
    expect(meshes(rig.handR)).toHaveLength(1);
    expect(meshes(rig.plume!)).toHaveLength(1);
    // Thân, đầu, chóp mũ, đuôi, hai mắt, hai tay, hai chân, cộng vòng và mũi tên dưới chân.
    expect(meshes(rig.root).length).toBeLessThanOrEqual(12);
  });

  it("đầu bếp thường không có chóp mũ hay tay áo", () => {
    const rig = buildCharacter(SKINS.cat, OPTS);
    expect(rig.plume).toBeNull();
    expect(rig.sleeved).toBe(false);
  });

  it("đầu dáng bánh bao: bè ngang hơn chiều cao, hai má phình ở nửa dưới, mặt mũi nằm sát mặt đầu", () => {
    const rig = buildCharacter(SKINS.dudu);
    rig.root.updateMatrixWorld(true);
    const skull = rig.head.children[0] as THREE.Mesh;
    const pos = skull.geometry.attributes.position;
    const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
    const size = box.getSize(new THREE.Vector3());
    expect(size.x / size.y).toBeGreaterThan(1.15);
    expect(size.x / size.y).toBeLessThan(1.4);
    // Chỗ rộng nhất nằm dưới tâm đầu.
    let widest = 0;
    let at = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) > widest) {
        widest = Math.abs(pos.getX(i));
        at = pos.getY(i);
      }
    }
    expect(at).toBeLessThan(0);
    // Pháp tuyến là vectơ đơn vị hướng ra ngoài.
    const nor = skull.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const n = new THREE.Vector3().fromBufferAttribute(nor, i);
      expect(n.length()).toBeCloseTo(1, 4);
      expect(n.dot(new THREE.Vector3().fromBufferAttribute(pos, i))).toBeGreaterThan(0);
    }
    // Hai mắt bám trên mặt trước của đầu chứ không lơ lửng hay chìm hẳn vào trong.
    const ray = new THREE.Raycaster();
    for (const eye of rig.eyes) {
      const p = eye.getWorldPosition(new THREE.Vector3());
      ray.set(new THREE.Vector3(p.x, p.y, 2), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(skull)[0];
      expect(Math.abs(hit.point.z - p.z)).toBeLessThan(0.02);
    }
  });

  it("hai bạn gấu to hơn đầu bếp thường khi vào bếp", () => {
    expect(SKINS.dudu.scale).toBeGreaterThan(1);
    expect(SKINS.bubu.scale).toBe(SKINS.dudu.scale);
    expect(SKINS.cat.scale).toBeUndefined();
  });

  it("chóp mũ của hai bạn đổ về hai phía ngược nhau và đung đưa quanh góc nghỉ", () => {
    const dudu = buildCharacter(SKINS.dudu);
    const bubu = buildCharacter(SKINS.bubu);
    // Quả bông của Dudu nằm bên trái đầu, của Bubu nằm bên phải, như trong tranh.
    const side = (rig: Rig) => {
      rig.root.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(rig.plume!).getCenter(new THREE.Vector3()).x;
    };
    expect(side(dudu)).toBeLessThan(-0.1);
    expect(side(bubu)).toBeGreaterThan(0.1);
    const rest = dudu.plume!.userData.rest as number;

    const anim = new CharAnim();
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 240; i++) {
      anim.update(dudu, 1 / 60, 3, "idle");
      min = Math.min(min, dudu.plume!.rotation.z);
      max = Math.max(max, dudu.plume!.rotation.z);
    }
    expect(min).toBeLessThan(rest);
    expect(max).toBeGreaterThan(rest);
    expect(max - min).toBeLessThan(0.8);
  });

  it("tay áo luôn chỉ về phía vai dù bàn tay ở đâu", () => {
    const hand = new THREE.Object3D();
    for (const [x, y, z] of [
      [-0.33, 0.42, 0.05],
      [0.2, 0.47, 0.4],
      [0.46, 0.95, 0.02],
    ]) {
      hand.position.set(x, y, z);
      const sx = Math.sign(x) * 0.17;
      aimSleeve(hand, sx, 0.46);
      const sleeve = new THREE.Vector3(1, 0, 0).applyQuaternion(hand.quaternion);
      const want = new THREE.Vector3(sx - x, 0.46 - y, -z).normalize();
      expect(sleeve.distanceTo(want)).toBeLessThan(1e-6);
    }
  });
});
