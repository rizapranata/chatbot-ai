export type ScheduleTime = { date: string; time: string };
export type ScheduleRange = { start: ScheduleTime; end: ScheduleTime };
export type ScheduleStage = "pre" | "learning" | "continuation" | "post";

export function emptyScheduleTimes(): Record<ScheduleStage, ScheduleRange> {
  const range = (): ScheduleRange => ({
    start: { date: "", time: "" },
    end: { date: "", time: "" },
  });
  return {
    pre: range(),
    learning: range(),
    continuation: range(),
    post: range(),
  };
}

function timestamp(value: ScheduleTime) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
    !/^\d{2}:\d{2}$/.test(value.time)
  )
    return NaN;
  // Treat these as wall-clock values so arithmetic never depends on the browser's timezone.
  const text = `${value.date}T${value.time}`;
  const parsed = Date.parse(`${text}:00Z`);
  return Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 16) === text
    ? parsed
    : NaN;
}

export function defaultScheduleEnd(
  start: ScheduleTime,
  minutes: number,
): ScheduleTime {
  const parsed = timestamp(start);
  if (!Number.isFinite(parsed)) return { date: "", time: "" };
  const end = new Date(parsed + minutes * 60_000).toISOString();
  return { date: end.slice(0, 10), time: end.slice(11, 16) };
}

export function isScheduleRangeComplete(range: ScheduleRange) {
  return timestamp(range.end) > timestamp(range.start);
}
