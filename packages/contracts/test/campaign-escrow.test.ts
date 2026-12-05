import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeFee } from '@wassla/domain';
import { Chain, account, type Deployed } from './chain.ts';

const UNIT = 10_000n; // token base units per cent (a 6-decimal EUR token)
const cents = (n: number | bigint): bigint => BigInt(n) * UNIT;
const DAY = 24 * 60 * 60;

const CREATOR = account(10);
const PLATFORM = account(11);
const ANNA = account(20);
const BEN = account(21);
const CARA = account(22);
const STRANGER = account(99);

const State = { Active: 0n, Funded: 1n, Settled: 2n, Failed: 3n, Cancelled: 4n } as const;

interface World {
  chain: Chain;
  token: Deployed;
  escrow: Deployed;
  deadline: bigint;
}

async function world(
  opts: {
    goalCents?: number;
    minFeeCents?: bigint;
    tokenName?: 'TestToken' | 'FeeOnTransferToken';
  } = {},
): Promise<World> {
  const chain = await Chain.create();
  const token = await chain.deploy(opts.tokenName ?? 'TestToken', [], account(1));
  const deadline = chain.time + BigInt(7 * DAY);
  const escrow = await chain.deploy(
    'CampaignEscrow',
    [
      token.address.toString(),
      CREATOR.toString(),
      PLATFORM.toString(),
      cents(opts.goalCents ?? 10_000), // 100.00 EUR
      deadline,
      BigInt(30 * DAY),
      400,
      UNIT,
      opts.minFeeCents ?? 100n,
    ],
    account(1),
  );
  for (const backer of [ANNA, BEN, CARA, STRANGER]) {
    await chain.ok(token, 'mint', [backer.toString(), cents(1_000_000)], account(1));
    await chain.ok(token, 'approve', [escrow.address.toString(), cents(1_000_000)], backer);
  }
  return { chain, token, escrow, deadline };
}

const balance = async (w: World, who: { toString(): string }) =>
  (await w.chain.ok(w.token, 'balanceOf', [who.toString()], account(1))) as bigint;
const stateOf = async (w: World) => (await w.chain.ok(w.escrow, 'state', [], account(1))) as bigint;
const pledge = (w: World, who: typeof ANNA, amountCents: number | bigint) =>
  w.chain.send(w.escrow, 'pledge', [cents(amountCents)], who);
const reverted = (outcome: { ok: boolean; error?: string }, name: string) => {
  assert.equal(outcome.ok, false, `expected revert ${name}`);
  assert.equal((outcome as { error: string }).error, name);
};
const pastDeadline = (w: World) => w.chain.advance(7 * DAY + 1);

test('refuses nonsense parameters at deployment', async () => {
  const chain = await Chain.create();
  const token = await chain.deploy('TestToken', [], account(1));
  const base = [
    token.address.toString(),
    CREATOR.toString(),
    PLATFORM.toString(),
    cents(10_000),
    chain.time + 1000n,
    1000n,
    400,
    UNIT,
    100n,
  ];
  const bad: [string, unknown[]][] = [
    ['token is not a contract', [account(5).toString(), ...base.slice(1)]],
    [
      'creator is the platform',
      [base[0], PLATFORM.toString(), PLATFORM.toString(), ...base.slice(3)],
    ],
    ['goal is not whole cents', [...base.slice(0, 3), cents(10_000) + 1n, ...base.slice(4)]],
    ['deadline is in the past', [...base.slice(0, 4), chain.time - 1n, ...base.slice(5)]],
    ['no delivery window', [...base.slice(0, 5), 0n, ...base.slice(6)]],
    ['fee above 100%', [...base.slice(0, 6), 10_001, ...base.slice(7)]],
    ['zero goal', [...base.slice(0, 3), 0n, ...base.slice(4)]],
  ];
  for (const [label, args] of bad) {
    await assert.rejects(
      chain.deploy('CampaignEscrow', args, account(1)),
      /InvalidParameters/,
      label,
    );
  }
});

test('records pledges per backer and counts each backer once', async () => {
  const w = await world();
  assert.equal((await pledge(w, ANNA, 2_000)).ok, true);
  assert.equal((await pledge(w, ANNA, 500)).ok, true);
  assert.equal((await pledge(w, BEN, 1_000)).ok, true);
  assert.equal(await w.chain.ok(w.escrow, 'totalPledged', [], ANNA), cents(3_500));
  assert.equal(await w.chain.ok(w.escrow, 'backerCount', [], ANNA), 2n);
  assert.equal(await w.chain.ok(w.escrow, 'pledged', [ANNA.toString()], ANNA), cents(2_500));
  assert.equal(await balance(w, w.escrow.address), cents(3_500));
});

