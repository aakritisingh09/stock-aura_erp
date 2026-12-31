
import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState
} from "react";

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);

  const dismiss = useCallback((id) => {
    setToasts(items => items.filter(item => item.id !== id));
  }, []);

  const notify = useCallback((type, message, duration = 4000) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(items => [...items, { id, type, message }]);
    if (duration > 0) {
      window.setTimeout(() => dismiss(id), duration);
    }
  }, [dismiss]);

  const confirm = useCallback((options = {}) => {
    return new Promise(resolve => {
      if (resolver.current) resolver.current(false);
      resolver.current = resolve;
      setDialog({
        title: options.title || "Are you sure?",
        message: options.message || "Please confirm this action.",
        confirmText: options.confirmText || "Confirm",
        cancelText: options.cancelText || "Cancel",
        tone: options.tone || "primary"
      });
    });
  }, []);

  const closeDialog = useCallback((result) => {
    setDialog(null);
    if (resolver.current) {
      resolver.current(result);
      resolver.current = null;
    }
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const handleKey = event => {
      if (event.key === "Escape") closeDialog(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [dialog, closeDialog]);

  const api = {
    confirm,
    notify: {
      success: message => notify("success", message),
      error: message => notify("error", message, 6000),
      warning: message => notify("warning", message),
      info: message => notify("info", message)
    }
  };

  return (
    <NotificationContext.Provider value={api}>
      {children}

      <div className="sa-toast-stack" aria-live="polite" aria-relevant="additions">
        {toasts.map(toast => (
          <div className={`sa-toast sa-toast-${toast.type}`} key={toast.id} role="status">
            <span className="sa-toast-icon">
              {toast.type === "success" ? "?" :
               toast.type === "error" ? "!" :
               toast.type === "warning" ? "?" : "i"}
            </span>
            <span className="sa-toast-message">{toast.message}</span>
            <button
              className="sa-toast-close"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
            >?</button>
          </div>
        ))}
      </div>

      {dialog && (
        <div className="sa-confirm-backdrop" onMouseDown={e => {
          if (e.target === e.currentTarget) closeDialog(false);
        }}>
          <section className="sa-confirm-dialog" role="alertdialog"
            aria-modal="true" aria-labelledby="sa-confirm-title">
            <div className={`sa-confirm-symbol ${dialog.tone}`}>
              {dialog.tone === "danger" ? "!" : "?"}
            </div>
            <h2 id="sa-confirm-title">{dialog.title}</h2>
            <p>{dialog.message}</p>
            <div className="sa-confirm-actions">
              <button className="sa-confirm-cancel"
                onClick={() => closeDialog(false)}>
                {dialog.cancelText}
              </button>
              <button className={`sa-confirm-submit ${dialog.tone}`}
                onClick={() => closeDialog(true)}>
                {dialog.confirmText}
              </button>
            </div>
          </section>
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used inside NotificationProvider");
  }
  return context;
}
