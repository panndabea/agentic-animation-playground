// Compatibility shim: the Nebius client now lives in the provider-independent AI service.
export { parseModelJson, AIError as NebiusError } from './ai.js';
export const NEBIUS_BASE_URL = 'https://api.tokenfactory.nebius.com/v1/';
