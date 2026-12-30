/* Checks for the idea card, the guided Engenheiro, the local repository and the server sign-in. Run: npm test */
import assert from 'node:assert/strict';
import { annualQty, computeFinancials, ideaStats, nextProtocol, parseProtocol, sanitizeDraft, applyPatch, newIdea, publicView, sanitizeCfg, boardView } from './ideaModel';
import { emptyAnswers, engDraft, firstOpen, sanitizeAnswers, shortTitle, stepDone } from './engineerFlow';
import { createLocalRepo } from '../services/ideasRepo';
import { login, verify } from '../server/respAuth';
import { sanitizeEngineerTurn } from '../services/agentPrompts';
import { sanitizeFeedback, sanitizeSnap, snapKey } from './snapshot';

let n = 0;
const test = async (name: string, fn: () => unknown) => { await fn(); n++; console.log('ok', name); };
const mem = (): Storage => { const m = new Map<string, string>(); return { getItem: (k) => (m.has(k) ? (m.get(k) as string) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: () => null, get length() { return m.size; } } as Storage; };

(async () => {
  await test('protocol format, parse and next number', () => {
    assert.equal(parseProtocol(' cr 2026 7 '), 'CR-2026-007');
    assert.equal(parseProtocol('CR-2026-012'), 'CR-2026-012');
    assert.equal(parseProtocol('XX-1'), null);
    assert.equal(nextProtocol(['CR-2026-001', 'CR-2026-009', 'CR-2025-050'], 2026), 'CR-2026-010');
    assert.equal(nextProtocol([], 2027), 'CR-2027-001');
  });

  await test('money: saving, payback and the informal band', () => {
    assert.equal(annualQty(10, 'day'), 2200);
    assert.equal(annualQty(500, 'month'), 6000);
    const f = computeFinancials({ cur: 'BRL', current: 2, future: 1.5, qty: 6000, oneTime: 1500, informal: true });
    assert.equal(f.annualSaving, 3000);
    assert.equal(f.paybackMonths, 6);
    assert.deepEqual(f.range, { low: 2100, high: 3900 });
    assert.equal(computeFinancials({ current: 2, future: null, qty: 10 }).annualSaving, null);
  });

  await test('guided Engenheiro: steps, origin from the button and the draft', () => {
    let a = emptyAnswers('BRL');
    assert.equal(firstOpen(a), 'idea');
    a = sanitizeAnswers({ idea: 'Trocar o pano de limpeza descartável por um lavável na linha 3. Gasta muito.' }, a);
    assert.equal(stepDone('idea', a), true);
    a = sanitizeAnswers({ freqN: '40', freqPer: 'day', freqWhat: 'times' }, a);
    a = sanitizeAnswers({ adapt: 'none' }, a);
    assert.equal(firstOpen(a), 'cost');
    a = sanitizeAnswers({ current: '1,50', future: '0.30', originChoice: 'guess' }, a);
    assert.equal(firstOpen(a), 'review');
    const d = engDraft(a, [{ role: 'user', text: 'oi' }], 'pt');
    assert.equal(d.estimateOrigin, 'Estimativa informal');
    assert.equal(d.financials.qty, 8800);
    assert.equal(d.financials.annualSaving, 10560);
    assert.equal(d.financials.paybackMonths, 0);
    assert.ok(d.validationPending.includes('val.cost') && d.validationPending.includes('val.qty'));
    assert.equal(d.title, 'Trocar o pano de limpeza descartável por um lavável na linha 3');
    assert.equal(engDraft({ ...a, originChoice: 'quote' }, [], 'pt').estimateOrigin, 'Cotação');
    assert.equal(engDraft({ ...a, originChoice: 'system' }, [], 'pt').estimateOrigin, 'Referência de sistema');
    assert.ok(shortTitle('x'.repeat(90)).endsWith('…'));
  });

  await test('AI turn cannot skip to the review with answers missing', () => {
    const t = sanitizeEngineerTurn({ reply: 'Pronto!', step: 'review', answers: { idea: 'menos retrabalho' } }, emptyAnswers());
    assert.equal(t.step, 'freq');
    assert.equal(t.answers.idea, 'menos retrabalho');
  });

  await test('draft sanitizer: anonymous by default, no picture kept', () => {
    const d = sanitizeDraft({ title: '', summary: 'Ideia', financials: { current: 3, future: 2, qty: 10, form: { img: 'data:image/jpeg;base64,AAAA', title: 'x' } }, estimateOrigin: 'Cotação' });
    assert.ok(d);
    assert.equal(d!.authorName, 'Anônimo');
    assert.equal(d!.financials.annualSaving, 10);
    assert.equal((d!.financials.form as Record<string, unknown>).img, undefined);
    assert.equal(sanitizeDraft({ title: '', summary: '' }), null);
  });

  await test('local repository: submit, lookup, comment visible to the author', async () => {
    const repo = createLocalRepo({ storage: mem() });
    const p = await repo.submit({ title: 'Pano lavável', summary: 'troca', sector: 'Linha 3', authorName: '', estimateOrigin: 'Estimativa informal', financials: { current: 1.5, future: 0.3, qty: 8800 } });
    const y = new Date().getFullYear();
    assert.equal(p.protocol, `CR-${y}-001`);
    assert.equal(p.status, 'recebida');
    const p2 = await repo.submit({ title: 'Outra', summary: '' });
    assert.equal(p2.protocol, `CR-${y}-002`);
    await repo.update(p.protocol, { status: 'em_analise', note: 'Vamos medir o consumo na semana que vem.' }, 'Responsável');
    const pub = await repo.lookup(p.protocol.toLowerCase());
    assert.ok(pub);
    assert.equal(pub!.status, 'em_analise');
    assert.equal(pub!.statusHistory[1].note, 'Vamos medir o consumo na semana que vem.');
    assert.equal((pub as unknown as Record<string, unknown>).contact, undefined);
    assert.equal(await repo.lookup(`CR-${y}-099`), null);
    const all = await repo.list();
    assert.equal(all.length, 2);
  });

  await test('statistics keep informal and validated savings apart', () => {
    const mk = (o: Record<string, unknown>, st: string, val = false) => {
      let i = newIdea(sanitizeDraft({ title: 'x', summary: '', ...o })!, 'CR-2026-00' + Math.floor(Math.random() * 9), 'id');
      i = applyPatch(i, { status: st as 'implantada', validated: val }, 'R');
      return i;
    };
    const L = [
      mk({ authorName: 'Ana', sector: 'Linha 1', financials: { current: 2, future: 1, qty: 100 } }, 'implantada'),
      mk({ authorName: 'Ana', sector: 'Linha 1', financials: { current: 5, future: 1, qty: 10 } }, 'em_analise'),
      mk({ authorName: '', sector: 'Linha 2', financials: { current: 3, future: 1, qty: 10 } }, 'em_teste', true),
      mk({ authorName: 'Bia', sector: 'Linha 2', financials: { current: 9, future: 1, qty: 10 } }, 'arquivada'),
    ];
    const s = ideaStats(L);
    assert.equal(s.total, 4); assert.equal(s.implanted, 1); assert.equal(s.inReview, 2);
    assert.equal(s.savingValidated.BRL, 120); assert.equal(s.savingEstimated.BRL, 40);
    assert.deepEqual(s.ranking.map((r) => r.name), ['Ana', 'Bia']);
    assert.deepEqual(ideaStats(L, 'implanted').ranking.map((r) => r.name), ['Ana']);
    assert.equal(publicView(L[0]).statusHistory.length, 2);
  });

  await test('V8.5 company settings: at least one door stays open, goal kept clean', async () => {
    const c = sanitizeCfg({ doors: { steps: false, engineer: false, form: false }, goal: '-5', goalCur: 'xx', rankOn: false });
    assert.equal(c.doors.form, true); assert.equal(c.goal, null); assert.equal(c.goalCur, 'BRL'); assert.equal(c.rankOn, false); assert.equal(c.goalOn, true);
    assert.equal(sanitizeCfg({ goal: 120000.456 }).goal, 120000.46);
    const repo = createLocalRepo({ storage: mem() });
    assert.equal((await repo.getCfg()).doors.steps, true);
    await repo.setCfg({ doors: { steps: false, engineer: true, form: true }, goal: 50000, rankOn: true, showNames: false });
    const g = await repo.getCfg();
    assert.equal(g.doors.steps, false); assert.equal(g.goal, 50000); assert.equal(g.showNames, false);
  });

  await test('V8.5 panel: implemented saving against the goal, ideas of the month, no contact', () => {
    const now = new Date(), y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0');
    const mk = (o: Record<string, unknown>, st: string, proto: string) => {
      let i = newIdea(sanitizeDraft({ title: 'x', summary: '', contact: 'a@b.test', ...o })!, proto, 'id');
      if (st !== 'recebida') i = applyPatch(i, { status: st as 'implantada' }, 'R');
      return i;
    };
    const old = mk({ authorName: 'Caio', financials: { current: 50, future: 1, qty: 100 } }, 'implantada', `CR-${y}-009`);
    old.createdAt = `${y - 1}-06-01T10:00:00.000Z`;
    const L = [
      mk({ title: 'Pano', authorName: 'Ana Souza', sector: 'Linha 1', financials: { current: 2, future: 1, qty: 100 } }, 'implantada', `CR-${y}-001`),
      mk({ title: 'Cola', authorName: '', financials: { current: 5, future: 1, qty: 100 } }, 'em_analise', `CR-${y}-002`),
      mk({ title: 'Luz', authorName: 'Bia', financials: { current: 9, future: 1, qty: 10 } }, 'arquivada', `CR-${y}-003`),
      old,
    ];
    const b = boardView(L, { goal: 1000 }, now);
    assert.equal(b.month, `${y}-${m}`);
    assert.equal(b.saved, 100 + 4900); // the older idea was implemented this year
    assert.equal(b.goal, 1000);
    assert.deepEqual(b.rank.map((r) => r.title), ['Cola', 'Pano']);
    assert.equal(b.rank[1].first, 'Ana'); assert.equal(b.rank[0].first, '');
    assert.equal(JSON.stringify(b).includes('a@b.test'), false);
    assert.equal(boardView(L, { showNames: false }, now).rank[1].first, '');
    assert.equal(boardView(L, { rankOn: false }, now).rank.length, 0);
  });

  await test('server sign-in: right password, wrong password, forged token', () => {
    process.env.FBC_AUTH_SECRET = 'test-secret-0123456789abcdef';
    process.env.FBC_ADMIN_EMAIL = 'gestor@fabrica.test';
    process.env.FBC_ADMIN_PASSWORD = 'senha-forte-123';
    assert.equal(login('gestor@fabrica.test', 'errada'), null);
    const r = login(' Gestor@Fabrica.test ', 'senha-forte-123');
    assert.ok(r);
    const req = (tok: string) => new Request('https://x.test/', { headers: { authorization: 'Bearer ' + tok } });
    assert.equal(verify(req(r!.token))!.role, 'admin');
    const [b] = r!.token.split('.');
    assert.equal(verify(req(b + '.AAAA')), null);
    assert.equal(verify(req(r!.token), Date.now() + 13 * 3600 * 1000), null);
  });

  await test('one page snapshot: written once, unguessable key, feedback never changes the numbers', async () => {
    const mem: Record<string, string> = {};
    const st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } } as unknown as Storage;
    const r = createLocalRepo({ storage: st });
    assert.equal(snapKey('CR-001', 0, 'short'), null);
    assert.equal(sanitizeSnap({ id: 'CR-001', rev: 0, s: 'abcdefgh1', form: null }), null);
    await r.snapPut({ id: 'CR-001', rev: 0, s: 'abcdefgh1', title: 'Suporte', form: { current: '2', future: '1.5', img: 'javascript:x', snap: { s: 'x' } } });
    await r.snapPut({ id: 'CR-001', rev: 0, s: 'abcdefgh1', title: 'Outro', form: { current: '9' } });
    const x = await r.snapGet('CR-001', 0, 'abcdefgh1');
    assert.equal(x!.title, 'Suporte'); assert.equal(x!.form.current, '2'); assert.equal(x!.form.img, ''); assert.equal('snap' in x!.form, false);
    assert.equal(await r.snapGet('CR-001', 0, 'zzzzzzzz1'), null);
    assert.equal(await r.snapGet('CR-002', 0, 'abcdefgh1'), null);
    const y = await r.snapFeedback('CR-001', 0, 'abcdefgh1', { kind: 'adjust', name: 'Rui', text: 'Volume parece alto' });
    assert.equal(y.feedback.length, 1); assert.equal(y.form.current, '2');
    await assert.rejects(r.snapFeedback('CR-001', 0, 'abcdefgh1', { kind: 'bogus', text: 'x' }));
    assert.equal(sanitizeFeedback({ kind: 'ok' })!.kind, 'ok');
  });

  console.log(n, 'idea tests passed');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
