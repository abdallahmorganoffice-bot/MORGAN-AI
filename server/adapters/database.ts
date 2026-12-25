import fs from 'fs';
import path from 'path';
import { createInitialDatabaseState, SEED_CATEGORIES, SEED_SERVICES } from '../../src/shared/seed';
import type { DatabaseState } from '../../src/shared/types';
import type { DatabaseAdapter } from './types';

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export class AtomicJsonDatabaseAdapter implements DatabaseAdapter {
  public readonly adapterName = 'AtomicJsonDatabaseAdapter';
  private readonly filePath: string;
  private readonly dataDir: string;
  private state: DatabaseState;

  constructor(dataDir?: string) {
    this.dataDir = path.resolve(dataDir || process.env.DATA_DIR || './data');
    this.filePath = path.join(this.dataDir, 'morgan_ai_store.json');
    this.ensureDir();
    this.state = this.load();
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  private load(): DatabaseState {
    if (!fs.existsSync(this.filePath)) {
      const initial = createInitialDatabaseState();
      this.syncEnvFlags(initial);
      this.persist(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (!parsed || !parsed.meta || !Array.isArray(parsed.services)) {
        throw new Error('Corrupt store schema');
      }
      const catalogChanged = this.syncSeedCatalog(parsed);
      this.syncEnvFlags(parsed);
      if (catalogChanged) {
        this.persist(parsed);
      }
      return parsed;
    } catch {
      const backupPath = `${this.filePath}.corrupt.${Date.now()}.bak`;
      try {
        fs.copyFileSync(this.filePath, backupPath);
      } catch {
        // Ignore backup error if file disappeared
      }
      const initial = createInitialDatabaseState();
      this.syncEnvFlags(initial);
      this.persist(initial);
      return initial;
    }
  }

  private syncSeedCatalog(state: DatabaseState): boolean {
    let changed = false;
    if (!Array.isArray(state.categories)) {
      state.categories = [];
      changed = true;
    }
    const existingCatIds = new Set(state.categories.map((c) => c.id));
    for (const cat of SEED_CATEGORIES) {
      if (!existingCatIds.has(cat.id)) {
        state.categories.push(deepClone(cat));
        existingCatIds.add(cat.id);
        changed = true;
      }
    }
    const existingSrvIds = new Set(state.services.map((s) => s.id));
    const seedById = new Map(SEED_SERVICES.map((s) => [s.id, s]));
    for (const srv of state.services) {
      const seedMatch = seedById.get(srv.id);
      if (seedMatch && !srv.unavailableReason && seedMatch.unavailableReason) {
        srv.unavailableReason = deepClone(seedMatch.unavailableReason);
        changed = true;
      }
      if (!srv.itemType) {
        srv.itemType = seedMatch?.itemType ?? 'service';
        changed = true;
      }
    }
    for (const srv of SEED_SERVICES) {
      if (!existingSrvIds.has(srv.id)) {
        state.services.push(deepClone(srv));
        existingSrvIds.add(srv.id);
        changed = true;
      }
    }
    if (!Array.isArray(state.dailyReports)) {
      state.dailyReports = [];
      changed = true;
    }
    if (!Array.isArray(state.marketingCampaigns)) {
      state.marketingCampaigns = [];
      changed = true;
    }
    if (!Array.isArray(state.promoAssets)) {
      state.promoAssets = [];
      changed = true;
    }
    if (!Array.isArray(state.promoSchedules)) {
      state.promoSchedules = [];
      changed = true;
    }
    if (!Array.isArray(state.customRobots)) {
      state.customRobots = [];
      changed = true;
    }
    if (!Array.isArray(state.robotMissions)) {
      state.robotMissions = [];
      changed = true;
    }
    if (!Array.isArray(state.evolutionProposals)) {
      state.evolutionProposals = [];
      changed = true;
    }
    if (!Array.isArray(state.securityEvents)) {
      state.securityEvents = [];
      changed = true;
    }
    if (!Array.isArray(state.phoneRecoveryChallenges)) {
      state.phoneRecoveryChallenges = [];
      changed = true;
    }
    if (!Array.isArray(state.manualPayments)) {
      state.manualPayments = [];
      changed = true;
    }
    if (!Array.isArray(state.payoutRequests)) {
      state.payoutRequests = [];
      changed = true;
    }
    if (!state.settings.ownerPayoutChannels) {
      state.settings.ownerPayoutChannels = {
        bank: {
          enabled: false,
          accountHolder: '',
          bankName: state.settings.payoutBankName || '',
          country: state.settings.payoutCountry || '',
          currency: state.settings.payoutCurrency || 'USD',
          ibanOrAccount: '',
          swiftBic: '',
          instapayOrLocalHandle: '',
          instructions: '',
        },
        paypal: {
          enabled: false,
          paypalEmail: '',
          paypalMeUrl: '',
          instructions: '',
        },
        binance: {
          enabled: false,
          binancePayId: '',
          cryptoNetwork: 'TRC20',
          walletAddress: '',
          instructions: '',
        },
      };
      changed = true;
    }
    if ((state.meta.version ?? 1) < 6) {
      state.meta.version = 6;
      changed = true;
    }
    return changed;
  }

  private syncEnvFlags(state: DatabaseState): void {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    const geminiProv = state.providers.find((p) => p.id === 'prov-gemini');
    if (geminiProv) {
      geminiProv.configured = hasGemini;
      geminiProv.mode = hasGemini ? 'LIVE' : 'UNCONFIGURED';
    }
    const hasLiveStripe = Boolean(process.env.STRIPE_SECRET_KEY);
    const livePayProv = state.providers.find((p) => p.id === 'prov-payment-live');
    if (livePayProv) {
      livePayProv.configured = hasLiveStripe;
      livePayProv.mode = hasLiveStripe && process.env.PAYMENT_MODE === 'live' ? 'LIVE' : 'UNCONFIGURED';
    }
    if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
      state.settings.seoBaseUrl = process.env.APP_URL;
    }
  }

  private persist(nextState: DatabaseState): void {
    this.ensureDir();
    const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  public read(): DatabaseState {
    return deepClone(this.state);
  }

  public mutate<T>(fn: (state: DatabaseState) => T): T {
    const draft = deepClone(this.state);
    const result = fn(draft);
    draft.meta.updatedAt = new Date().toISOString();
    this.persist(draft);
    this.state = draft;
    return result;
  }

  public resetForTests(): void {
    const initial = createInitialDatabaseState();
    this.syncEnvFlags(initial);
    this.persist(initial);
    this.state = initial;
  }

  public exportBackup(): string {
    return JSON.stringify(this.state, null, 2);
  }
}

export class FirestoreAdapterPlaceholder implements DatabaseAdapter {
  public readonly adapterName = 'FirestoreDatabaseAdapter';
  read(): DatabaseState {
    throw new Error('Firestore adapter is not yet provisioned. Use AtomicJsonDatabaseAdapter or configure Firebase.');
  }
  mutate<T>(): T {
    throw new Error('Firestore adapter is not yet provisioned. See /docs/ARCHITECTURE.md for migration steps.');
  }
}
