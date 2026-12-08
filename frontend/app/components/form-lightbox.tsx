"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function FormLightbox({ children, label }: { children: ReactNode; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function syncDialogWithHistory() {
      const shouldBeOpen = window.history.state?.rateClassDialog === true;
      if (shouldBeOpen && !dialog.current?.open) dialog.current?.showModal();
      if (!shouldBeOpen && dialog.current?.open) dialog.current.close();
    }

    window.addEventListener("popstate", syncDialogWithHistory);
    window.addEventListener("pageshow", syncDialogWithHistory);
    syncDialogWithHistory();

    return () => {
      window.removeEventListener("popstate", syncDialogWithHistory);
      window.removeEventListener("pageshow", syncDialogWithHistory);
    };
  }, []);

  function open() {
    if (window.history.state?.rateClassDialog !== true) {
      window.history.pushState(
        { ...window.history.state, rateClassDialog: true },
        "",
        window.location.href,
      );
    }
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  function close() {
    if (window.history.state?.rateClassDialog === true) {
      window.history.back();
    } else {
      dialog.current?.close();
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className="lightbox-trigger" onClick={open}>
        {label}
      </button>
      <dialog
        ref={dialog}
        className="form-lightbox"
        aria-label={label}
        onClose={() => trigger.current?.focus()}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
          }
        }}
      >
        <button type="button" className="lightbox-close" aria-label="Close dialog" onClick={close} autoFocus>
          ×
        </button>
        {children}
      </dialog>
    </>
  );
}
