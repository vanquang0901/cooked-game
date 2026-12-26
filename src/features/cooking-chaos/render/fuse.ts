import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Gộp lưới theo màu đỉnh.
 *
 * Mọi model trong game ghép từ hàng chục khối nhỏ, mỗi khối một màu, và mỗi khối là một lệnh vẽ riêng
 * (hai lệnh, tính cả lượt vẽ bóng đổ). Số lệnh vẽ, chứ không phải số tam giác, mới là thứ làm CPU bận.
 * Các khối ấy hầu hết dùng material "trơn": chỉ khác nhau ở màu. Chép màu xuống từng đỉnh là chúng dùng
 * chung được một material, và gộp được thành một lưới, một lệnh vẽ, mà hình trên màn không đổi.
 */

const paints = new Map<boolean, THREE.MeshLambertMaterial>();

/** Material tô theo màu đỉnh, dùng chung cho mọi lưới đã gộp. */
function paint(flat: boolean) {
  let m = paints.get(flat);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: flat });
    m.userData.shared = true;
    paints.set(flat, m);
  }
  return m;
}

/** Material trơn: Lambert đặc, không texture, không phát sáng, nên chỉ còn màu là khác nhau. */
function plain(m: THREE.Material | THREE.Material[]): m is THREE.MeshLambertMaterial {
  if (Array.isArray(m)) return false;
  const l = m as THREE.MeshLambertMaterial;
  if (!l.isMeshLambertMaterial || l.userData.shared !== true) return false;
  if (l.transparent || l.opacity < 1 || l.side !== THREE.FrontSide || l.vertexColors) return false;
  if (l.map || l.alphaMap || l.emissiveMap || l.clippingPlanes?.length) return false;
  return l.emissive.r === 0 && l.emissive.g === 0 && l.emissive.b === 0;
}

/** Phép lật gương đảo chiều quay của tam giác: đổi chỗ hai đỉnh để mặt ngoài vẫn là mặt ngoài. */
function flipWinding(g: THREE.BufferGeometry) {
  for (const attr of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const a = attr.array;
    const n = attr.itemSize;
    for (let i = 0; i + 3 * n <= a.length; i += 3 * n) {
      for (let k = 0; k < n; k++) {
        const t = a[i + n + k];
        a[i + n + k] = a[i + 2 * n + k];
        a[i + 2 * n + k] = t;
      }
    }
  }
}

/** Bản sao hình học của một lưới, đặt theo `rel` và tô màu của material xuống từng đỉnh. */
function stamp(mesh: THREE.Mesh, color: THREE.Color, rel: THREE.Matrix4) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(rel);
  if (rel.determinant() < 0) flipWinding(g);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Gộp mọi lưới trơn nằm dưới `root` thành vài lưới tô màu theo đỉnh, gắn thẳng vào `root`.
 *
 * - Nhánh con trong `keep` có chuyển động riêng (đầu, đuôi, mắt chớp...): để nguyên, không gộp vào.
 * - Lưới có texture, trong suốt, phát sáng, lưới đang ẩn và lưới còn mang nhánh con: cũng để nguyên.
 * - Lưới đổ bóng và lưới không đổ bóng được gộp riêng, để bóng trên màn không đổi.
 *
 * Trả về các lưới vừa tạo. Hình học của chúng là của riêng `root`: ai dựng thì người đó hủy.
 */
export function fuse(root: THREE.Object3D, keep: Iterable<THREE.Object3D | null | undefined> = []): THREE.Mesh[] {
  const skip = new Set<THREE.Object3D>();
  for (const k of keep) if (k) skip.add(k);
  const buckets = new Map<string, { flat: boolean; cast: boolean; receive: boolean; list: THREE.BufferGeometry[] }>();
  const done: THREE.Mesh[] = [];

  const visit = (node: THREE.Object3D, rel: THREE.Matrix4) => {
    for (const child of [...node.children]) {
      if (skip.has(child) || !child.visible) continue;
      child.updateMatrix();
      const m = new THREE.Matrix4().multiplyMatrices(rel, child.matrix);
      const mesh = child as THREE.Mesh;
      const solid = mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !(mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh;
      if (solid && child.children.length === 0 && plain(mesh.material)) {
        const flat = mesh.material.flatShading;
        const key = `${flat}|${mesh.castShadow}|${mesh.receiveShadow}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = { flat, cast: mesh.castShadow, receive: mesh.receiveShadow, list: [] }));
        b.list.push(stamp(mesh, mesh.material.color, m));
        done.push(mesh);
        continue;
      }
      visit(child, m);
    }
  };
  visit(root, new THREE.Matrix4());

  const out: THREE.Mesh[] = [];
  for (const b of buckets.values()) {
    const merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    if (!merged) continue;
    if (b.list.length > 1) for (const g of b.list) g.dispose();
    const mesh = new THREE.Mesh(merged, paint(b.flat));
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    out.push(mesh);
  }
  // Chỉ gỡ lưới gốc khi đã có lưới gộp thay thế, rồi dọn các nhóm rỗng còn sót lại.
  if (out.length === 0) return out;
  for (const mesh of done) {
    let parent = mesh.parent;
    mesh.removeFromParent();
    while (parent && parent !== root && !skip.has(parent) && (parent as THREE.Group).isGroup && parent.children.length === 0) {
      const up: THREE.Object3D | null = parent.parent;
      parent.removeFromParent();
      parent = up;
    }
  }
  for (const mesh of out) root.add(mesh);
  return out;
}

const models = new Map<string, { model: THREE.Object3D; own: THREE.BufferGeometry[] }>();

/**
 * Model đã gộp của một món đồ. Mỗi `key` chỉ dựng và gộp một lần; các lần sau trả về bản sao dùng chung
 * hình học, nên một bếp đầy đĩa và nguyên liệu cũng chỉ tốn một, hai lệnh vẽ cho mỗi món.
 */
export function fused<T extends THREE.Object3D>(key: string, build: () => T): T {
  let entry = models.get(key);
  if (!entry) {
    const model = build();
    const own = fuse(model).map((m) => m.geometry);
    // Nhiều bản sao dùng chung hình học này: đánh dấu để không bản sao nào tự hủy nó, `dropFused` mới là nơi hủy.
    for (const g of own) g.userData.shared = true;
    models.set(key, (entry = { model, own }));
  }
  return entry.model.clone() as T;
}

/** Hủy mọi bản mẫu đã gộp. Gọi khi rời màn chơi, lúc không còn bản sao nào trên sân, để bộ nhớ không phình dần. */
export function dropFused() {
  for (const { own } of models.values()) for (const g of own) g.dispose();
  models.clear();
}
