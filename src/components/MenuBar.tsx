import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';

export interface MenuEntry {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  separator?: boolean;
  run?: () => void;
}

export interface MenuDef {
  id: string;
  label: string;
  items: MenuEntry[];
}

interface Props {
  menus: MenuDef[];
}

/** Barra de menús desplegables con cambio por hover y animación al abrir. */
export function MenuBar({ menus }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openId) {
      return;
    }
    const close = () => setOpenId(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenId(null);
      }
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openId]);

  return (
    <div className="menubar" role="menubar" aria-label={t("Menú principal")} ref={barRef}>
      {menus.map((menu) => {
        const open = openId === menu.id;
        return (
          <div
            key={menu.id}
            className={`menubar-item ${open ? 'open' : ''}`}
            onMouseEnter={() => {
              if (openId && openId !== menu.id) {
                setOpenId(menu.id);
              }
            }}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open}
              className={`menubar-button ${open ? 'active' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
                setOpenId(open ? null : menu.id);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setOpenId(menu.id);
                } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                  event.preventDefault();
                  const index = menus.findIndex((item) => item.id === menu.id);
                  const step = event.key === 'ArrowRight' ? 1 : -1;
                  const next = menus[(index + step + menus.length) % menus.length];
                  setOpenId(next.id);
                }
              }}
            >
              {menu.label}
            </button>
            {open && (
              <div
                key={menu.id}
                className="menubar-dropdown"
                role="menu"
                aria-label={menu.label}
                onMouseDown={(event) => event.stopPropagation()}
              >
                {menu.items.map((item, index) =>
                  item.separator ? (
                    <hr key={`sep-${index}`} />
                  ) : (
                    <button
                      key={`${item.label}-${index}`}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      className="menubar-entry"
                      onClick={() => {
                        setOpenId(null);
                        item.run?.();
                      }}
                    >
                      <span className="menubar-check" aria-hidden="true">
                        {item.checked ? '✓' : ''}
                      </span>
                      <span className="menubar-label">{item.label}</span>
                      {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                    </button>
                  ),
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
