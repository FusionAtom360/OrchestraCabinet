import { useEffect, useRef, useState } from 'react';
import type { AppUser } from '../core';
import { signOutUser } from '../data';

export function UserMenu({ user }: { user: AppUser }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={root}>
      <button
        type="button"
        ref={button}
        className="user-menu__button"
        aria-expanded={open}
        aria-controls="user-menu-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true" className="user-menu__initial">
          {user.email.charAt(0).toUpperCase()}
        </span>
        <span className="user-menu__label">Account menu</span>
      </button>
      {open && (
        <div id="user-menu-panel" className="user-menu__panel">
          <p className="user-menu__email">{user.email}</p>
          <p className="user-menu__role" data-role>
            {user.role === 'admin' ? 'Admin' : 'Editor'}
          </p>
          <button type="button" className="button" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
