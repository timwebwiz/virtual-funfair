import { readFile } from 'node:fs/promises';
import createRuntime from './public/angelscript-runtime.mjs';
import { RIDES } from './public/activities.js';
import { PASS_PRICES } from './public/park-passes.js';

const [script, wasmBinary] = await Promise.all([
  readFile(new URL('./transaction-policy.as', import.meta.url), 'utf8'),
  readFile(new URL('./public/angelscript-runtime.wasm', import.meta.url))
]);
const runtime = await createRuntime({ wasmBinary });
const rules = Array.from({ length: 4 }, (_, kind) => {
  if (!runtime.ccall('build_model', 'number', ['string', 'number'], [script, kind])) {
    throw new Error(`Transaction policy: ${runtime.UTF8ToString(runtime._model_error())}`);
  }
  if (runtime._model_part_count() !== 1) throw new Error('Invalid transaction policy size');
  const offset = runtime._model_parts() / Float32Array.BYTES_PER_ELEMENT;
  const part = Array.from(runtime.HEAPF32.slice(offset, offset + 9));
  if (part.length !== 9 || part[0] !== 0 || part[1] !== 0 || part[2] !== 1 ||
      !Number.isSafeInteger(part[3]) || part[3] < 1 ||
      !Number.isSafeInteger(part[4]) || part[4] < 0 ||
      part[5] !== 1 || part[6] !== 1 || part[7] !== 1 || part[8] !== 0) {
    throw new Error('Invalid transaction policy');
  }
  return part;
});

export const TRANSACTION_POLICY = Object.freeze({
  rideTickets: rules[0][3],
  full: Object.freeze({ tokens: rules[1][3], tickets: rules[1][4] }),
  area: Object.freeze({ tokens: rules[2][3], tickets: rules[2][4] }),
  tokensPerTicket: rules[3][3]
});
if (Object.values(RIDES).some(ride => ride.ticketCost !== TRANSACTION_POLICY.rideTickets) ||
    ['full', 'area'].some(kind => ['tokens', 'tickets'].some(currency =>
      PASS_PRICES[kind][currency] !== TRANSACTION_POLICY[kind][currency]))) {
  throw new Error('Published prices do not match the AngelScript transaction policy');
}
