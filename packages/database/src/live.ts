import type {Database} from './index.js';
export function createLiveRepository(database:Database){return {
 async revision(){const result=await database.pool.query('SELECT revision::text FROM appointment_live_state WHERE singleton');if(!result.rows[0])throw new Error('Live state unavailable');return result.rows[0].revision as string;},
};}
export type LiveRepository=ReturnType<typeof createLiveRepository>;
