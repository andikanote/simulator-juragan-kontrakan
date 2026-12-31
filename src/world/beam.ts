import * as THREE from 'three';

/** Berkas cahaya senter yang terlihat di udara, dan silau di kacanya. Terang di tanahnya dihitung di materials.ts. */
export class Beam {
  private cone; private flare; private mat;
  constructor(scene: THREE.Scene) {
    const L = 7, g = new THREE.CylinderGeometry(1.75, 0.035, L, 28, 1, true).translate(0, L / 2, 0).rotateX(Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vFar; varying vec3 vN, vV; void main() { vFar = position.z / 7.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      // Tepi kerucut dibuat lembut supaya terlihat seperti cahaya di udara, bukan benda padat.
      fragmentShader: 'varying float vFar; varying vec3 vN, vV; void main() { float far = clamp(vFar, 0.0, 1.0), edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.6), a = edge * pow(1.0 - far, 2.4) * smoothstep(0.0, 0.02, far); gl_FragColor = vec4(vec3(1.0, 0.9, 0.68) * a * 0.075, 1.0); }',
    });
    this.cone = new THREE.Mesh(g, this.mat); this.cone.frustumCulled = false; this.cone.renderOrder = 8;
    this.flare = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3d2').multiplyScalar(9) }));
    this.cone.visible = this.flare.visible = false; scene.add(this.cone, this.flare);
  }
  private to = new THREE.Vector3();
  show(on: boolean, at: THREE.Vector3, way: THREE.Vector3, eye: THREE.Vector3) {
    this.cone.visible = this.flare.visible = on && eye.distanceTo(at) < 70;
    if (!this.cone.visible) return;
    this.cone.position.copy(at); this.cone.lookAt(this.to.copy(at).add(way)); this.flare.position.copy(at);
  }
}
