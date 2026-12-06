import type { PlayMode, PlayerInputState } from '../engine/types';

export class InputManager {
  private keys = new Set<string>();
  private p1JumpQueued = false;
  private p1DashQueued = false;
  private p2JumpQueued = false;
  private p2DashQueued = false;

  private prevPadButtons: Record<number, { jump: boolean; dash: boolean }> = {};
  private touchMoveX = 0;
  private touchMoveZ = 0;

  constructor(private modeGetter: () => PlayMode) {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.bindTouchControls();
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.isTypingInInput(e.target)) return;
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const firstPress = !this.keys.has(code);
    this.keys.add(code);
    if (!firstPress) return;

    const mode = this.modeGetter();
    if (mode === 'solo' || mode === 'online') {
      if (code === 'Space' || code === 'Enter') this.p1JumpQueued = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        this.p1DashQueued = true;
      }
    } else {
      if (code === 'Space') this.p1JumpQueued = true;
      if (code === 'ShiftLeft' || code === 'KeyE') this.p1DashQueued = true;
      if (code === 'Enter' || code === 'Numpad0') this.p2JumpQueued = true;
      if (code === 'Slash' || code === 'Period' || code === 'ShiftRight') {
        this.p2DashQueued = true;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
  };

  private bindTouchControls(): void {
    const pad = document.getElementById('touch-stick');
    const knob = document.getElementById('touch-knob');
    const btnJump = document.getElementById('btn-touch-jump');
    const btnDash = document.getElementById('btn-touch-dash');

    if (pad && knob) {
      let activePointerId: number | null = null;
      const maxRadius = 42;

      const updateStick = (clientX: number, clientY: number) => {
        const rect = pad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) {
          dx = (dx / dist) * maxRadius;
          dy = (dy / dist) * maxRadius;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMoveX = dx / maxRadius;
        this.touchMoveZ = dy / maxRadius;
      };

      const resetStick = () => {
        activePointerId = null;
        knob.style.transform = 'translate(0px, 0px)';
        this.touchMoveX = 0;
        this.touchMoveZ = 0;
      };

      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePointerId = e.pointerId;
        pad.setPointerCapture(e.pointerId);
        updateStick(e.clientX, e.clientY);
      });
      pad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });
      pad.addEventListener('pointerup', (e) => {
        if (e.pointerId === activePointerId) resetStick();
      });
      pad.addEventListener('pointercancel', resetStick);
    }

    btnJump?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.p1JumpQueued = true;
    });

    btnDash?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.p1DashQueued = true;
    });
  }

  private pollGamepad(index: number): PlayerInputState {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return { moveX: 0, moveZ: 0, jumpPressed: false, dashPressed: false };
    }
    const pads = navigator.getGamepads();
    const gp = pads[index];
    if (!gp || !gp.connected) {
      return { moveX: 0, moveZ: 0, jumpPressed: false, dashPressed: false };
    }

    const deadzone = 0.2;
    const ax = Math.abs(gp.axes[0] ?? 0) > deadzone ? (gp.axes[0] ?? 0) : 0;
    const ay = Math.abs(gp.axes[1] ?? 0) > deadzone ? (gp.axes[1] ?? 0) : 0;
    const jumpDown = Boolean(gp.buttons[0]?.pressed); // A / Cross
    const dashDown = Boolean(gp.buttons[1]?.pressed || gp.buttons[2]?.pressed || gp.buttons[5]?.pressed); // B / X / RB

    const prev = this.prevPadButtons[index] ?? { jump: false, dash: false };
    const jumpPressed = jumpDown && !prev.jump;
    const dashPressed = dashDown && !prev.dash;
    this.prevPadButtons[index] = { jump: jumpDown, dash: dashDown };

    return { moveX: ax, moveZ: ay, jumpPressed, dashPressed };
  }

  public getConnectedGamepadCount(): number {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return 0;
    return Array.from(navigator.getGamepads()).filter((g) => g && g.connected).length;
  }

  public pollInputs(): { p1: PlayerInputState; p2: PlayerInputState } {
    const mode = this.modeGetter();
    const gp1 = this.pollGamepad(0);
    const gp2 = this.pollGamepad(1);

    let p1x = this.touchMoveX + gp1.moveX;
    let p1z = this.touchMoveZ + gp1.moveZ;

    if (this.keys.has('KeyA')) p1x -= 1;
    if (this.keys.has('KeyD')) p1x += 1;
    if (this.keys.has('KeyW')) p1z -= 1;
    if (this.keys.has('KeyS')) p1z += 1;

    let p2x = gp2.moveX;
    let p2z = gp2.moveZ;
    if (this.keys.has('ArrowLeft')) p2x -= 1;
    if (this.keys.has('ArrowRight')) p2x += 1;
    if (this.keys.has('ArrowUp')) p2z -= 1;
    if (this.keys.has('ArrowDown')) p2z += 1;

    if (mode === 'solo' || mode === 'online') {
      p1x += p2x;
      p1z += p2z;
      p2x = 0;
      p2z = 0;
    }

    const p1: PlayerInputState = {
      moveX: Math.max(-1, Math.min(1, p1x)),
      moveZ: Math.max(-1, Math.min(1, p1z)),
      jumpPressed: this.p1JumpQueued || gp1.jumpPressed,
      dashPressed: this.p1DashQueued || gp1.dashPressed,
    };

    const p2: PlayerInputState = {
      moveX: Math.max(-1, Math.min(1, p2x)),
      moveZ: Math.max(-1, Math.min(1, p2z)),
      jumpPressed: this.p2JumpQueued || gp2.jumpPressed,
      dashPressed: this.p2DashQueued || gp2.dashPressed,
    };

    this.p1JumpQueued = false;
    this.p1DashQueued = false;
    this.p2JumpQueued = false;
    this.p2DashQueued = false;

    return { p1, p2 };
  }
}
