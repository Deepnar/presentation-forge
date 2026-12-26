import { scenario } from './runtime-fixture.js';
import { providerContract } from './provider-contract.js';
providerContract('SQLite',t=>scenario(t));
