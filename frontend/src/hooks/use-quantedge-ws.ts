"use client";

import * as React from "react";

import { API_BASE_URL, getApiAccessToken } from "@/lib/api-client";

export interface QuantEdgeWsEvent {
  type: string;
  workspace_id?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
}

function buildWsUrl(workspaceId: string): string {
  const params = new URLSearchParams({ workspace_id: workspaceId });
  const tok = getApiAccessToken();
  if (tok) params.set("token", tok);
  if (API_BASE_URL.startsWith("/")) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const isLocalNextOnly =
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
      window.location.port === "3000" &&
      process.env.NEXT_PUBLIC_WS_SAME_ORIGIN !== "true";
    const host = isLocalNextOnly ? `${window.location.hostname}:8000` : window.location.host;
    return `${proto}//${host}/api/v1/ws?${params.toString()}`;
  }
  const base = API_BASE_URL.replace(/^http/i, "ws").replace(/\/api\/v1\/?$/, "");
  return `${base}/api/v1/ws?${params.toString()}`;
}

export function useQuantEdgeWs(
  workspaceId: string,
  onEvent?: (evt: QuantEdgeWsEvent) => void,
): { connected: boolean; lastEvent: QuantEdgeWsEvent | null } {
  const [connected, setConnected] = React.useState(false);
  const [lastEvent, setLastEvent] = React.useState<QuantEdgeWsEvent | null>(null);
  const onEventRef = React.useRef(onEvent);

  React.useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let disposed = false;
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      try {
        ws = new WebSocket(buildWsUrl(workspaceId));
      } catch {
        setConnected(false);
        return;
      }

      ws.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setConnected(true);
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25_000);
      };

      ws.onmessage = (msg) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(String(msg.data)) as QuantEdgeWsEvent;
          if (parsed.type === "pong") return;
          setLastEvent(parsed);
          onEventRef.current?.(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        if (disposed) return;
        setConnected(false);
        attempt += 1;
        const waitMs = Math.min(15_000, 1500 * attempt);
        retryTimer = setTimeout(connect, waitMs);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      ws?.close();
    };
  }, [workspaceId]);

  return { connected, lastEvent };
}
