import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((message) => {
    if (!message) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setToast({ id: Date.now(), message });
    timerRef.current = setTimeout(() => {
      setToast(null);
      timerRef.current = null;
    }, 2800);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          id="appToast"
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: '28px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(18, 19, 36, 0.95)',
            color: '#fff',
            padding: '12px 26px',
            borderRadius: '30px',
            fontSize: '14px',
            fontWeight: 500,
            zIndex: 99999,
            boxShadow: '0 8px 30px rgba(0, 0, 0, 0.35), 0 0 15px rgba(0, 188, 212, 0.3)',
            border: '1px solid rgba(0, 188, 212, 0.3)',
            pointerEvents: 'none',
          }}
        >
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { showToast: () => {} };
  }
  return ctx;
}
