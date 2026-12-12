import { connection } from 'next/server';
import { getDatabase } from '@/server/db';
import { getEnvironment } from '@/config/env';
import { getAuthEnvironment } from '@/config/auth-env';
import { currentIdentity } from '@/server/auth/current';
import { managementHttp } from '@/server/materials/management-http';
async function handle(request:Request){
 await connection();
 return managementHttp(getDatabase(),getEnvironment(),new URL(getAuthEnvironment().AUTH_BASE_URL).origin,currentIdentity)(request);
}
export const GET=handle;
export const POST=handle;
export const PATCH=handle;
