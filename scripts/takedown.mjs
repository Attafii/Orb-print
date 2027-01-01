import {neon} from '@neondatabase/serverless';

const [digest,mode,confirmation,...extra]=process.argv.slice(2);
if(!/^[a-f0-9]{64}$/.test(digest||'')||extra.length||
 !((mode==='--check'&&confirmation===undefined)||(mode==='--confirm'&&confirmation===digest))){
 console.error('Usage: node scripts/takedown.mjs <64-hex-digest> --check | --confirm <same-digest>');
 process.exit(2);
}
try{
 const connection=process.env.ORBPRINT_OPERATOR_DATABASE_URL;
 const expectedHost=process.env.ORBPRINT_OPERATOR_EXPECTED_HOST;
 const expectedRole=process.env.ORBPRINT_OPERATOR_EXPECTED_ROLE;
 const url=new URL(connection);
 if(url.protocol!=='postgresql:'||!expectedHost||!expectedHost.endsWith('.neon.tech')||url.hostname!==expectedHost||
    !expectedRole||decodeURIComponent(url.username)!==expectedRole||!url.password||url.searchParams.get('sslmode')!=='require')throw Error('Unverified operator target');
 const sql=neon(connection);
 const identity=(await sql`SELECT current_user AS role,has_function_privilege(current_user,'orbprint.takedown_image(text)','EXECUTE') AS can_remove`)[0];
 if(identity?.role!==expectedRole||identity.can_remove!==true)throw Error('Operator role could not be verified');
 if(mode==='--confirm'){
  const removed=(await sql`SELECT orbprint.takedown_image(${digest}) AS removed`)[0];
  console.log(removed?.removed?'Artwork removed and digest blocked.':'No stored artwork; digest blocked.');
 }
 const hasGif=(await sql`SELECT to_regclass('orbprint.artwork_gif') IS NOT NULL AS enabled`)[0]?.enabled===true;
 const status=(await sql`SELECT EXISTS(SELECT 1 FROM orbprint.artwork WHERE digest=${digest}) AS stored,EXISTS(SELECT 1 FROM orbprint.artwork_ban WHERE digest=${digest}) AS blocked`)[0];
 if(hasGif){const row=(await sql`SELECT EXISTS(SELECT 1 FROM orbprint.artwork_gif WHERE digest=${digest}) AS stored`)[0];if(typeof row?.stored!=='boolean')throw Error('GIF verification unavailable');status.stored||=row.stored;}
 console.log(JSON.stringify(status));
 if(mode==='--confirm'&&(status?.stored!==false||status?.blocked!==true))process.exitCode=1;
}catch{
 console.error('Takedown verification failed. Verify the exact operator target in a private shell; no credential was printed.');
 process.exitCode=1;
}
