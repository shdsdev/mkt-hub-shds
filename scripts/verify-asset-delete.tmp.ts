import 'dotenv/config';
import postgres from 'postgres';
import { deleteAsset } from '../src/modules/signatures/assets';

async function main() {
  const organizationId = '295b9a58-cd73-44f9-9457-efa937eb9809';
  const assetId = '81a8fc43-3de8-434c-b06a-fac35092b338';
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const before = await sql`select id, filename from signature_assets where organization_id=${organizationId} and id=${assetId}`;
  console.log('before', before);
  await deleteAsset({ userId: '11111111-1111-4111-8111-111111111111', organizationId }, assetId);
  const after = await sql`select id, filename from signature_assets where organization_id=${organizationId} and id=${assetId}`;
  console.log('after', after);
  await sql.end();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
