export function currentHourIndex(weather) {
  const now = weather?.current?.time?.slice(0, 13);
  const idx = weather?.hourly?.time?.findIndex((t) => t.slice(0, 13) === now);
  return idx >= 0 ? idx : 0;
}
