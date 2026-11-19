/** 키보드/마우스 입력. 매 프레임 endFrame()으로 '이번 프레임 눌림' 상태 초기화 */
export class Input {
  readonly keys = new Set<string>();
  private pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  buttons = new Set<number>();
  private clicked = new Set<number>();
  /** 개발/테스트용: 포인터락 없이도 조작 허용 (?nolock) */
  readonly noLock = new URLSearchParams(location.search).has('nolock');
  enabled = false;
  onLockChange?: (locked: boolean) => void;

  constructor(private canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['Space', 'ControlLeft', 'ControlRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.buttons.clear();
    });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.active) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.active) {
        this.lock();
        return;
      }
      this.buttons.add(e.button);
      this.clicked.add(e.button);
    });
    addEventListener('mouseup', (e) => this.buttons.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) this.buttons.clear();
      this.onLockChange?.(this.locked);
    });
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  /** 조작 가능 상태 */
  get active() {
    return this.locked || this.noLock;
  }

  lock() {
    if (this.noLock) return;
    const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    p?.catch?.(() => {});
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  wasPressed(code: string) {
    return this.pressed.has(code);
  }

  wasClicked(button: number) {
    return this.clicked.has(button);
  }

  endFrame() {
    this.pressed.clear();
    this.clicked.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
  }
}
