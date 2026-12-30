import { instrumentSchema, type Instrument } from "../assessment/instrument";
import { packageSchema } from "../learning/plan";
import { validMeetings, type Meeting } from "../research/protocol";

export type Window = { opens_at: Date; closes_at: Date; meeting_windows?: Meeting[] | null };
export type AssessmentConfig = Window & {
  id: string; instrument_id: string; phase: "PRE" | "POST";
  duration_seconds: number; allow_owner_draft: boolean; payload: unknown;
};
export function validWindow(w: Window) {
  return !!w.opens_at && !!w.closes_at && Number.isFinite(+w.opens_at) && Number.isFinite(+w.closes_at) && w.closes_at > w.opens_at;
}
export function consecutiveSourceItems(pack: Instrument) {
  const eight = pack.items.find(i => i.sourceNumber === 8)?.id;
  const nine = pack.items.find(i => i.sourceNumber === 9)?.id;
  return !!eight && !!nine && !!pack.form?.consecutiveGroups.some(group =>
    group.indexOf(eight) >= 0 && group[group.indexOf(eight) + 1] === nine);
}
export function instrumentReady(c: AssessmentConfig | undefined, requireWindow = true) {
  if (!c || (requireWindow && !validWindow(c)) || !Number.isInteger(c.duration_seconds) || c.duration_seconds <= 0 || c.duration_seconds > 86400) return false;
  const p = instrumentSchema.safeParse(c.payload);
  return p.success && !p.data.fixture && p.data.form?.phase === c.phase && consecutiveSourceItems(p.data) &&
    (p.data.status === "VALIDATED" || c.allow_owner_draft);
}
export function compatiblePair(pre: Instrument, post: Instrument, sameVersion = false) {
  return !sameVersion && consecutiveSourceItems(pre) && consecutiveSourceItems(post) && !!pre.form && !!post.form &&
    pre.form.phase === "PRE" && post.form.phase === "POST" && pre.form.pairId === post.form.pairId &&
    pre.items.every(i => post.items.some(j => j.id === i.id && j.concept === i.concept &&
      j.sourceNumber === i.sourceNumber && j.prompt !== i.prompt));
}
export function pairReady(pre: AssessmentConfig | undefined, post: AssessmentConfig | undefined, requireWindow = true) {
  if (!instrumentReady(pre, requireWindow) || !instrumentReady(post, requireWindow)) return false;
  return compatiblePair(instrumentSchema.parse(pre!.payload), instrumentSchema.parse(post!.payload), pre!.instrument_id === post!.instrument_id);
}
export function learningReady(payload: unknown, pre: unknown) {
  const p = packageSchema.safeParse(payload), i = instrumentSchema.safeParse(pre);
  if (!p.success || p.data.fixture || !i.success || i.data.fixture) return false;
  const pack = p.data;
  return i.data.items.every(item => pack.targets.some(t => t.concept === item.concept && t.itemIds.includes(item.id))) &&
    pack.targets.every(t => t.itemIds.every(id => i.data.items.some(item => item.id === id && item.concept === t.concept))) &&
    ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"].every(concept =>
      ["ORIENTATION", "REFLECTION"].every(stage => !!pack.prompts?.[`${concept}:shared:${stage}:0`]));
}
export function learningWindowReady(w: Window) {
  if (w.meeting_windows) return validMeetings(w.meeting_windows) &&
    Date.parse(w.meeting_windows[0].opensAt) === +w.opens_at &&
    Date.parse(w.meeting_windows.at(-1)!.closesAt) === +w.closes_at;
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
  return validWindow(w) && day(w.opens_at) === day(w.closes_at);
}
// Windows may overlap: final PRE is checked per participant. POST's configured
// opening remains the learning cutoff even when the class release is later.
export function orderedWindows(pre?: Window, post?: Window, learning?: Window) {
  return (!pre || !post || pre.opens_at < post.opens_at) &&
    (!pre || !learning || pre.opens_at <= learning.opens_at) &&
    (!post || !learning || learning.opens_at < post.opens_at);
}
