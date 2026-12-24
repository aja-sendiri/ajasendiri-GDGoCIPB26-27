import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  useComposerMenu,
  type ContextItem,
  type MenuState,
} from '@mirayavandiepen/bricka';

const MENU_EXIT_MS = 160;

interface MenuSection {
  readonly group: string | undefined;
  readonly start: number;
  readonly items: ContextItem[];
}

function groupItems(items: readonly ContextItem[]): MenuSection[] {
  const sections: MenuSection[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!;
    const last = sections[sections.length - 1];
    if (last !== undefined && last.group === item.group) {
      last.items.push(item);
    } else {
      sections.push({ group: item.group, start: index, items: [item] });
    }
  }
  return sections;
}

export function AnimatedComposerMenu() {
  const {
    menu,
    labels,
    listboxId,
    getOptionId,
    menuElementRef,
    select,
    setActive,
  } = useComposerMenu();

  const isRenderable =
    menu !== null &&
    menu.position !== null &&
    !(menu.status === 'idle' && menu.items.length === 0);

  const [snapshot, setSnapshot] = useState<MenuState | null>(null);

  if (isRenderable && menu !== null && menu !== snapshot) {
    setSnapshot(menu);
  }

  const closing = !isRenderable && snapshot !== null;

  useEffect(() => {
    if (!closing) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSnapshot(null);
    }, MENU_EXIT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [closing]);

  const activeMenu = isRenderable ? menu : snapshot;
  const activeIndex = activeMenu?.activeIndex ?? -1;

  useEffect(() => {
    if (!isRenderable || activeIndex < 0) {
      return;
    }
    const option = document.getElementById(getOptionId(activeIndex));
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, getOptionId, isRenderable]);

  if (
    activeMenu === null ||
    activeMenu.position === null ||
    typeof document === 'undefined'
  ) {
    return null;
  }

  const { trigger, items, status, position } = activeMenu;
  const heading =
    items.length > 0 && items.every((item) => !item.group)
      ? trigger.label
      : undefined;

  let notice: ReactNode = null;
  if (items.length === 0) {
    if (status === 'loading') {
      notice = labels.loading;
    } else if (status === 'error') {
      notice = labels.loadFailed;
    } else {
      notice = trigger.emptyMessage ?? labels.noResults;
    }
  }

  const style: CSSProperties = {
    position: 'fixed',
    top: position.top,
    left: position.left,
    width: position.width,
    maxHeight: position.maxHeight,
    transform: position.placement === 'above' ? 'translateY(-100%)' : undefined,
    pointerEvents: closing ? 'none' : undefined,
  };

  return createPortal(
    <div
      ref={isRenderable ? menuElementRef : undefined}
      className="bricka-menu"
      data-placement={position.placement}
      data-status={status}
      data-trigger={trigger.char}
      data-state={closing ? 'closed' : 'open'}
      style={style}
      onMouseDown={(event) => event.preventDefault()}
    >
      {status === 'loading' && items.length > 0 ? (
        <div className="bricka-menu-progress" aria-hidden="true" />
      ) : null}
      <div
        id={listboxId}
        role="listbox"
        aria-label={trigger.label ?? 'Suggestions'}
        aria-busy={status === 'loading' || undefined}
        className="bricka-menu-list"
      >
        {heading !== undefined ? (
          <div className="bricka-menu-group-label" aria-hidden="true">
            {heading}
          </div>
        ) : null}
        {groupItems(items).map((section) => {
          const labelId = `${listboxId}-group-${section.start}`;
          const options = section.items.map((item, offset) => {
            const index = section.start + offset;
            const isActive = index === activeIndex;
            return (
              <div
                key={`${item.id}-${index}`}
                id={getOptionId(index)}
                role="option"
                aria-selected={isActive}
                aria-disabled={item.disabled || undefined}
                data-active={isActive || undefined}
                data-type={item.type}
                className="bricka-option"
                onPointerMove={() => {
                  if (!closing) {
                    setActive(index);
                  }
                }}
                onClick={() => {
                  if (!closing) {
                    select(index);
                  }
                }}
              >
                {trigger.renderItem ? (
                  trigger.renderItem(item, { isActive })
                ) : (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <span className="bricka-option-label max-w-[55%] shrink-0 truncate font-medium">
                      {trigger.char === '/' ? `/${item.label}` : item.label}
                    </span>
                    {item.description !== undefined && item.description !== '' ? (
                      <span className="bricka-option-description min-w-0 flex-1 truncate text-right text-xs">
                        {item.description}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            );
          });
          if (!section.group) {
            return options;
          }
          return (
            <div
              key={labelId}
              role="group"
              aria-labelledby={labelId}
              className="bricka-menu-group"
            >
              <div
                id={labelId}
                role="presentation"
                className="bricka-menu-group-label"
              >
                {section.group}
              </div>
              {options}
            </div>
          );
        })}
      </div>
      {notice !== null ? (
        <div className="bricka-menu-notice" data-status={status}>
          {notice}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
