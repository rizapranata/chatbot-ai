export type ScheduleWindow = { opensAt?: string | null; closesAt?: string | null };
export type LearningSchedule = ScheduleWindow & {
  meetingWindows?: ScheduleWindow[] | null;
  serverNow?: string;
};

export function currentMeeting(schedule: LearningSchedule, now: number): ScheduleWindow {
  const windows = schedule.meetingWindows?.length ? schedule.meetingWindows : [schedule];
  const valid = windows.filter(w => Number.isFinite(Date.parse(w.opensAt ?? "")) &&
    Date.parse(w.closesAt ?? "") > Date.parse(w.opensAt ?? ""))
    .sort((a, b) => Date.parse(a.opensAt!) - Date.parse(b.opensAt!));
  return valid.find(w => Date.parse(w.closesAt!) > now) ?? valid.at(-1) ?? {};
}
