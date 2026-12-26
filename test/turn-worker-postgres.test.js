import { postgresWorkerContracts } from './turn-worker-postgres-fixture.js';
import { turnWorkerContract } from './turn-worker-contract.js';
await postgresWorkerContracts(turnWorkerContract);
