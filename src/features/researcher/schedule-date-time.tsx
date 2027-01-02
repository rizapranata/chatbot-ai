"use client";
import { useId, useRef } from "react";
import { NavIcon } from "@/features/dashboard/nav-icon";
import type { ScheduleTime } from "./schedule-form-time";

export function ScheduleDateTime({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: ScheduleTime;
  onChange: (value: ScheduleTime) => void;
}) {
  const id = useId();
  const dateInput = useRef<HTMLInputElement>(null);
  const { date, time } = value;
  function openCalendar() {
    const input = dateInput.current;
    if (!input) return;
    input.focus();
    try {
      input.showPicker?.();
    } catch {
      /* Manual keyboard entry remains available. */
    }
  }
  return (
    <div className="schedule-date-time">
      <p className="schedule-time-label">{label}</p>
      <div className="schedule-input-row">
        <div className="schedule-date-control">
          <label htmlFor={`${id}-date`}>Tanggal</label>
          <div className="schedule-date-input">
            <input
              ref={dateInput}
              id={`${id}-date`}
              type="date"
              required
              value={date}
              onChange={(e) => onChange({ ...value, date: e.target.value })}
              aria-describedby={`${id}-help`}
            />
            <button
              type="button"
              onClick={openCalendar}
              aria-label={`Buka kalender untuk ${label.toLowerCase()}`}
              title="Pilih tanggal"
            >
              <NavIcon name="activities" />
            </button>
          </div>
        </div>
        <div className="schedule-clock-control">
          <label htmlFor={`${id}-time`}>
            Jam <span>WIB</span>
          </label>
          <input
            id={`${id}-time`}
            type="time"
            required
            step={60}
            value={time}
            onChange={(e) => onChange({ ...value, time: e.target.value })}
            aria-describedby={`${id}-help`}
          />
        </div>
      </div>
      <small id={`${id}-help`}>
        Klik kolom untuk mengubah, atau pilih tanggal melalui ikon kalender.
      </small>
      <input
        type="hidden"
        name={name}
        value={date && time ? `${date}T${time}` : ""}
      />
    </div>
  );
}
