// hooks/useWebSocket.ts

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/authStore";
import { usePosStore } from "@/store/posStore";
import type { WsEvent } from "@/types";

const WS_URL = () => {
  const base = import.meta.env.VITE_WS_URL;
  if (base) return base;
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${location.host}/ws`;
};

export function useWebSocket() {
  const { isAuth }         = useAuthStore();
  const ws                 = useRef<WebSocket | null>(null);
  const timer              = useRef<ReturnType<typeof setTimeout>>();
  const {
    wsTableUpdated, wsItemChanged, wsSessionBilled, wsTableCleared,
    loadTables,
  } = usePosStore();

  useEffect(() => {
    if (!isAuth) return;

    function connect() {
      const socket = new WebSocket(WS_URL());
      ws.current = socket;

      socket.onopen = () => console.log("[ws] connected");

      // Server sends WsEvent[] (batched, 16ms window, deduplicated)
      socket.onmessage = ({ data }) => {
        try {
          const events: WsEvent[] = JSON.parse(data);
          events.forEach(ev => {
            switch (ev.type) {
              case "table_updated":
                wsTableUpdated(ev.payload);
                break;
              case "item_changed":
                wsItemChanged(ev.payload.sessionId, ev.payload.item);
                break;
              case "session_billed":
                wsSessionBilled(ev.payload.sessionId, ev.payload.tableId);
                break;
              case "table_cleared":
                wsTableCleared(ev.payload.tableId, ev.payload.tableNumber);
                break;
            }
          });
        } catch (err) {
          console.warn("[ws] parse error", err);
        }
      };

      socket.onclose = () => {
        console.log("[ws] disconnected — reconnecting in 3s");
        timer.current = setTimeout(connect, 3_000);
      };

      socket.onerror = () => socket.close();
    }

    connect();
    return () => {
      clearTimeout(timer.current);
      ws.current?.close();
    };
  }, [isAuth, wsTableUpdated, wsItemChanged, wsSessionBilled, wsTableCleared]);
}
