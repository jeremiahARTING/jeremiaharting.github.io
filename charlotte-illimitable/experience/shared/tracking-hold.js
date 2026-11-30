import { Matrix4, Vector3, Quaternion } from './vendor/three/build/three.module.js';

// Presentation only: never predicts a pose or modifies MindAR tracking state.
export class TrackingHold {
  constructor({ holdMs = 300, recoveryMs = 150 } = {}) {
    this.holdMs = holdMs;
    this.recoveryMs = recoveryMs;
    this.matrix = new Matrix4();
    this.from = new Matrix4();
    this.p = new Vector3(); this.q = new Quaternion(); this.s = new Vector3();
    this.toP = new Vector3(); this.toQ = new Quaternion(); this.toS = new Vector3();
    this.reset();
  }
  reset() { this.state = 'hidden'; this.visible = false; this.lostAt = null; this.recoveryAt = null; }
  update(valid, targetMatrix, now) {
    if (!valid) {
      if (this.visible && this.lostAt === null) { this.lostAt = now; this.recoveryAt = null; }
      if (this.lostAt !== null && now - this.lostAt < this.holdMs) { this.visible = true; this.state = 'holding'; }
      else { this.visible = false; this.state = 'hidden'; }
      // Deliberately leave this.matrix byte-for-byte unchanged while invalid.
      return this;
    }
    if (this.lostAt !== null) {
      if (this.visible && now - this.lostAt < this.holdMs) { this.from.copy(this.matrix); this.recoveryAt = now; }
      else this.recoveryAt = null;
      this.lostAt = null;
    }
    this.visible = true;
    if (this.recoveryAt !== null && now - this.recoveryAt < this.recoveryMs) {
      this.from.decompose(this.p, this.q, this.s);
      targetMatrix.decompose(this.toP, this.toQ, this.toS);
      const t = Math.max(0, Math.min(1, (now - this.recoveryAt) / this.recoveryMs));
      const eased = t * t * (3 - 2 * t);
      this.p.lerp(this.toP, eased); this.q.slerp(this.toQ, eased); this.s.lerp(this.toS, eased);
      this.matrix.compose(this.p, this.q, this.s);
      this.state = 'recovering';
    } else { this.matrix.copy(targetMatrix); this.state = 'tracked'; this.recoveryAt = null; }
    return this;
  }
  snapshot(now) { return { state: this.state, visible: this.visible, holdRemainingMs: this.lostAt === null ? 0 : Math.max(0, this.holdMs - (now - this.lostAt)), holdMs: this.holdMs, recoveryMs: this.recoveryMs }; }
}
