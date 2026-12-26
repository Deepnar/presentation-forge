import * as store from '../src/projects/store-postgres.js';
import { postgresWorkerContracts } from './turn-worker-postgres-fixture.js';
import { discoveryScenario } from './turn-discovery-fixture.js';
import { discoveryProcessContract } from './turn-discovery-process-contract.js';
discoveryProcessContract('SQLite', discoveryScenario);
await postgresWorkerContracts(label => discoveryProcessContract(label, t => discoveryScenario(t, store)));
