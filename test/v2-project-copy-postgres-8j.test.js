import test,{before,after} from 'node:test';
import { Pool } from 'pg';
import * as store from '../src/projects/store-postgres.js';
import { createSourceRegistry } from '../src/projects/sources.js';
import { seed } from './v2-tool-fixture.js';
import { projectCopyContracts } from './v2-project-copy-contract.js';
import { waitForPgLock } from './v2-citation-references-contract.js';
const url=process.env.TEST_PG_URL;
if(!url)test('Project copy PostgreSQL: backend unavailable, six contracts unexecuted',t=>t.skip('TEST_PG_URL is required: a PostgreSQL these tests may write to.'));
else {
  const database='forge_copy_j5_'+process.pid+'_'+Date.now().toString(36),maintenance=new Pool({connectionString:url,connectionTimeoutMillis:3000});
  const connection=new URL(url);connection.pathname='/'+database;const previous=process.env.FORGE_PROJECTS_DATABASE_URL;
  before(async()=>{await maintenance.query(`CREATE DATABASE "${database}"`);process.env.FORGE_PROJECTS_DATABASE_URL=connection.href;await store.__testReset();});
  after(async()=>{await store.closeProjectStore();if(previous===undefined)delete process.env.FORGE_PROJECTS_DATABASE_URL;else process.env.FORGE_PROJECTS_DATABASE_URL=previous;
    try{await maintenance.query(`DROP DATABASE "${database}"`);}finally{await maintenance.end();}});
  projectCopyContracts((name,body)=>test('Project copy PostgreSQL: '+name,{timeout:15000},body),async()=>{
    const {doc}=await store.createProject({owner:'owner',title:'Copy fixture',scenes:seed()}),binding={id:doc.id,owner:'owner'};
    return {store,binding,dialect:'postgres',registry:createSourceRegistry(store),query:(sql,params=[])=>store.withRuntimeTransaction(binding,tx=>tx.query(sql,params)),waitForLock:()=>waitForPgLock(store)};
  });
}
