import { redact } from "./redactor.ts";

export type MemoryRole = "user" | "assistant" | "system";
export type MemorySource = "user" | "assistant" | "app";

export interface MemoryTurn {
  role: MemoryRole;
  text: string;
  at: Date;
}

export interface MemoryFact {
  key: string;
  value: string;
  source: MemorySource;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemoryContext {
  turns: readonly MemoryTurn[];
  facts: readonly MemoryFact[];
}

export interface MemoryOptions {
  now?: () => Date;
  maxTurns?: number;
  turnTtlDays?: number;
  factTtlDays?: number;
}

interface UserMemory {
  turns: MemoryTurn[];
  facts: Map<string, MemoryFact>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export class MemoryStore {
  private readonly users = new Map<string, UserMemory>();
  private readonly now: () => Date;
  private readonly maxTurns: number;
  private readonly turnTtlDays: number;
  private readonly factTtlDays: number;

  constructor(options: MemoryOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.maxTurns = options.maxTurns ?? 20;
    this.turnTtlDays = options.turnTtlDays ?? 30;
    this.factTtlDays = options.factTtlDays ?? 180;
  }

  appendTurn(userId: string, role: MemoryRole, text: string): MemoryTurn {
    const memory = this.memoryFor(userId);
    const safe = redact(text).text;
    const turn: MemoryTurn = { role, text: safe, at: this.now() };
    memory.turns.push(turn);
    this.prune(userId);
    return structuredClone(turn);
  }

  remember(
    userId: string,
    key: string,
    value: string,
    source: MemorySource = "user"
  ): MemoryFact {
    const safe = redact(value);
    if (safe.hadSecrets) {
      throw new Error("memory cannot store secrets or full identity data");
    }
    if (!key.trim()) throw new Error("memory key is required");

    const memory = this.memoryFor(userId);
    const at = this.now();
    const previous = memory.facts.get(key);
    const fact: MemoryFact = {
      key,
      value: safe.text,
      source,
      createdAt: previous?.createdAt ?? at,
      updatedAt: at
    };
    memory.facts.set(key, fact);
    return structuredClone(fact);
  }

  getContext(userId: string): MemoryContext {
    this.prune(userId);
    const memory = this.users.get(userId);
    if (!memory) return { turns: [], facts: [] };
    return {
      turns: memory.turns.slice(-this.maxTurns).map((turn) => structuredClone(turn)),
      facts: [...memory.facts.values()]
        .filter((fact) => !this.expired(fact.updatedAt, this.factTtlDays))
        .map((fact) => structuredClone(fact))
    };
  }

  forgetFact(userId: string, key: string): boolean {
    return this.users.get(userId)?.facts.delete(key) ?? false;
  }

  forget(userId: string): void {
    this.users.delete(userId);
  }

  export(userId: string): MemoryContext {
    return this.getContext(userId);
  }

  private prune(userId: string): void {
    const memory = this.users.get(userId);
    if (!memory) return;
    memory.turns = memory.turns
      .filter((turn) => !this.expired(turn.at, this.turnTtlDays))
      .slice(-this.maxTurns);
    for (const [key, fact] of memory.facts.entries()) {
      if (this.expired(fact.updatedAt, this.factTtlDays)) memory.facts.delete(key);
    }
  }

  private expired(at: Date, ttlDays: number): boolean {
    return this.now().getTime() - at.getTime() > ttlDays * DAY_MS;
  }

  private memoryFor(userId: string): UserMemory {
    let memory = this.users.get(userId);
    if (!memory) {
      memory = { turns: [], facts: new Map() };
      this.users.set(userId, memory);
    }
    return memory;
  }
}
