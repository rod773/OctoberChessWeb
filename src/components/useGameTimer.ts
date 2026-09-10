'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

export interface TimeControl {
  label: string;
  initialTime: number;  // seconds
  increment: number;    // seconds per move
}

export const TIME_CONTROLS: TimeControl[] = [
  { label: '1 min',   initialTime: 60,   increment: 0 },
  { label: '3 min',   initialTime: 180,  increment: 0 },
  { label: '5+3',     initialTime: 300,  increment: 3 },
  { label: '10 min',  initialTime: 600,  increment: 0 },
  { label: '15+10',   initialTime: 900,  increment: 10 },
  { label: '30 min',  initialTime: 1800, increment: 0 },
  { label: '60+5',    initialTime: 3600, increment: 5 },
  { label: 'No clock', initialTime: 0,   increment: 0 },
];

export type TimerSide = 'white' | 'black';

export interface UseGameTimerReturn {
  whiteTime: number;
  blackTime: number;
  isTimerRunning: boolean;
  timerExpiredSide: TimerSide | null;
  timeControlIndex: number;
  setTimeControlIndex: (idx: number) => void;
  startTimer: (side: TimerSide) => void;
  stopTimer: () => void;
  switchTurn: (side: TimerSide) => void;
  resetTimer: () => void;
  formatTime: (seconds: number) => string;
  isWarning: (side: TimerSide) => boolean;
  isCritical: (side: TimerSide) => boolean;
}

export default function useGameTimer(): UseGameTimerReturn {
  const [timeControlIndex, setTimeControlIndexState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('chess-time-control');
      if (saved !== null) {
        const n = parseInt(saved, 10);
        if (n >= 0 && n < TIME_CONTROLS.length) return n;
      }
    }
    return 3; // default: 10 min
  });

  const [whiteTime, setWhiteTime] = useState(() => TIME_CONTROLS[timeControlIndex].initialTime);
  const [blackTime, setBlackTime] = useState(() => TIME_CONTROLS[timeControlIndex].initialTime);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [timerExpiredSide, setTimerExpiredSide] = useState<TimerSide | null>(null);

  const activeSideRef = useRef<TimerSide | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimerInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const getSetter = useCallback((side: TimerSide) => {
    return side === 'white' ? setWhiteTime : setBlackTime;
  }, []);

  const tick = useCallback(() => {
    const side = activeSideRef.current;
    if (!side) return;

    const setter = side === 'white' ? setWhiteTime : setBlackTime;
    setter(prev => {
      const next = prev - 1;
      if (next <= 0) {
        setTimerExpiredSide(side);
        setIsTimerRunning(false);
        clearTimerInterval();
        return 0;
      }
      return next;
    });
  }, [clearTimerInterval]);

  const startTimer = useCallback((side: TimerSide) => {
    if (timeControlIndex === TIME_CONTROLS.length - 1) return; // "No clock"
    clearTimerInterval();
    activeSideRef.current = side;
    setIsTimerRunning(true);
    intervalRef.current = setInterval(tick, 1000);
  }, [tick, clearTimerInterval, timeControlIndex]);

  const stopTimer = useCallback(() => {
    clearTimerInterval();
    activeSideRef.current = null;
    setIsTimerRunning(false);
  }, [clearTimerInterval]);

  const switchTurn = useCallback((side: TimerSide) => {
    if (timeControlIndex === TIME_CONTROLS.length - 1) return; // "No clock"
    const tc = TIME_CONTROLS[timeControlIndex];
    // Add increment to the side that just moved
    const prevSide = side === 'white' ? 'black' : 'white';
    const setter = prevSide === 'white' ? setWhiteTime : setBlackTime;
    setter(prev => prev + tc.increment);

    clearTimerInterval();
    activeSideRef.current = side;
    setIsTimerRunning(true);
    intervalRef.current = setInterval(tick, 1000);
  }, [tick, clearTimerInterval, timeControlIndex]);

  const resetTimer = useCallback(() => {
    clearTimerInterval();
    const tc = TIME_CONTROLS[timeControlIndex];
    setWhiteTime(tc.initialTime);
    setBlackTime(tc.initialTime);
    setIsTimerRunning(false);
    setTimerExpiredSide(null);
    activeSideRef.current = null;
  }, [clearTimerInterval, timeControlIndex]);

  const setTimeControlIndex = useCallback((idx: number) => {
    setTimeControlIndexState(idx);
    localStorage.setItem('chess-time-control', String(idx));
    const tc = TIME_CONTROLS[idx];
    setWhiteTime(tc.initialTime);
    setBlackTime(tc.initialTime);
    setTimerExpiredSide(null);
    clearTimerInterval();
    setIsTimerRunning(false);
    activeSideRef.current = null;
  }, [clearTimerInterval]);

  const formatTime = useCallback((seconds: number): string => {
    if (seconds <= 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, []);

  const isWarning = useCallback((side: TimerSide): boolean => {
    const time = side === 'white' ? whiteTime : blackTime;
    return time > 0 && time <= 30;
  }, [whiteTime, blackTime]);

  const isCritical = useCallback((side: TimerSide): boolean => {
    const time = side === 'white' ? whiteTime : blackTime;
    return time > 0 && time <= 10;
  }, [whiteTime, blackTime]);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearTimerInterval();
  }, [clearTimerInterval]);

  return {
    whiteTime,
    blackTime,
    isTimerRunning,
    timerExpiredSide,
    timeControlIndex,
    setTimeControlIndex,
    startTimer,
    stopTimer,
    switchTurn,
    resetTimer,
    formatTime,
    isWarning,
    isCritical,
  };
}
