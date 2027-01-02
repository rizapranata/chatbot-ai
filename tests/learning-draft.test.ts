import { describe, expect, it } from "vitest";
import { draftInputs } from "../src/features/learning/draft";
import { evidenceSchema } from "../src/features/learning/contracts";

describe("conversation draft compatibility", () => {
  it("preserves both maximum-length legacy fields in an accepted conversational response", () => {
    const opinion = "a".repeat(4000), reason = "b".repeat(4000);
    const input = draftInputs({draft:{opinion, reason},fixture:false,investigation:null});
    expect(input.response).toBe(`Pendapat: ${opinion}\n\nAlasan: ${reason}`);
    expect(evidenceSchema.parse(input)).toEqual(input);
  });
  it("resumes narrative drafts and keeps an empty submitted draft empty", () => {
    expect(draftInputs({draft:{response:"Jawaban lengkap"},fixture:false,investigation:null})).toEqual({response:"Jawaban lengkap"});
    expect(draftInputs({draft:{},fixture:false,investigation:null})).toEqual({response:""});
  });
  it("keeps synthetic evaluator fields separate", () => {
    expect(draftInputs({draft:{opinion:"contoh",reason:"alasan"},fixture:true,investigation:null})).toEqual({opinion:"contoh",reason:"alasan"});
  });
});
