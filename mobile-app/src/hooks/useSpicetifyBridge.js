import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  CLOSE_CODES,
  CONNECTION_STATES,
  PROGRESS_TICK_MS,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  STATUS_CODES,
} from '../config';

function getReconnectDelay(attempt) {
  return Math.min(RECONNECT_BASE_DELAY_MS * (2 ** attempt), RECONNECT_MAX_DELAY_MS);
}

function hasTrackIdentity(data) {
  return Boolean(
    data?.trackId ||
    data?.title ||
    data?.artist ||
    data?.albumArt
  );
}

export function useSpicetifyBridge(wsUrl) {
  const [track, setTrack] = useState(null);
  const [relayConnected, setRelayConnected] = useState(false);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [artKey, setArtKey] = useState(0);
  const [feedbackEvent, setFeedbackEvent] = useState(null);
  const [lastStatusCode, setLastStatusCode] = useState(null);
  const [authRejected, setAuthRejected] = useState(false);

  const ws = useRef(null);
  const reconnectTimer = useRef(null);
  const reconnectAttempt = useRef(0);
  const unmounted = useRef(false);
  const progressTimer = useRef(null);
  const trackRef = useRef(null);
  const feedbackId = useRef(0);
  const connectRef = useRef(() => {});

  useEffect(() => {
    trackRef.current = track;
  }, [track]);

  const emitFeedback = useCallback((label, code = null) => {
    if (!label) return;

    feedbackId.current += 1;
    setFeedbackEvent({
      id: feedbackId.current,
      label,
      code,
    });
  }, []);

  const clearProgressTimer = useCallback(() => {
    clearInterval(progressTimer.current);
    progressTimer.current = null;
  }, []);

  const startTick = useCallback((progress, duration, playing) => {
    clearProgressTimer();
    if (!playing || !duration) return;

    let current = progress;
    progressTimer.current = setInterval(() => {
      current = Math.min(current + 1, duration);
      setTrack((currentTrack) => {
        if (!currentTrack) return currentTrack;
        return { ...currentTrack, progress: current };
      });
    }, PROGRESS_TICK_MS);
  }, [clearProgressTimer]);

  const resetTrackState = useCallback(() => {
    clearProgressTimer();
    setTrack(null);
    setSpotifyConnected(false);
  }, [clearProgressTimer]);

  const applyTrack = useCallback((data) => {
    if (!data) return;

    setSpotifyConnected(true);
    setLastStatusCode(STATUS_CODES.RELAY_CONNECTED);

    if (!hasTrackIdentity(data)) {
      clearProgressTimer();
      setTrack(null);
      return;
    }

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
  }, [clearProgressTimer, startTick]);

  const handleStatus = useCallback((data) => {
    const code = data?.code;
    if (!code) return;

    setLastStatusCode(code);

    if (code === STATUS_CODES.SPOTIFY_DISCONNECTED) {
      resetTrackState();
      return;
    }

    if (code === STATUS_CODES.SPOTIFY_OFFLINE) {
      emitFeedback('SPOTIFY OFFLINE', code);
      return;
    }

    if (code === STATUS_CODES.VOLUME_CHANGED) {
      emitFeedback(data?.label ?? (data?.direction === 'down' ? 'VOL-' : 'VOL+'), code);
      return;
    }

    if (code === STATUS_CODES.VOLUME_LIMIT) {
      emitFeedback(data?.label ?? (data?.boundary === 'min' ? 'MIN VOL' : 'MAX VOL'), code);
    }
  }, [emitFeedback, resetTrackState]);

  const scheduleReconnect = useCallback(() => {
    if (!wsUrl || unmounted.current || authRejected) return;

    clearTimeout(reconnectTimer.current);
    const delay = getReconnectDelay(reconnectAttempt.current);
    reconnectAttempt.current += 1;
    setLastStatusCode(STATUS_CODES.RELAY_RECONNECTING);

    reconnectTimer.current = setTimeout(() => {
      if (unmounted.current) return;
      connectRef.current();
    }, delay);
  }, [authRejected, wsUrl]);

  const connect = useCallback(() => {
    if (!wsUrl || unmounted.current) return;
    if (
      ws.current?.readyState === WebSocket.OPEN ||
      ws.current?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    try {
      const socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (unmounted.current || ws.current !== socket) return;
        clearTimeout(reconnectTimer.current);
        reconnectAttempt.current = 0;
        setAuthRejected(false);
        setRelayConnected(true);
        setLastStatusCode(STATUS_CODES.RELAY_CONNECTED);
        console.log('Relay connected');
      };

      socket.onmessage = (event) => {
        if (unmounted.current || ws.current !== socket) return;

        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'nowPlaying') {
            applyTrack(msg.data);
            return;
          }

          if (msg.type === 'progress') {
            const progress = msg.data?.progress ?? 0;
            setTrack((currentTrack) => {
              if (!currentTrack) return currentTrack;
              return { ...currentTrack, progress };
            });
            const current = trackRef.current;
            if (current) {
              startTick(progress, current.duration, current.isPlaying);
            }
            return;
          }

          if (msg.type === 'status') {
            handleStatus(msg.data);
          }
        } catch (error) {
          console.warn(`WS parse error for ${wsUrl}:`, error);
        }
      };

      socket.onerror = (error) => {
        console.warn(`WS error for ${wsUrl}:`, error?.message ?? error);
      };

      socket.onclose = (event) => {
        if (unmounted.current || ws.current !== socket) return;
        ws.current = null;
        setRelayConnected(false);
        resetTrackState();

        if (event.code === CLOSE_CODES.UNAUTHORIZED) {
          setAuthRejected(true);
          emitFeedback('PAIR AGAIN');
          return;
        }

        scheduleReconnect();
      };

      ws.current = socket;
    } catch (error) {
      console.warn(`WS init error for ${wsUrl}:`, error);
      setRelayConnected(false);
      resetTrackState();
      scheduleReconnect();
    }
  }, [applyTrack, handleStatus, resetTrackState, scheduleReconnect, startTick, wsUrl]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    unmounted.current = false;
    reconnectAttempt.current = 0;
    clearTimeout(reconnectTimer.current);
    clearProgressTimer();
    setAuthRejected(false);

    const previousSocket = ws.current;
    ws.current = null;
    previousSocket?.close();

    if (wsUrl) {
      connect();
    } else {
      setRelayConnected(false);
      setSpotifyConnected(false);
      setTrack(null);
      setLastStatusCode(null);
      setAuthRejected(false);
    }

    return () => {
      unmounted.current = true;
      clearTimeout(reconnectTimer.current);
      clearProgressTimer();

      const activeSocket = ws.current;
      ws.current = null;
      activeSocket?.close();
    };
  }, [clearProgressTimer, connect, wsUrl]);

  const sendCommand = useCallback((action) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'command', action }));
    }
  }, []);

  const connectionState = useMemo(() => {
    if (!wsUrl) return CONNECTION_STATES.SETUP;
    if (authRejected) return CONNECTION_STATES.AUTH;
    if (!relayConnected) return CONNECTION_STATES.RETRYING;
    if (!spotifyConnected) return CONNECTION_STATES.WAITING;
    return CONNECTION_STATES.LIVE;
  }, [authRejected, relayConnected, spotifyConnected, wsUrl]);

  return {
    track,
    relayConnected,
    spotifyConnected,
    artKey,
    feedbackEvent,
    lastStatusCode,
    connectionState,
    authRejected,
    sendCommand,
  };
}