test('rejects bad pledges and leaves the books untouched', async () => {
  const w = await world();
  reverted(await w.chain.send(w.escrow, 'pledge', [0n], ANNA), 'InvalidAmount');
  reverted(await w.chain.send(w.escrow, 'pledge', [cents(10) + 1n], ANNA), 'InvalidAmount');
  reverted(await pledge(w, CREATOR, 100), 'CreatorCannotPledge');
  // No allowance: the token refuses, and the whole pledge unwinds.
  const broke = account(77);
  reverted(await w.chain.send(w.escrow, 'pledge', [cents(100)], broke), 'TransferFailed');
  assert.equal(await w.chain.ok(w.escrow, 'totalPledged', [], ANNA), 0n);
  assert.equal(await w.chain.ok(w.escrow, 'backerCount', [], ANNA), 0n);
  pastDeadline(w);
  reverted(await pledge(w, ANNA, 100), 'NotAcceptingPledges');
});

test('refuses a token that keeps a cut of every transfer', async () => {
  const w = await world({ tokenName: 'FeeOnTransferToken' });
  reverted(await pledge(w, ANNA, 1_000), 'UnexpectedTokenBehaviour');
  assert.equal(await w.chain.ok(w.escrow, 'totalPledged', [], ANNA), 0n);
});

test('a missed goal refunds every backer in full, once', async () => {
  const w = await world();
  await pledge(w, ANNA, 3_000);
  await pledge(w, BEN, 2_000);
  reverted(await w.chain.send(w.escrow, 'close', [], STRANGER), 'DeadlineNotReached');
  reverted(await w.chain.send(w.escrow, 'refund', [], ANNA), 'RefundNotOpen');

  pastDeadline(w);
  await w.chain.ok(w.escrow, 'close', [], STRANGER);
  assert.equal(await stateOf(w), State.Failed);
  await w.chain.ok(w.escrow, 'close', [], STRANGER); // safe to repeat
  reverted(await w.chain.send(w.escrow, 'release', [], STRANGER), 'NotFunded');

  const before = await balance(w, ANNA);
  await w.chain.ok(w.escrow, 'refund', [], ANNA);
  assert.equal((await balance(w, ANNA)) - before, cents(3_000));
  reverted(await w.chain.send(w.escrow, 'refund', [], ANNA), 'NothingToRefund');
  reverted(await w.chain.send(w.escrow, 'refund', [], STRANGER), 'NothingToRefund');
  await w.chain.ok(w.escrow, 'refund', [], BEN);
  assert.equal(await balance(w, w.escrow.address), 0n);
});

test('refund works without anyone calling close first', async () => {
  const w = await world();
  await pledge(w, ANNA, 1_000);
  pastDeadline(w);
  await w.chain.ok(w.escrow, 'refund', [], ANNA);
  assert.equal(await stateOf(w), State.Failed);
});

test('a funded campaign pays the creator the net and the platform the fee after approval', async () => {
  const w = await world();
  await pledge(w, ANNA, 6_000);
  await pledge(w, BEN, 4_000); // exactly the goal: 100.00 EUR
  pastDeadline(w);
  await w.chain.ok(w.escrow, 'close', [], STRANGER);
  assert.equal(await stateOf(w), State.Funded);

  reverted(await w.chain.send(w.escrow, 'release', [], STRANGER), 'NotApproved');
  reverted(await w.chain.send(w.escrow, 'approveDelivery', [], CREATOR), 'OnlyPlatform');
  reverted(await w.chain.send(w.escrow, 'approveDelivery', [], STRANGER), 'OnlyPlatform');
  reverted(await w.chain.send(w.escrow, 'refund', [], ANNA), 'RefundNotOpen');

  await w.chain.ok(w.escrow, 'approveDelivery', [], PLATFORM);
  reverted(await w.chain.send(w.escrow, 'approveDelivery', [], PLATFORM), 'AlreadyApproved');
  assert.equal(await balance(w, CREATOR), 0n); // approval moves no money

  await w.chain.ok(w.escrow, 'release', [], STRANGER); // anyone can trigger it
  assert.equal(await balance(w, PLATFORM), cents(400)); // 4.00 EUR
  assert.equal(await balance(w, CREATOR), cents(9_600)); // 96.00 EUR
  assert.equal(await balance(w, w.escrow.address), 0n);
  assert.equal(await stateOf(w), State.Settled);

  reverted(await w.chain.send(w.escrow, 'release', [], STRANGER), 'NotFunded');
  reverted(await w.chain.send(w.escrow, 'refund', [], ANNA), 'RefundNotOpen');
});

