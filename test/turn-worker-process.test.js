import { scenario } from './runtime-fixture.js';
import { postgresWorkerContracts } from './turn-worker-postgres-fixture.js';
import { turnWorkerProcessContract } from './turn-worker-process-contract.js';
turnWorkerProcessContract('SQLite', scenario);
await postgresWorkerContracts(turnWorkerProcessContract);
