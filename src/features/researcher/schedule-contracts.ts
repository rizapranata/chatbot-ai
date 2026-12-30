import type { ActivityWindow } from "../activities/contracts";
export type ResearchSchedule = {
  id: string;
  code: string;
  runs: {id:string;code:string}[];
  scheduled: boolean;
  classes: {id:string; name:string; teacher:string; members:number; participants:string[]; locked:boolean;
    revision:number; pre:ActivityWindow|null; post:ActivityWindow|null; meetings:ActivityWindow[]}[];
  pre: ActivityWindow | null;
  post: ActivityWindow | null;
  meetings: ActivityWindow[];
};
