/* Quick checks for calculateCostReduction. Run: npm test */
import assert from 'node:assert/strict';
import { calculateCostReduction, fcrDefaults, irrBisection, type FcrInputs } from './costReduction';

const base = (o: Partial<FcrInputs> = {}): FcrInputs => ({
  ...fcrDefaults(), current: 100, future: 90, volumes: [{ label: 'A', qty: 1000 }, { label: 'B', qty: 0 }], ...o,
});
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
let n = 0;
const test = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

test('zero cost gives immediate payback and Go', () => {
  const r = calculateCostReduction(base());
  assert.equal(r.valid, true);
  assert.equal(r.annualSaving, 10000);
  assert.equal(r.payback, 0);
  assert.equal(r.immediate, true);
  assert.equal(r.recommendation, 'go');
  assert.equal(r.reason, 'go_free');
});

test('payback above the 12-month limit asks for review', () => {
  const r = calculateCostReduction(base({ tool: 15000 }));
  near(r.payback, 18);
  assert.equal(r.recommendation, 'review');
  assert.equal(r.reason, 'review_pb');
  const g = calculateCostReduction(base({ tool: 10000 }));
  near(g.payback, 12);
  assert.equal(g.recommendation, 'go');
});

test('negative saving: High confidence is No Go, Low confidence is Review', () => {
  const hi = calculateCostReduction(base({ future: 110, confidence: 'High' }));
  assert.equal(hi.recommendation, 'nogo');
  assert.ok(Number.isNaN(hi.payback));
  const lo = calculateCostReduction(base({ future: 110, confidence: 'Low' }));
  assert.equal(lo.recommendation, 'review');
  assert.equal(lo.reason, 'review_conf');
  const none = calculateCostReduction(base({ future: 110 }));
  assert.equal(none.reason, 'review_noconf');
  const strat = calculateCostReduction(base({ future: 110, confidence: 'High', strategic: true }));
  assert.equal(strat.reason, 'review_strat');
});

test('payment plan that does not match the cost blocks the calculation', () => {
  const r = calculateCostReduction(base({ tool: 1000, payments: [{ year: 2027, amount: 600 }, { year: 2028, amount: 300 }] }));
  assert.equal(r.valid, false);
  assert.ok(r.errors.includes('payTotal'));
  assert.equal(r.recommendation, 'pending');
  near(r.remaining, 100);
  const ok = calculateCostReduction(base({ tool: 1000, payments: [{ year: 2027, amount: 600 }, { year: 2028, amount: 399.995 }] }));
  assert.equal(ok.valid, true);
});

test('IRR only with exactly one sign change', () => {
  assert.ok(Number.isNaN(irrBisection([-100, 230, -132]).irr));
  assert.equal(irrBisection([-100, 230, -132]).signChanges, 2);
  const one = irrBisection([-100, 110]);
  near(one.irr, 0.1, 1e-9);
});

test('first year prorated by SoP month, NPV with end-of-year flows', () => {
  const r = calculateCostReduction(base({ sop: '2027-07', tool: 12000, rate: 10, fixedBaseYear: null }));
  assert.equal(r.baseYear, 2027);
  near(r.flows[0].saving, 10000 * 6 / 12);
  near(r.flows[0].net, 5000 - 12000);
  assert.equal(r.flows.length, 4);
  const exp = [-7000, 10000, 10000, 10000].reduce((a, v, i) => a + v / Math.pow(1.1, i + 1), 0);
  near(r.npv, exp);
  const dec = calculateCostReduction(base({ sop: '2027-12' }));
  near(dec.flows[0].saving, 10000 / 12);
});

test('fixed base year keeps ideas comparable', () => {
  const late = calculateCostReduction(base({ sop: '2029-01', investmentYear: 2029 }));
  assert.equal(late.baseYear, 2027);
  assert.equal(late.flows[0].net, 0);
  const free = calculateCostReduction(base({ sop: '2029-01', investmentYear: 2029, fixedBaseYear: null }));
  assert.equal(free.baseYear, 2029);
});

test('validation: volume, Other description and horizon', () => {
  assert.ok(calculateCostReduction(base({ volumes: [{ label: 'A', qty: 0 }] })).errors.includes('volume'));
  assert.ok(calculateCostReduction(base({ otherQty: 5 })).errors.includes('otherDesc'));
  assert.equal(calculateCostReduction(base({ otherQty: 5, otherDesc: 'Bus' })).volume, 1005);
  assert.ok(calculateCostReduction(base({ sop: '2031-01' })).errors.includes('horizon'));
  assert.ok(calculateCostReduction(base({ tool: 10, payments: [{ year: 2031, amount: 10 }] })).errors.includes('horizon'));
  assert.ok(calculateCostReduction(base({ current: null })).errors.includes('required'));
  assert.ok(calculateCostReduction(base({ rate: 120 })).errors.includes('range'));
});

console.log(`${n} tests passed`);
