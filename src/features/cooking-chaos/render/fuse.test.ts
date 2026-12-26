import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { dropFused, fuse, fused } from "./fuse";
import { at, ball, box, group, mat, shadows } from "./kit";

const tris = (m: THREE.Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;

function meshes(root: THREE.Object3D) {
  const out: THREE.Mesh[] = [];
  root.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) out.push(n as THREE.Mesh);
  });
  return out;
}

/** Hộp bao của cả model, tính trong hệ tọa độ thế giới. */
function bounds(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

describe("fuse", () => {
  it("gộp các khối một màu thành một lưới, giữ nguyên số tam giác và hình bao", () => {
    const model = group(at(box(1, 0.2, 1, 0xff0000), 0, 0.1, 0), at(ball(0.3, 0x00ff00), 0.4, 0.5, 0), at(box(0.2, 0.6, 0.2, 0x0000ff), -0.3, 0.3, 0.2, 0, 0.7, 0));
    const before = meshes(model);
    const total = before.reduce((n, m) => n + tris(m), 0);
    const box0 = bounds(model);

    const out = fuse(model);

    expect(out).toHaveLength(1);
    expect(meshes(model)).toEqual(out);
    expect(tris(out[0])).toBe(total);
    const box1 = bounds(model);
    expect(box1.min.distanceTo(box0.min)).toBeLessThan(1e-5);
    expect(box1.max.distanceTo(box0.max)).toBeLessThan(1e-5);
  });

  it("chép màu của material xuống từng đỉnh", () => {
    const model = group(box(1, 1, 1, 0xff8000, 0), at(box(1, 1, 1, 0x2040ff, 0), 2, 0, 0));
    const [mesh] = fuse(model);
    const color = mesh.geometry.attributes.color;
    const pos = mesh.geometry.attributes.position;
    const orange = mat(0xff8000).color;
    const blue = mat(0x2040ff).color;
    expect((mesh.material as THREE.MeshLambertMaterial).vertexColors).toBe(true);
    for (let i = 0; i < pos.count; i++) {
      const want = pos.getX(i) < 1 ? orange : blue;
      expect(color.getX(i)).toBeCloseTo(want.r, 5);
      expect(color.getY(i)).toBeCloseTo(want.g, 5);
      expect(color.getZ(i)).toBeCloseTo(want.b, 5);
    }
  });

  it("giữ mặt ngoài hướng ra ngoài khi khối bị lật gương", () => {
    const part = box(1, 1, 1, 0xffffff, 0);
    part.scale.x = -1;
    const [mesh] = fuse(group(part));
    const pos = mesh.geometry.attributes.position;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      const centre = a.clone().add(b).add(c).divideScalar(3);
      // Khối đặt quanh gốc tọa độ: pháp tuyến của mặt ngoài phải chỉ ra xa tâm.
      expect(face.dot(centre)).toBeGreaterThan(0);
    }
  });

  it("để nguyên lưới phát sáng, trong suốt, có texture và lưới đang ẩn", () => {
    const glow = box(1, 1, 1, mat(0xffaa00, { emissive: 0xffaa00 }));
    const glass = box(1, 1, 1, mat(0xffffff, { opacity: 0.5 }));
    const own = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const hidden = box(1, 1, 1, 0x123456);
    hidden.visible = false;
    const model = group(glow, glass, own, hidden, box(1, 1, 1, 0xff0000), box(2, 1, 1, 0x00ff00));
    const out = fuse(model);
    expect(out).toHaveLength(1);
    for (const m of [glow, glass, own, hidden]) expect(m.parent).toBe(model);
    expect(model.children).toHaveLength(5);
  });

  it("không đụng vào nhánh có chuyển động riêng", () => {
    const head = group(ball(0.2, 0xffcc99), at(ball(0.05, 0x000000), 0.1, 0, 0.18));
    const body = group(ball(0.3, 0x3366ff), at(box(0.2, 0.1, 0.1, 0xffffff), 0, 0, 0.3), head);
    const out = fuse(body, [head]);
    expect(out).toHaveLength(1);
    expect(head.parent).toBe(body);
    expect(meshes(head)).toHaveLength(2);
    expect(body.children).toHaveLength(2);
  });

  it("gộp riêng lưới đổ bóng và lưới không đổ bóng, và dọn các nhóm rỗng", () => {
    const quiet = box(1, 0.02, 1, 0x999999);
    const model = group(shadows(group(box(1, 1, 1, 0xff0000), at(box(1, 1, 1, 0x00ff00), 1, 0, 0))), group(quiet));
    const out = fuse(model);
    expect(out.map((m) => m.castShadow).sort()).toEqual([false, true]);
    expect(model.children).toEqual(out);
  });

  it("không có gì để gộp thì giữ nguyên cây", () => {
    const glow = box(1, 1, 1, mat(0xffaa00, { emissive: 0xffaa00 }));
    const model = group(glow);
    expect(fuse(model)).toEqual([]);
    expect(model.children).toEqual([glow]);
  });
});

describe("fused", () => {
  it("dựng một lần rồi phát bản sao dùng chung hình học", () => {
    dropFused();
    let built = 0;
    const build = () => {
      built++;
      return group(box(1, 1, 1, 0xff0000), at(ball(0.3, 0xffffff), 0, 1, 0));
    };
    const a = fused("test:model", build);
    const b = fused("test:model", build);
    expect(built).toBe(1);
    expect(a).not.toBe(b);
    const [ma] = meshes(a);
    const [mb] = meshes(b);
    expect(ma.geometry).toBe(mb.geometry);
    expect(ma.geometry.userData.shared).toBe(true);

    a.position.set(5, 0, 0);
    expect(b.position.x).toBe(0);
  });

  it("dropFused hủy hình học của bản mẫu và dựng lại ở lần gọi sau", () => {
    dropFused();
    let built = 0;
    const build = () => {
      built++;
      return group(box(1, 1, 1, 0xff0000), box(2, 1, 1, 0x00ff00));
    };
    const [mesh] = meshes(fused("test:drop", build));
    let disposed = 0;
    mesh.geometry.addEventListener("dispose", () => disposed++);
    dropFused();
    expect(disposed).toBe(1);
    fused("test:drop", build);
    expect(built).toBe(2);
  });
});
