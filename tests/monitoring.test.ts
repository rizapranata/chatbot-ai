import { describe,it,expect } from 'vitest';
import { csvCell,exportCsv } from '../src/server/monitoring/export';
import { flags,type Participant,type Monitoring } from '../src/server/monitoring/service';
const participant:Participant={code:'P-test',group:'CONTROL',fixture:true,participation:null,tests:[],learning:null,events:[],turns:[],notes:[],followups:[]};
describe('monitoring export rules',()=>{
 it('quotes delimiters/newlines and neutralizes formula and whitespace prefixes',()=>{
  for(const input of ['=SUM(1,2)',' +1','\t@cmd','\r-1','\u0000=1','\ntext'])expect(csvCell(input)).toBe('"\''+input+'"');
  expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
  expect(csvCell(false)).toBe('"false"');expect(csvCell(0)).toBe('"0"');
 });
 it('keeps absent tests as explicit rows without inventing eligibility or treatment evidence',()=>{
  const p={...participant,flags:flags(participant)};
  expect(p.flags.analysis_eligible).toBe(false);expect(p.flags.treatment_complete).toBeNull();
  const data={version:'monitoring-v1',mode:'DEVELOPMENT',generatedAt:'fixture',classroom:{code:'=FORMULA',run_code:'fixture'},participants:[p]} as Monitoring;
  const csv=exportCsv(data,'tests');expect(csv).toContain("\"'=FORMULA\"");expect(csv.match(/NOT_STARTED/g)).toHaveLength(2);expect(csv).toContain('P-test');
 });
});
