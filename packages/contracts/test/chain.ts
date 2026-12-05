import { Common, Mainnet } from '@ethereumjs/common';
import { createEVM, type EVM } from '@ethereumjs/evm';
import { Address, bytesToHex, hexToBytes } from '@ethereumjs/util';
import { Interface } from 'ethers';
import { compileAll, type Compiled } from '../scripts/compile.ts';

const compiled = compileAll();

export const account = (n: number): Address =>
  new Address(hexToBytes(`0x${n.toString(16).padStart(40, '0')}`));

export interface Deployed {
  address: Address;
  iface: Interface;
}

export type Outcome = { ok: true; value: unknown } | { ok: false; error: string };

/** A throwaway in-memory EVM. Nothing here touches a network or real value. */
export class Chain {
  time = 1_800_000_000n;
  private readonly evm: EVM;
  private constructor(evm: EVM) {
    this.evm = evm;
  }

  static async create(): Promise<Chain> {
    const common = new Common({ chain: Mainnet });
    return new Chain(await createEVM({ common }));
  }

  private block() {
    const header = {
      number: 1n,
      timestamp: this.time,
      coinbase: account(0),
      gasLimit: 30_000_000n,
      baseFeePerGas: 0n,
      difficulty: 0n,
      prevRandao: new Uint8Array(32),
      getBlobGasPrice: () => 0n,
    };
    return { header } as never;
  }

  advance(seconds: number | bigint): void {
    this.time += BigInt(seconds);
  }

  async deploy(
    name: keyof ReturnType<typeof compileAll> & string,
    args: unknown[],
    from: Address,
  ): Promise<Deployed> {
    const contract: Compiled | undefined = compiled[name];
    if (!contract) throw new Error(`unknown contract ${name}`);
    const iface = new Interface(contract.abi as never);
    const data = contract.bytecode + iface.encodeDeploy(args).slice(2);
    const result = await this.evm.runCall({
      caller: from,
      origin: from,
      data: hexToBytes(data as `0x${string}`),
      gasLimit: 30_000_000n,
      block: this.block(),
      skipBalance: true,
    });
    if (result.execResult.exceptionError || !result.createdAddress) {
      throw new Error(
        `deploy of ${name} failed: ${result.execResult.exceptionError?.error ?? 'no address'} ${describe(iface, result.execResult.returnValue)}`,
      );
    }
    return { address: result.createdAddress, iface };
  }

  async send(target: Deployed, fn: string, args: unknown[], from: Address): Promise<Outcome> {
    const result = await this.evm.runCall({
      caller: from,
      origin: from,
      to: target.address,
      data: hexToBytes(target.iface.encodeFunctionData(fn, args) as `0x${string}`),
      gasLimit: 30_000_000n,
      block: this.block(),
      skipBalance: true,
    });
    if (result.execResult.exceptionError) {
      return { ok: false, error: describe(target.iface, result.execResult.returnValue) };
    }
    const decoded = target.iface.decodeFunctionResult(
      fn,
      bytesToHex(result.execResult.returnValue),
    );
    return { ok: true, value: decoded.length === 1 ? decoded[0] : decoded };
  }

  /** Calls and throws if it reverted. */
  async ok(target: Deployed, fn: string, args: unknown[], from: Address): Promise<unknown> {
    const outcome = await this.send(target, fn, args, from);
    if (!outcome.ok) throw new Error(`${fn} reverted: ${outcome.error}`);
    return outcome.value;
  }
}

function describe(iface: Interface, data: Uint8Array): string {
  if (data.length === 0) return 'revert';
  const hex = bytesToHex(data);
  const parsed = iface.parseError(hex);
  if (parsed) return parsed.name;
  // Error(string) from a plain require, used only by the test tokens.
  try {
    return new Interface(['error Error(string)']).parseError(hex)?.args[0] ?? hex;
  } catch {
    return hex;
  }
}
