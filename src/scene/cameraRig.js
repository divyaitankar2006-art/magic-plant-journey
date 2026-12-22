import * as THREE from 'three';

const PRESETS = {
  menu: {
    pos: new THREE.Vector3(5.8, 3.3, 8.8),
    target: new THREE.Vector3(0.0, 1.85, 0.0),
    fov: 44,
    autoOrbit: true,
    orbitRadius: 9.8,
    orbitHeight: 3.4,
    orbitSpeed: 0.14,
  },
  plant: {
    pos: new THREE.Vector3(2.8, 3.55, 5.15),
    target: new THREE.Vector3(0.0, 0.72, 0.0),
    fov: 42,
    autoOrbit: false,
  },
  care: {
    pos: new THREE.Vector3(3.4, 3.7, 6.2),
    target: new THREE.Vector3(0.15, 1.15, 0.0),
    fov: 44,
    autoOrbit: false,
  },
  roots: {
    pos: new THREE.Vector3(0.25, 0.88, 3.9),
    target: new THREE.Vector3(0.0, 0.42, 0.0),
    fov: 40,
    autoOrbit: false,
  },
  grow: {
    pos: new THREE.Vector3(2.35, 2.25, 5.85),
    target: new THREE.Vector3(0.0, 1.32, 0.0),
    fov: 45,
    autoOrbit: false,
  },
  growHigh: {
    pos: new THREE.Vector3(3.15, 3.1, 7.25),
    target: new THREE.Vector3(0.0, 1.9, 0.0),
    fov: 46,
    autoOrbit: false,
  },
  anatomy: {
    pos: new THREE.Vector3(2.45, 2.55, 6.45),
    target: new THREE.Vector3(0.0, 1.55, 0.0),
    fov: 45,
    autoOrbit: false,
  },
  lifecycle: {
    pos: new THREE.Vector3(4.2, 3.9, 8.2),
    target: new THREE.Vector3(0.0, 1.65, 0.0),
    fov: 46,
    autoOrbit: true,
    orbitRadius: 8.6,
    orbitHeight: 3.85,
    orbitSpeed: 0.06,
  },
  celebrate: {
    pos: new THREE.Vector3(3.4, 2.85, 6.8),
    target: new THREE.Vector3(0.0, 1.65, 0.0),
    fov: 45,
    autoOrbit: true,
    orbitRadius: 7.4,
    orbitHeight: 3.1,
    orbitSpeed: 0.24,
  },
};

export class CameraRig {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.currentPos = PRESETS.menu.pos.clone();
    this.desiredPos = PRESETS.menu.pos.clone();
    this.currentTarget = PRESETS.menu.target.clone();
    this.desiredTarget = PRESETS.menu.target.clone();
    this.desiredFov = PRESETS.menu.fov;

    this.presetName = 'menu';
    this.autoOrbit = true;
    this.orbitAngle = 0.62;
    this.orbitRadius = 9.8;
    this.orbitHeight = 3.9;
    this.orbitSpeed = 0.14;

    // Gentle user spherical offset layered on top of presets
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
    this.userZoom = 1.0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.pointerMoved = false;

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);
    this._bindEvents();
  }

  _bindEvents() {
    this.onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.dragging = true;
      this.pointerMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };
    this.onPointerMove = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.pointerMoved = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.autoOrbit) {
        this.orbitAngle -= dx * 0.005;
      } else {
        this.userYawOffset = THREE.MathUtils.clamp(this.userYawOffset - dx * 0.0055, -0.95, 0.95);
      }
      this.userPitchOffset = THREE.MathUtils.clamp(this.userPitchOffset + dy * 0.004, -0.25, 0.42);
    };
    this.onPointerUp = () => {
      this.dragging = false;
    };
    this.onWheel = (e) => {
      if (e.target !== this.domElement) return;
      this.userZoom = THREE.MathUtils.clamp(this.userZoom + e.deltaY * 0.00075, 0.72, 1.38);
    };

    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  setPreset(name, instant = false) {
    const p = PRESETS[name] || PRESETS.care;
    this.presetName = name;
    this.autoOrbit = Boolean(p.autoOrbit);
    if (p.autoOrbit) {
      this.orbitRadius = p.orbitRadius || 8.5;
      this.orbitHeight = p.orbitHeight || 3.8;
      this.orbitSpeed = p.orbitSpeed || 0.1;
    } else {
      this.desiredPos.copy(p.pos);
    }
    this.desiredTarget.copy(p.target);
    this.desiredFov = p.fov;
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
    this.userZoom = 1.0;

    if (instant) {
      if (this.autoOrbit) {
        this.desiredPos.set(
          Math.sin(this.orbitAngle) * this.orbitRadius,
          this.orbitHeight,
          Math.cos(this.orbitAngle) * this.orbitRadius
        );
      }
      this.currentPos.copy(this.desiredPos);
      this.currentTarget.copy(this.desiredTarget);
      this.camera.position.copy(this.currentPos);
      this.camera.fov = this.desiredFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentTarget);
    }
  }

  /** Smoothly tracks vertical growth height during Stage 3 */
  adjustForPlantHeight(growthProgress) {
    if (this.presetName !== 'grow' && this.presetName !== 'growHigh') return;
    const t = THREE.MathUtils.clamp(growthProgress, 0, 1);
    const zBase = THREE.MathUtils.lerp(4.45, 7.25, t);
    const yBase = THREE.MathUtils.lerp(1.25, 3.05, t);
    const xBase = THREE.MathUtils.lerp(0.55, 2.85, t);
    const targetY = THREE.MathUtils.lerp(0.52, 1.92, t);
    this.desiredPos.set(xBase, yBase, zBase);
    this.desiredTarget.set(0.0, targetY, 0.0);
  }

  update(dt) {
    if (this.autoOrbit) {
      if (!this.dragging) {
        this.orbitAngle += this.orbitSpeed * dt;
      }
      const r = this.orbitRadius * this.userZoom;
      const h = THREE.MathUtils.clamp(this.orbitHeight + this.userPitchOffset * 3.0, 1.8, 7.5);
      this.desiredPos.set(
        Math.sin(this.orbitAngle) * r,
        h,
        Math.cos(this.orbitAngle) * r
      );
    }

    // Apply user yaw/pitch/zoom around target
    let finalDesired = this.desiredPos.clone();
    if (!this.autoOrbit) {
      const offset = finalDesired.sub(this.desiredTarget);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += this.userYawOffset;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi - this.userPitchOffset, 0.35, 1.46);
      spherical.radius = THREE.MathUtils.clamp(spherical.radius * this.userZoom, 2.8, 13.5);
      finalDesired = new THREE.Vector3().setFromSpherical(spherical).add(this.desiredTarget);
      finalDesired.y = Math.max(finalDesired.y, 0.55);
    }

    const alpha = 1 - Math.exp(-dt * 4.2);
    this.currentPos.lerp(finalDesired, alpha);
    this.currentTarget.lerp(this.desiredTarget, alpha);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);

    if (Math.abs(this.camera.fov - this.desiredFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.desiredFov, alpha);
      this.camera.updateProjectionMatrix();
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
