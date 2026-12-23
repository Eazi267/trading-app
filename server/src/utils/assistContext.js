import { AsyncLocalStorage } from 'node:async_hooks'

// While a Super Admin is in assist mode, every request they make runs "inside" this context: it holds who the real
// admin is and which client they are helping. utils/auditLog.js reads it, so anything the existing routes record as
// "done by the client" (wallet_bound, deposit requested...) is written down as done by the ADMIN, on behalf of the
// client, without editing each route. AsyncLocalStorage follows the request through every await.
export const assistStore = new AsyncLocalStorage()
