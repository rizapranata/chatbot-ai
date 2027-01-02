"use client";
import { useEffect, useState } from "react";
import { assessmentSchedule } from "../assessment/schedule-countdown";
import { ScheduleTime } from "../assessment/components/schedule-countdown";
import { currentMeeting, type LearningSchedule } from "./schedule";

export function LearningScheduleDetails({ schedule, onBoundary }: {
  schedule: LearningSchedule; onBoundary?: () => void;
}) {
  const [clock, setClock] = useState(() => ({ now: Date.parse(schedule.serverNow ?? "") || Date.now(),  }));
  useEffect(() => {
    const started = Date.now();
    const base = Date.parse(schedule.serverNow ?? "") || started;
    let previous = base;
    const boundaries = (schedule.meetingWindows?.length ? schedule.meetingWindows : [schedule])
      .flatMap(w => [Date.parse(w.opensAt ?? ""), Date.parse(w.closesAt ?? "")]);
    function tick() {
      const now = base + Date.now() - started;
      setClock({ now });
      if (boundaries.some(b => previous < b && b <= now)) onBoundary?.();
      previous = now;
    }
    const timer = setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, [schedule, onBoundary]);
  const meeting = currentMeeting(schedule, clock.now);
  const status = assessmentSchedule(meeting, clock.now);
  return <div className="learning-schedule-details">
    <p className={`assessment-schedule-state is-${status.state}`} role={status.state === "upcoming" ? "timer" : "status"} aria-live="off">{status.label}</p>
    <dl><div><dt>Mulai pertemuan</dt><dd><ScheduleTime value={meeting.opensAt} /></dd></div>
      <div><dt>Selesai pertemuan</dt><dd><ScheduleTime value={meeting.closesAt} /></dd></div></dl>
  </div>;
}
