function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

export function remainingLabel(closesAt: string | null, at: number): string {
  if (!closesAt) return 'игровой день ещё не открыт';
  const diff = Date.parse(closesAt) - at;
  if (Number.isNaN(diff)) return '—';
  if (diff <= 0) return 'игровой день закончился';
  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `до конца игрового дня: ${days} д ${pad(hours)}:${pad(minutes)}`;
  return `до конца игрового дня: ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}
