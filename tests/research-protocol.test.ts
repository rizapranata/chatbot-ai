import { expect, it } from "vitest";
import { seededOrder, validMeetings, insideMeeting } from "../src/server/research/protocol";
it("replays seeded option orders without losing IDs or mixing tier scopes", () => {
  const ids = ["a","b","c","d","e"];
  expect(seededOrder(ids,"seed","answers")).toEqual(seededOrder(ids,"seed","answers"));
  expect(new Set(seededOrder(ids,"seed","answers"))).toEqual(new Set(ids));
  const variants = new Set(Array.from({length:20},(_,i)=>seededOrder(ids,String(i),"reasons").join()));
  expect(variants.size).toBeGreaterThan(1);
  expect(ids).toEqual(["a","b","c","d","e"]);
});
it("allows a 90-minute P2 and 20-minute P3, never overnight access or extra minutes", () => {
  const windows = [{opensAt:"2031-01-02T08:00:00+07:00",closesAt:"2031-01-02T09:30:00+07:00"},
    {opensAt:"2031-01-03T08:00:00+07:00",closesAt:"2031-01-03T08:20:00+07:00"}];
  expect(validMeetings(windows)).toBe(true);
  expect(insideMeeting(new Date("2031-01-02T19:00:00+07:00"),windows)).toBe(false);
  expect(insideMeeting(new Date(windows[1].opensAt),windows)).toBe(true);
  expect(insideMeeting(new Date(windows[1].closesAt),windows)).toBe(false);
  expect(validMeetings([windows[0],{...windows[1],closesAt:"2031-01-03T08:21:00+07:00"}])).toBe(false);
  expect(validMeetings([{opensAt:"invalid",closesAt:"invalid"}])).toBe(false);
});
