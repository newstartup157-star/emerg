import { useEffect, useRef } from 'react';
import { getAuthToken } from './api';

export function playOrderChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // ignore autoplay restriction
  }
}

export function useRealtimeSocket(
  params: { userId?: string; storeId?: string },
  onEvent: (event: { type: string; payload: unknown }) => void
): void {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const token = getAuthToken();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams();
    if (token) qs.set('token', token);
    if (params.storeId) qs.set('storeId', params.storeId);

    const ws = new WebSocket(`${proto}//${window.location.host}/ws?${qs.toString()}`);

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'subscribe', userId: params.userId, storeId: params.storeId }));
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as { type: string; payload: unknown };
        onEventRef.current(msg);
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
    };
  }, [params.userId, params.storeId]);
}
