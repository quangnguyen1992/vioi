// Opt-in AI category suggestions in quick input. The model is replaced by a recording fake: these tests cover
// when Vioi may ask (consent, allowance, nothing found locally), what leaves Vioi (no amounts, only this book's
// categories of the right type) and that the answer is never trusted beyond "one of the offered ids".
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { scrubForAi, AI_FREE_MONTHLY, type Categorizer, type CategoryOption } from '../src/ai.ts';

const calls: { text: string; kind: string; options: CategoryOption[] }[] = [];
let answer: (o: readonly CategoryOption[]) => string | null = o => o.find(x => x.name === 'Ăn uống')?.id ?? null;
const fake: Categorizer = { async pick(text, kind, options) { calls.push({ text, kind, options: [...options] }); return answer(options); } };

const h = await harness({}, { categorizer: fake });
const { app, signIn, bearer } = h;
test.after(() => h.close());
const A = await signIn('ai-a@example.test'), B = await signIn('ai-b@example.test');
type S = typeof A;
const post = (s: S, url: string, payload: unknown) => app.inject({ method: 'POST', url, headers: bearer(s.token!), payload: payload as object });
const acct = async (s: S, name: string, type: string) => (await post(s, `/v1/households/${s.household}/accounts`, { name, type })).json().id as string;
const food = await acct(A, 'Ăn uống', 'expense'); await acct(A, 'Đi lại', 'expense'); await acct(A, 'Lương', 'income'); await acct(A, 'Ví', 'asset');
const bFood = await acct(B, 'Ăn uống', 'expense');
const qp = (s: S, text: string) => post(s, `/v1/households/${s.household}/quick-parse`, { text });
const consent = (s: S, granted: boolean) => post(s, '/v1/me/consents', { kind: 'ai_assist', version: 'v1', granted });

test('scrubbing removes every amount and number', () => {
  assert.equal(scrubForAi('trà đá vỉa hè 15k'), 'trà đá vỉa hè');
  assert.equal(scrubForAi('bún chả 1tr2 với 2.500.000đ và 3 triệu rưỡi'), 'bún chả với và');
  assert.ok(!/\d/.test(scrubForAi('a1b2 300 4,5 99vnd 7 củ')));
});

test('no consent: the model is never asked', async () => {
  const r = (await qp(A, 'trà đá vỉa hè 15k')).json();
  assert.deepEqual([r.suggestedAccount, r.source, r.parsed.amount], [null, null, 15_000]);
  assert.equal(calls.length, 0);
});

test('with consent: asked only when history and rules find nothing, without the amount, with this book\'s categories of the right type', async () => {
  assert.equal((await consent(A, true)).statusCode, 200);
  calls.length = 0;
  const r = (await qp(A, 'trà đá vỉa hè 15k')).json();
  assert.deepEqual([r.suggestedAccount?.id, r.source, r.parsed.amount], [food, 'ai', 15_000]);
  assert.equal(calls.length, 1);
  assert.equal(/\d/.test(calls[0]!.text), false);
  assert.equal(calls[0]!.text, 'trà đá vỉa hè');
  assert.deepEqual(calls[0]!.options.map(o => o.name).sort(), ['Ăn uống', 'Đi lại']);
  assert.equal(calls[0]!.kind, 'expense');
  // a keyword rule match never reaches the model
  calls.length = 0;
  assert.equal((await qp(A, 'grab đi làm 45k')).json().source, 'rules');
  assert.equal(calls.length, 0);
});

test('the answer must be one of the offered ids; anything else is no suggestion', async () => {
  answer = () => bFood;                                   // another book's category
  assert.deepEqual((await qp(A, 'bánh tráng nướng 20k')).json().suggestedAccount, null);
  answer = () => 'not-an-id';
  assert.equal((await qp(A, 'bánh tráng nướng 20k')).json().source, null);
  answer = () => null;
  assert.equal((await qp(A, 'bánh tráng nướng 20k')).json().source, null);
  answer = o => o.find(x => x.name === 'Ăn uống')?.id ?? null;
});

test('withdrawing consent stops the calls; the monthly allowance is enforced', async () => {
  assert.equal((await consent(A, false)).statusCode, 200);
  calls.length = 0;
  await qp(A, 'xôi xéo 15k');
  assert.equal(calls.length, 0);
  await consent(A, true);
  const used = Number((await h.owner<{ used: number }>(`select used from ai_usage where user_id = $1`, [A.userId]))[0]!.used);
  for (let i = used; i < AI_FREE_MONTHLY; i++) await qp(A, 'xôi xéo 15k');
  calls.length = 0;
  const r = (await qp(A, 'xôi xéo 15k')).json();
  assert.deepEqual([r.source, calls.length], [null, 0]);
  assert.equal(Number((await h.owner<{ used: number }>(`select used from ai_usage where user_id = $1`, [A.userId]))[0]!.used), AI_FREE_MONTHLY);
  // another person's allowance is their own
  await consent(B, true);
  calls.length = 0;
  assert.equal((await qp(B, 'xôi xéo 15k')).json().suggestedAccount?.id, bFood);
  assert.equal(calls.length, 1);
});

test('the allowance functions take no user id and refuse an anonymous caller', async () => {
  await assert.rejects(h.owner(`set role vioi_app; select ai_assist_take(10)`));
  await h.owner('reset role');
  await assert.rejects(h.owner(`select ai_assist_take(10, 'x')`));
});
