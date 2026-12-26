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
    pos: new THREE.Vector3(4.2, 3.2, 8.2),
    target: new THREE.Vector3(0.0, 1.88, 0.0),
    fov: 46,
    autoOrbit: true,
    orbitRadius: 8.6,
    orbitHeight: 3.2,
    orbitSpeed: 0.06,
  },
  celebrate: {
    pos: new THREE.Vector3(3.4, 2.7, 6.8),
    target: new THREE.Vector3(0.0, 1.82, 0.0),
    fov: 45,
    autoOrbit: true,
    orbitRadius: 7.4,
    orbitHeight: 2.7,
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
    this.aspect = camera.aspect || (window.innerWidth / Math.max(1, window.innerHeight));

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

    // Multi-touch pinch-to-zoom tracking
    this.activePointers = new Map();
    this.pinchDist = 0;

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);
    this._bindEvents();
  }

  setViewportAspect(aspect) {
    if (Number.isFinite(aspect) && aspect > 0.1) {
      this.aspect = aspect;
    }
  }

  /**
   * Computes adaptive FOV and radial distance multiplier for narrow/portrait screens.
   * For desktop & laptop landscape (aspect >= 1.25), returns exact preset values unchanged!
   */
  _computeResponsiveFraming(baseFov) {
    const aspect = Math.max(0.35, this.aspect || 1.77);
    if (aspect >= 1.25) {
      return { fov: baseFov, distScale: 1.0 };
    }
    const hFovRef = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) * 1.25);
    const neededVFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hFovRef / 2) / aspect));
    const fov = Math.min(60, Math.max(baseFov, neededVFov));
    const hFovNow = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * aspect);
    const maxPull = this.autoOrbit ? 1.48 : 1.78;
    const distScale = THREE.MathUtils.clamp(Math.tan(hFovRef / 2) / Math.tan(hFovNow / 2), 1.0, maxPull);
    return { fov, distScale };
  }

  _bindEvents() {
    this.onPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.dragging = true;
        this.pointerMoved = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.pinchDist = 0;
      } else if (this.activePointers.size === 2) {
        this.pointerMoved = true;
        const pts = [...this.activePointers.values()];
        this.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };
    this.onPointerMove = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Smooth two-finger pinch-to-zoom on tablets & phones
      if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchDist > 8 && dist > 8) {
          const ratio = this.pinchDist / dist;
          this.userZoom = THREE.MathUtils.clamp(this.userZoom * ratio, 0.72, 1.42);
        }
        this.pinchDist = dist;
        this.pointerMoved = true;
        return;
      }

      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === 'touch' ? 6 : 3)) {
        this.pointerMoved = true;
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.autoOrbit) {
        this.orbitAngle -= dx * 0.005;
      } else {
        this.userYawOffset = THREE.MathUtils.clamp(this.userYawOffset - dx * 0.0055, -0.95, 0.95);
      }
      this.userPitchOffset = THREE.MathUtils.clamp(this.userPitchOffset + dy * 0.004, -0.25, 0.42);
    };
    this.onPointerUp = (e) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.pinchDist = 0;
      }
      if (this.activePointers.size === 0) {
        this.dragging = false;
      } else {
        const [rem] = this.activePointers.values();
        this.lastX = rem.x;
        this.lastY = rem.y;
      }
    };
    this.onWheel = (e) => {
      if (e.target !== this.domElement) return;
      this.userZoom = THREE.MathUtils.clamp(this.userZoom + e.deltaY * 0.00075, 0.72, 1.38);
    };

    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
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
      const { fov, distScale } = this._computeResponsiveFraming(this.desiredFov);
      if (this.autoOrbit) {
        const r = this.orbitRadius * distScale;
        const h = this.desiredTarget.y + (this.orbitHeight - this.desiredTarget.y) * Math.min(distScale, 1.3);
        this.desiredPos.set(
          Math.sin(this.orbitAngle) * r,
          h,
          Math.cos(this.orbitAngle) * r
        );
        this.currentPos.copy(this.desiredPos);
      } else {
        const offset = this.desiredPos.clone().sub(this.desiredTarget).multiplyScalar(distScale);
        this.currentPos.copy(this.desiredTarget).add(offset);
      }
      this.currentTarget.copy(this.desiredTarget);
      this.camera.position.copy(this.currentPos);
      this.camera.fov = fov;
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
    const { fov: targetFov, distScale } = this._computeResponsiveFraming(this.desiredFov);

    if (this.autoOrbit) {
      if (!this.dragging) {
        this.orbitAngle += this.orbitSpeed * dt;
      }
      const r = this.orbitRadius * this.userZoom * distScale;
      const baseH = this.desiredTarget.y + (this.orbitHeight - this.desiredTarget.y) * Math.min(distScale, 1.3);
      const h = THREE.MathUtils.clamp(baseH + this.userPitchOffset * 3.0, 1.8, 9.2);
      this.desiredPos.set(
        Math.sin(this.orbitAngle) * r,
        h,
        Math.cos(this.orbitAngle) * r
      );
    }

    // Apply user yaw/pitch/zoom + portrait distance scale around target
    let finalDesired = this.desiredPos.clone();
    if (!this.autoOrbit) {
      const offset = finalDesired.sub(this.desiredTarget);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += this.userYawOffset;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi - this.userPitchOffset, 0.35, 1.46);
      const maxR = Math.max(13.5, 13.5 * distScale);
      spherical.radius = THREE.MathUtils.clamp(spherical.radius * this.userZoom * distScale, 2.8, maxR);
      finalDesired = new THREE.Vector3().setFromSpherical(spherical).add(this.desiredTarget);
      finalDesired.y = Math.max(finalDesired.y, 0.55);
    }

    const alpha = 1 - Math.exp(-dt * 4.2);
    this.currentPos.lerp(finalDesired, alpha);
    this.currentTarget.lerp(this.desiredTarget, alpha);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, alpha);
      this.camera.updateProjectionMatrix();
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
