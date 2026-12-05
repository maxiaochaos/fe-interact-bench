import { useEffect, useRef, useState } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export default function App() {
  const [primaryOpen, setPrimaryOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('Frontend Core');
  const [notifications, setNotifications] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');

  const openSettingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const deleteWorkspaceBtnRef = useRef<HTMLButtonElement | null>(null);
  const primaryModalRef = useRef<HTMLDivElement | null>(null);
  const confirmModalRef = useRef<HTMLDivElement | null>(null);

  // Move focus into topmost modal when opened
  useEffect(() => {
    if (confirmOpen) {
      const focusables = getFocusableElements(confirmModalRef.current);
      focusables[0]?.focus();
    } else if (primaryOpen) {
      const focusables = getFocusableElements(primaryModalRef.current);
      focusables[0]?.focus();
    }
  }, [primaryOpen, confirmOpen]);

  // Global keydown for Escape (topmost layer only) and Tab focus trap
  useEffect(() => {
    if (!primaryOpen && !confirmOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeContainer = confirmOpen
        ? confirmModalRef.current
        : primaryModalRef.current;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (confirmOpen) {
          setConfirmOpen(false);
          requestAnimationFrame(() => {
            deleteWorkspaceBtnRef.current?.focus();
          });
        } else if (primaryOpen) {
          setPrimaryOpen(false);
          requestAnimationFrame(() => {
            openSettingsBtnRef.current?.focus();
          });
        }
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(activeContainer);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement as HTMLElement | null;

        if (!current || !activeContainer?.contains(current)) {
          e.preventDefault();
          first.focus();
          return;
        }

        if (e.shiftKey) {
          if (current === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (current === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [primaryOpen, confirmOpen]);

  const closePrimary = () => {
    setConfirmOpen(false);
    setPrimaryOpen(false);
    requestAnimationFrame(() => {
      openSettingsBtnRef.current?.focus();
    });
  };

  const closeConfirm = () => {
    setConfirmOpen(false);
    requestAnimationFrame(() => {
      deleteWorkspaceBtnRef.current?.focus();
    });
  };

  const handleConfirmDelete = () => {
    setConfirmOpen(false);
    setPrimaryOpen(false);
    setStatusMessage('Workspace deleted.');
    requestAnimationFrame(() => {
      openSettingsBtnRef.current?.focus();
    });
  };

  return (
    <main className="page">
      <header className="header">
        <h1>Workspace Dashboard</h1>
        <p className="subtitle">
          Manage workspace configuration with accessible nested dialogs and focus trapping.
        </p>
      </header>

      <div className="toolbar">
        <button
          ref={openSettingsBtnRef}
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setStatusMessage('');
            setPrimaryOpen(true);
          }}
        >
          Open Settings
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setStatusMessage('Help documentation is up to date.')}
        >
          Help
        </button>
      </div>

      {statusMessage && (
        <p role="status" className="status-banner">
          {statusMessage}
        </p>
      )}

      {primaryOpen && (
        <div className="modal-backdrop" onClick={closePrimary}>
          <div
            ref={primaryModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="primary-modal-title"
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="primary-modal-title">Workspace Settings</h2>

            <div className="form-group">
              <label htmlFor="workspace-name-input">Workspace Name</label>
              <input
                id="workspace-name-input"
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
              />
            </div>

            <div className="form-check">
              <input
                id="notifications-checkbox"
                type="checkbox"
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
              />
              <label htmlFor="notifications-checkbox">
                Enable notifications
              </label>
            </div>

            <div className="modal-footer">
              <button
                ref={deleteWorkspaceBtnRef}
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmOpen(true)}
              >
                Delete Workspace
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={closePrimary}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmOpen && (
        <div
          className="modal-backdrop modal-backdrop-top"
          onClick={closeConfirm}
        >
          <div
            ref={confirmModalRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="modal-panel modal-panel-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="confirm-modal-title">Confirm Deletion</h2>
            <p className="confirm-text">
              Are you sure you want to permanently delete &ldquo;{workspaceName}&rdquo;?
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={closeConfirm}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleConfirmDelete}
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
