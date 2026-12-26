import * as THREE from "three";

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
}

export interface Puff {
  x: number;
  y: number;
  z: number;
  color: number;
  count?: number;
  speed?: number;
  up?: number;
  size?: number;
  life?: number;
  gravity?: number;
  grow?: number;
  spread?: number;
  drag?: number;
}

const MAX = 420;

/** Hạt hiệu ứng: một InstancedMesh duy nhất cho khói, vụn thái, bong bóng, tia lấp lánh. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private list: P[] = [];
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 5;
    this.mesh.setColorAt(0, this.color.set(0xffffff));
  }

  puff(o: Puff) {
    const n = o.count ?? 6;
    this.color.set(o.color);
    for (let i = 0; i < n; i++) {
      if (this.list.length >= MAX) this.list.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (o.speed ?? 1) * (0.5 + Math.random() * 0.7);
      const spread = o.spread ?? 0.08;
      this.list.push({
        x: o.x + (Math.random() - 0.5) * spread * 2,
        y: o.y + (Math.random() - 0.5) * spread,
        z: o.z + (Math.random() - 0.5) * spread * 2,
        vx: Math.cos(a) * sp,
        vy: (o.up ?? 1) * (0.6 + Math.random() * 0.7),
        vz: Math.sin(a) * sp,
        life: 0,
        max: (o.life ?? 0.6) * (0.7 + Math.random() * 0.6),
        size: (o.size ?? 0.06) * (0.7 + Math.random() * 0.6),
        grow: o.grow ?? 0,
        gravity: o.gravity ?? 0,
        drag: o.drag ?? 1.5,
        r: this.color.r,
        g: this.color.g,
        b: this.color.b,
      });
    }
  }

  clear() {
    this.list.length = 0;
    this.mesh.count = 0;
  }

  update(dt: number) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.list.splice(i, 1);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (const p of this.list) {
      const t = p.life / p.max;
      // Phồng lên rồi teo dần: thay cho việc làm mờ từng hạt.
      const s = (p.size + p.grow * t) * Math.min(1, t * 8) * (1 - t * t);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(Math.max(0.0001, s));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n, this.dummy.matrix);
      this.mesh.setColorAt(n, this.color.setRGB(p.r, p.g, p.b));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
