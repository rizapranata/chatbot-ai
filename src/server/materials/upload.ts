import { open, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { AppError } from '../http/errors';
import { storageRoot, storePdf } from './storage';
export const MAX_PDF_BYTES=100*1024*1024;
// Read bounded chunks to disk, never request.formData() on an unbounded body.
export async function receivePdf(request:Request){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/pdf')throw new AppError('INVALID_INPUT',400);
 const declared=request.headers.get('content-length');
 if(declared!==null && (!/^\d+$/.test(declared)||Number(declared)>MAX_PDF_BYTES))throw new AppError('INVALID_INPUT',400);
 const reader=request.body?.getReader();if(!reader)throw new AppError('INVALID_INPUT',400);
 const temp=path.join(await storageRoot(),`upload-${randomUUID()}.tmp`);
 const file=await open(temp,'wx',0o600);let size=0;
 try{
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;
   if(size>MAX_PDF_BYTES){await reader.cancel();throw new AppError('INVALID_INPUT',400);}
   await file.writeFile(part.value);
  }
  await file.close();
  if(declared!==null && Number(declared)!==size)throw new AppError('INVALID_INPUT',400);
  if(size<5)throw new AppError('INVALID_INPUT',400);
  try{const stored=await storePdf(temp);return {checksum:stored.checksum};}catch{throw new AppError('INVALID_INPUT',400);}
 }finally{await file.close().catch(()=>{});reader.releaseLock();await unlink(temp).catch(()=>{});}
}