test('pledges above the goal are kept and split by the same fee rule', async () => {
  const w = await world();
  await pledge(w, ANNA, 8_000);
  await pledge(w, BEN, 7_000); // 150.00 EUR for a 100.00 goal
  pastDeadline(w);
  await w.chain.ok(w.escrow, 'approveDelivery', [], PLATFORM);
  await w.chain.ok(w.escrow, 'release', [], STRANGER);
  assert.equal(await balance(w, PLATFORM), cents(600));
  assert.equal(await balance(w, CREATOR), cents(14_400));
});

test('if delivery is never approved the backers get their money back after the window', async () => {
  const w = await world();
  await pledge(w, ANNA, 6_000);
  await pledge(w, BEN, 4_000);
  pastDeadline(w);
  await w.chain.ok(w.escrow, 'close', [], STRANGER);

  w.chain.advance(29 * DAY);
  reverted(await w.chain.send(w.escrow, 'refund', [], ANNA), 'RefundNotOpen');

  w.chain.advance(2 * DAY); // past deadline + 30 days
  reverted(await w.chain.send(w.escrow, 'approveDelivery', [], PLATFORM), 'DeliveryWindowClosed');
  await w.chain.ok(w.escrow, 'refund', [], ANNA);
  assert.equal(await stateOf(w), State.Failed);
  await w.chain.ok(w.escrow, 'refund', [], BEN);
  assert.equal(await balance(w, w.escrow.address), 0n);
  reverted(await w.chain.send(w.escrow, 'approveDelivery', [], PLATFORM), 'NotFunded');
  reverted(await w.chain.send(w.escrow, 'release', [], STRANGER), 'NotFunded');
});

test('approval at the last moment of the window still counts', async () => {
  const w = await world();
  await pledge(w, ANNA, 10_000);
  w.chain.advance(7 * DAY + 30 * DAY); // exactly deadline + window
  await w.chain.ok(w.escrow, 'approveDelivery', [], PLATFORM);
  await w.chain.ok(w.escrow, 'release', [], STRANGER);
  assert.equal(await stateOf(w), State.Settled);
});

test('only the creator can cancel, and only before the first pledge', async () => {
  const w = await world();
  reverted(await w.chain.send(w.escrow, 'cancel', [], PLATFORM), 'OnlyCreator');
  reverted(await w.chain.send(w.escrow, 'cancel', [], ANNA), 'OnlyCreator');
  await w.chain.ok(w.escrow, 'cancel', [], CREATOR);
  assert.equal(await stateOf(w), State.Cancelled);
  reverted(await pledge(w, ANNA, 100), 'NotAcceptingPledges');

  const w2 = await world();
  await pledge(w2, ANNA, 100);
  reverted(await w2.chain.send(w2.escrow, 'cancel', [], CREATOR), 'HasPledges');
});

test('the platform fee is never larger than the pledged total', async () => {
  // Total 0.50 EUR against a 1.00 EUR minimum fee: the fee is capped at the total.
  const w = await world({ goalCents: 50 });
  await pledge(w, ANNA, 50);
  pastDeadline(w);
  await w.chain.ok(w.escrow, 'approveDelivery', [], PLATFORM);
  await w.chain.ok(w.escrow, 'release', [], STRANGER);
  assert.equal(await balance(w, PLATFORM), cents(50));
  assert.equal(await balance(w, CREATOR), 0n);
});

test('the fee matches computeFee from the domain package, cent for cent', async () => {
  const w = await world();
  const amounts: number[] = [];
  for (let n = 0; n <= 1_500; n += 1) amounts.push(n);
  amounts.push(
    1_999,
    2_000,
    2_499,
    2_500,
    2_501,
    8_000,
    12_345,
    99_999,
    100_000,
    1_000_000,
    123_456_789,
  );
  for (const amount of amounts) {
    const [fee, net] = (await w.chain.ok(w.escrow, 'settlement', [cents(amount)], ANNA)) as [
      bigint,
      bigint,
    ];
    assert.equal(fee, cents(computeFee(amount)), `fee for ${amount} cents`);
    assert.equal(fee + net, cents(amount), `fee + net for ${amount} cents`);
  }
});
