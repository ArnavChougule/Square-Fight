export class InputManager {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private gameplayActive = false;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;

  private static PREVENT_DEFAULT_CODES = new Set([
    'Space',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Numpad0',
    'Numpad4',
    'Numpad5',
    'Numpad6',
    'Numpad8',
    'NumpadAdd',
  ]);

  constructor() {
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.clear.bind(this);
  }

  public attach(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundBlur);
    this.clear();
  }

  public setGameplayActive(active: boolean): void {
    if (this.gameplayActive !== active) {
      this.gameplayActive = active;
      if (!active) {
        this.clear();
      }
    }
  }

  public clear(): void {
    this.held.clear();
    this.justPressed.clear();
  }

  public endFrame(): void {
    this.justPressed.clear();
  }

  public setVirtualKey(code: string, isDown: boolean): void {
    if (isDown) {
      if (!this.held.has(code)) {
        this.justPressed.add(code);
      }
      this.held.add(code);
    } else {
      this.held.delete(code);
    }
  }

  public isDown(code: string): boolean {
    return this.held.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.gameplayActive && InputManager.PREVENT_DEFAULT_CODES.has(e.code)) {
      e.preventDefault();
    }
    if (!this.held.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.held.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.held.delete(e.code);
  }
}
