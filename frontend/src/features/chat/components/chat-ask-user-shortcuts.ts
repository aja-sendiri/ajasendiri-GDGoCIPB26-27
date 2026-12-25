export type AskUserShortcutAction =
  | { readonly type: 'ignore' }
  | { readonly type: 'submit_option'; readonly index: number }
  | { readonly type: 'open_free_text' }
  | { readonly type: 'close_free_text' }
  | { readonly type: 'move_highlight'; readonly nextIndex: number }
  | { readonly type: 'activate_highlight' };

export interface ResolveAskUserShortcutInput {
  readonly key: string;
  readonly optionCount: number;
  readonly allowFreeText: boolean;
  readonly isFreeTextOpen: boolean;
  readonly isCollapsed?: boolean;
  readonly isBusy: boolean;
  readonly activeIndex: number;
  readonly isEditableTarget: boolean;
  readonly isInteractiveTarget: boolean;
  readonly isInOverlayTarget?: boolean;
  readonly hasModifier: boolean;
  readonly isComposing?: boolean;
  readonly defaultPrevented?: boolean;
}

export function clampAskUserActiveIndex(activeIndex: number, totalItems: number): number {
  if (totalItems <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(activeIndex, totalItems - 1));
}

function getTagName(target: EventTarget | null): string {
  if (typeof target !== 'object' || target === null || !('tagName' in target)) {
    return '';
  }
  return typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
}

function readAttr(target: EventTarget | null, name: string): string | null {
  if (typeof target !== 'object' || target === null || !('getAttribute' in target)) {
    return null;
  }
  if (typeof target.getAttribute !== 'function') {
    return null;
  }
  const value: unknown = target.getAttribute(name);
  return typeof value === 'string' ? value : null;
}

function matchesClosest(target: EventTarget | null, selector: string): boolean {
  if (typeof target !== 'object' || target === null || !('closest' in target)) {
    return false;
  }
  if (typeof target.closest !== 'function') {
    return false;
  }
  return Boolean(target.closest(selector));
}

export function isEditableElement(target: EventTarget | null): boolean {
  const tagName = getTagName(target);
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (
    typeof target === 'object' &&
    target !== null &&
    'isContentEditable' in target &&
    target.isContentEditable === true
  ) {
    return true;
  }
  if (readAttr(target, 'role') === 'combobox') {
    return true;
  }
  const ceAttr = readAttr(target, 'contenteditable');
  if (ceAttr === '' || ceAttr === 'true' || ceAttr === 'plaintext-only') {
    return true;
  }
  return matchesClosest(
    target,
    'input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"], [role="combobox"]',
  );
}

export function isInteractiveControl(target: EventTarget | null): boolean {
  const tagName = getTagName(target);
  if (tagName === 'BUTTON' || tagName === 'A') {
    return true;
  }
  const role = readAttr(target, 'role');
  if (
    role === 'button' ||
    role === 'link' ||
    role === 'menuitem' ||
    role === 'option' ||
    role === 'listbox' ||
    role === 'menu'
  ) {
    return true;
  }
  return matchesClosest(
    target,
    'button, a, [role="button"], [role="link"], [role="menuitem"], [role="option"], [role="listbox"], [role="menu"]',
  );
}

export function isInsideOverlayContainer(target: EventTarget | null): boolean {
  const role = readAttr(target, 'role');
  if (role === 'dialog' || role === 'listbox' || role === 'menu') {
    return true;
  }
  return matchesClosest(target, '[role="dialog"], [role="listbox"], [role="menu"]');
}

export async function runGuardedAskUserSubmit(
  submittingRef: { current: boolean },
  disabled: boolean,
  run: () => Promise<void>,
): Promise<boolean> {
  if (disabled || submittingRef.current) {
    return false;
  }
  submittingRef.current = true;
  try {
    await run();
    return true;
  } finally {
    submittingRef.current = false;
  }
}

export function resolveAskUserShortcutAction(
  input: ResolveAskUserShortcutInput,
): AskUserShortcutAction {
  const totalItems = input.optionCount + (input.allowFreeText ? 1 : 0);
  if (
    input.isBusy ||
    input.isCollapsed === true ||
    totalItems === 0 ||
    input.defaultPrevented === true ||
    input.isComposing === true ||
    input.key === 'Process'
  ) {
    return { type: 'ignore' };
  }
  if (input.isFreeTextOpen) {
    if (input.key === 'Escape' && input.optionCount > 0) {
      return { type: 'close_free_text' };
    }
    return { type: 'ignore' };
  }
  if (
    input.isEditableTarget ||
    input.isInOverlayTarget === true ||
    input.hasModifier
  ) {
    return { type: 'ignore' };
  }
  const safeIndex = clampAskUserActiveIndex(input.activeIndex, totalItems);
  if (/^[1-9]$/.test(input.key)) {
    const number = Number(input.key);
    if (number >= 1 && number <= input.optionCount) {
      return { type: 'submit_option', index: number - 1 };
    }
    if (input.allowFreeText && number === input.optionCount + 1) {
      return { type: 'open_free_text' };
    }
    return { type: 'ignore' };
  }
  if (input.key === 'ArrowDown') {
    return { type: 'move_highlight', nextIndex: (safeIndex + 1) % totalItems };
  }
  if (input.key === 'ArrowUp') {
    return {
      type: 'move_highlight',
      nextIndex: (safeIndex - 1 + totalItems) % totalItems,
    };
  }
  if (input.key === 'Enter' && !input.isInteractiveTarget) {
    return { type: 'activate_highlight' };
  }
  return { type: 'ignore' };
}
