import { scenario } from './runtime-fixture.js';
import { providerRunContract } from './provider-run-contract.js';
providerRunContract('SQLite', scenario);
