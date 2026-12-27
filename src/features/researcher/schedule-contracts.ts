import type { ActivityWindow } from "../activities/contracts";
export type ResearchSchedule = {
  id: string;
  code: string;
  scheduled: boolean;
  pre: ActivityWindow | null;
  post: ActivityWindow | null;
  meetings: ActivityWindow[];
};
