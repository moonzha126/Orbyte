function parseDateInput(isoDate: string): Date {
  if (!isoDate) return new Date(NaN);
  const datePart = isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`;
  return new Date(datePart);
}

export function formatShortDate(isoDate: string): string {
  const parsed = parseDateInput(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDayMonth(isoDate: string): { day: string; month: string } {
  const parsed = parseDateInput(isoDate);
  if (Number.isNaN(parsed.getTime())) return { day: '--', month: '---' };
  return {
    day: parsed.toLocaleDateString('en-US', { day: '2-digit' }),
    month: parsed.toLocaleDateString('en-US', { month: 'short' }),
  };
}
