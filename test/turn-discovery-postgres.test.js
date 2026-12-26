import * as store from '../src/projects/store-postgres.js';
import { postgresWorkerContracts } from './turn-worker-postgres-fixture.js';
import { discoveryScenario } from './turn-discovery-fixture.js';
import { discoveryContract } from './turn-discovery-contract.js';
await postgresWorkerContracts(label => discoveryContract(label, t => discoveryScenario(t, store)));
