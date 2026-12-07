import { useEffect, useState } from 'react';

function formatDisplay(date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const dayLabel = days[date.getDay()];
  const monthLabel = months[date.getMonth()];
  const dateNumber = String(date.getDate());

  return {
    time: `${hours}:${minutes}`,
    dayLabel,
    monthLabel,
    dateNumber,
    date: `${dayLabel}, ${dateNumber} ${monthLabel}`,
  };
}

export function useClock() {
  const [display, setDisplay] = useState(formatDisplay(new Date()));

  useEffect(() => {
    const msToNextMinute = 60_000 - (Date.now() % 60_000);
    let intervalId;

    const timeoutId = setTimeout(() => {
      setDisplay(formatDisplay(new Date()));
      intervalId = setInterval(() => setDisplay(formatDisplay(new Date())), 60_000);
    }, msToNextMinute);

    return () => {
      clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  return display;
}
