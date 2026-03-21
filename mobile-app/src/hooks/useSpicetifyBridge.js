import { useState, useEffect, useRef, useCallback } from 'react';
import { PROGRESS_TICK_MS } from '../config';
import { MOCK_TRACK } from '../mockData';

const RECONNECT_DELAY = 3000;
const MAX_RECONNECTS = 20;

export function useSpicetifyBridge(wsUrl) {
  const [track, setTrack] = useState(MOCK_TRACK);
  const [connected, setConnected] = useState(false);
  const [artKey, setArtKey] = useState(0);

  const ws = useRef(null);
  const reconnects = useRef(0);
  const unmounted = useRef(false);
  const progressTimer = useRef(null);
  const trackRef = useRef(MOCK_TRACK);

  useEffect(() => {
    trackRef.current = track;
  }, [track]);

  const startTick = useCallback((progress, duration, playing) => {
    clearInterval(progressTimer.current);
    if (!playing || !duration) return;

    let current = progress;
    progressTimer.current = setInterval(() => {
      current = Math.min(current + 1, duration);
      setTrack((currentTrack) => ({ ...currentTrack, progress: current }));
    }, PROGRESS_TICK_MS);
  }, []);

  const applyTrack = useCallback((data) => {
    if (!data) return;

    const previousTrack = trackRef.current;
    const newTrack = {
      isPlaying: data.isPlaying ?? false,
      title: data.title ?? '-',
      artist: data.artist ?? '-',
      album: data.album ?? '',
      albumArt: data.albumArt ?? null,
      accentColor: data.accentColor ?? previousTrack?.accentColor ?? null,
      progress: data.progress ?? 0,
      duration: data.duration ?? 0,
      trackId: data.trackId ?? null,
    };
    setTrack(newTrack);

    const artChanged =
      previousTrack?.trackId !== newTrack.trackId ||
      previousTrack?.albumArt !== newTrack.albumArt ||
      previousTrack?.title !== newTrack.title ||
      previousTrack?.artist !== newTrack.artist;

    if (artChanged) {
      setArtKey((currentKey) => currentKey + 1);
    }

    startTick(newTrack.progress, newTrack.duration, newTrack.isPlaying);
  }, [startTick]);

  const connect = useCallback(() => {
    if (!wsUrl || unmounted.current) return;
    if (ws.current?.readyState === WebSocket.OPEN) return;

    try {
      const socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (unmounted.current || ws.current !== socket) return;
        setConnected(true);
        reconnects.current = 0;
        console.log('Spicetify bridge connected');
      };

      socket.onmessage = (event) => {
        if (unmounted.current || ws.current !== socket) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'nowPlaying') {
            applyTrack(msg.data);
          } else if (msg.type === 'progress') {
            const progress = msg.data?.progress ?? 0;
            setTrack((currentTrack) => ({ ...currentTrack, progress }));
            const current = trackRef.current;
            startTick(progress, current.duration, current.isPlaying);
          }
        } catch (err) {
          console.warn('WS parse error:', err);
        }
      };

      socket.onerror = () => {};

      socket.onclose = () => {
        if (unmounted.current || ws.current !== socket) return;
        setConnected(false);
        clearInterval(progressTimer.current);
        ws.current = null;

        reconnects.current += 1;
        if (reconnects.current <= MAX_RECONNECTS) {
          setTimeout(connect, RECONNECT_DELAY);
        }
      };

      ws.current = socket;
    } catch (err) {
      console.warn('WS init error:', err);
      setTimeout(connect, RECONNECT_DELAY);
    }
  }, [applyTrack, startTick, wsUrl]);

  useEffect(() => {
    unmounted.current = false;
    reconnects.current = 0;
    clearInterval(progressTimer.current);
    const previousSocket = ws.current;
    ws.current = null;
    previousSocket?.close();

    if (wsUrl) {
      connect();
    } else {
      setConnected(false);
      setTrack(MOCK_TRACK);
    }

    return () => {
      unmounted.current = true;
      clearInterval(progressTimer.current);
      const activeSocket = ws.current;
      ws.current = null;
      activeSocket?.close();
    };
  }, [connect, wsUrl]);

  const sendCommand = useCallback((action) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'command', action }));
    }
  }, []);

  return { track, connected, artKey, sendCommand };
}
