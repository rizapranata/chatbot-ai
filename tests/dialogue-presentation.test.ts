import { expect, it } from "vitest";
import type { ChatTurn } from "../src/features/dialogue/contracts";
import { turnMessage, turnModeLabel } from "../src/features/dialogue/presentation";
const turn: ChatTurn = {id:"qa",commandId:"qa",message:"test",reply:null,mode:"UNAVAILABLE",status:"EXPIRED",createdAt:"2026-12-20T07:00:00Z",assessment:"UNASSESSABLE",fixture:true};
it("explains expired and stale replies without labeling them as AI help",()=>{
 for(const status of ["EXPIRED","STALE","CANCELLED"]){expect(turnModeLabel({...turn,status})).toBeNull();expect(turnMessage({...turn,status})).not.toContain("Respons tidak diterapkan");}
 expect(turnMessage(turn)).toContain("Batas waktu tunggu habis");
});
it("warns about a long queue without encouraging duplicate messages",()=>{
 expect(turnMessage({...turn,status:"QUEUED"},Date.parse(turn.createdAt)+31000)).toContain("tidak perlu mengirim ulang");
 expect(turnMessage({...turn,status:"QUEUED"},Date.parse(turn.createdAt)+1000)).toContain("mengantre");
});
it("shows completed text and labels process-only guidance accurately",()=>{
 const done={...turn,status:"DONE",mode:"PROCESS_ONLY",reply:"Ceritakan alasanmu."};
 expect(turnMessage(done)).toBe(done.reply);expect(turnModeLabel(done)).toBe("Arahan kegiatan");
});
