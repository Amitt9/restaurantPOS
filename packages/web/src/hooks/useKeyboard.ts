// hooks/useKeyboard.ts

import { useEffect } from "react";
import { usePosStore } from "@/store/posStore";

export function usePosKeyboard(cmdBarRef: React.RefObject<HTMLInputElement>) {
  const { selectTable, deselectTable } = usePosStore();

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;

      const n = parseInt(e.key, 10);

      if (!isNaN(n) && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (n === 0) selectTable(10);
        else selectTable(n);
        return;
      }
      if (e.shiftKey && !isNaN(n) && !e.ctrlKey && !e.metaKey) {
        selectTable(n === 0 ? 20 : 10 + n);
        return;
      }
      if (e.key === "Escape") {
        deselectTable();
        return;
      }
      if ((e.key === "/" || e.key === "f") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        cmdBarRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectTable, deselectTable, cmdBarRef]);
}
