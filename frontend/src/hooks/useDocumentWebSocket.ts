import { useEffect, useRef, useState, useCallback } from "react";
import { WebSocketEvent } from "../types";

export interface UseDocumentWebSocketOptions {
  url?: string;
  onEvent?: (event: WebSocketEvent) => void;
  enabled?: boolean;
}

export function useDocumentWebSocket({
  url,
  onEvent,
  enabled = true,
}: UseDocumentWebSocketOptions = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WebSocketEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  // Default WebSocket URL uses Vite proxy /ws/documents or falls back to direct backend
  const getWsUrl = useCallback(() => {
    if (url) return url;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    return `${protocol}//${host}/ws/documents`;
  }, [url]);

  useEffect(() => {
    if (!enabled) return;

    let isUnmounted = false;

    function connect() {
      const targetUrl = getWsUrl();
      console.log(`[WebSocket] Connecting to ${targetUrl}...`);

      try {
        const ws = new WebSocket(targetUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isUnmounted) return;
          console.log("[WebSocket] Connected successfully!");
          setIsConnected(true);
        };

        ws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const data: WebSocketEvent = JSON.parse(event.data);
            console.log("[WebSocket] Event received:", data);
            setLastEvent(data);
            if (onEvent) {
              onEvent(data);
            }
          } catch (err) {
            console.warn("[WebSocket] Failed to parse event payload:", event.data);
          }
        };

        ws.onerror = (error) => {
          console.warn("[WebSocket] Connection error:", error);
        };

        ws.onclose = (event) => {
          if (isUnmounted) return;
          console.log(`[WebSocket] Closed (code ${event.code}). Reconnecting in 3s...`);
          setIsConnected(false);
          wsRef.current = null;

          // Auto reconnect after 3 seconds
          reconnectTimeoutRef.current = window.setTimeout(() => {
            if (!isUnmounted) {
              connect();
            }
          }, 3000);
        };
      } catch (err) {
        console.error("[WebSocket] Setup error:", err);
        reconnectTimeoutRef.current = window.setTimeout(() => {
          if (!isUnmounted) connect();
        }, 3000);
      }
    }

    connect();

    return () => {
      isUnmounted = true;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [enabled, getWsUrl, onEvent]);

  return { isConnected, lastEvent };
}
