import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'contracts');
const FILES = ['CampaignEscrow.sol', 'TestToken.sol'] as const;

export interface Compiled {
  abi: unknown[];
  bytecode: string;
}

interface SolcOutput {
  errors?: { severity: string; formattedMessage: string }[];
  contracts: Record<
    string,
    Record<string, { abi: unknown[]; evm: { bytecode: { object: string } } }>
  >;
}

/** Compiles every contract in `contracts/`. Throws on any error or warning, so a build never hides a problem. */
export function compileAll(): Record<string, Compiled> {
  const input = {
    language: 'Solidity',
    sources: Object.fromEntries(
      FILES.map((file) => [file, { content: readFileSync(join(root, file), 'utf8') }]),
    ),
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: 'cancun',
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
    },
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input))) as SolcOutput;
  const problems = (output.errors ?? []).filter((e) => e.severity !== 'info');
  if (problems.length > 0) {
    throw new Error(problems.map((p) => p.formattedMessage).join('\n'));
  }
  const result: Record<string, Compiled> = {};
  for (const file of Object.values(output.contracts)) {
    for (const [name, contract] of Object.entries(file)) {
      result[name] = { abi: contract.abi, bytecode: `0x${contract.evm.bytecode.object}` };
    }
  }
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const compiled = compileAll();
  for (const [name, c] of Object.entries(compiled)) {
    console.log(`${name}: ${(c.bytecode.length - 2) / 2} bytes`);
  }
}
