import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  buildOfflineIntelligenceReport,
  computeDailyMetric,
  isEligibleTask,
} from '../../shared/analytics';
import type {
  AIKeyStatus,
  CheckIn,
  DailyPlan,
  ProgressIntelligenceReport,
  Task,
} from '../../shared/types';
import type { DaymarkDatabase } from './database';

const SECRET_NAME = 'gemini_api_key';
const MODEL_ID = 'gemini-helium';

export interface SecretCipher {
  mechanismName: string;
  encrypt(plain: string): string;
  decrypt(ciphertext: string): string;
}

/**
 * Local AES-256-GCM fallback cipher for non-Electron environments or Linux systems
 * without a keyring service. Stored keyfile stays strictly local in dataDir with 0600 perms.
 * Note: Users are clearly informed in Settings that a locally stored API key remains sensitive.
 */
export function createLocalAesCipher(dataDir: string): SecretCipher {
  const keyFile = path.join(dataDir, '.local-cipher.key');
  const getKey = (): Buffer => {
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    return generated;
  };

  return {
    mechanismName: 'Local encrypted storage (AES-256-GCM on this device)',
    encrypt(plain: string): string {
      const key = getKey();
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `aes:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
    },
    decrypt(ciphertext: string): string {
      if (!ciphertext.startsWith('aes:')) throw new Error('Unknown cipher format');
      const [, ivB64, tagB64, dataB64] = ciphertext.split(':');
      const key = getKey();
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(ivB64, 'base64')
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
      const dec = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64')),
        decipher.final(),
      ]);
      return dec.toString('utf8');
    },
  };
}

export class ProgressIntelligenceService {
  constructor(
    private readonly db: DaymarkDatabase,
    private readonly cipher: SecretCipher
  ) {}

  private resolveKey(): { key: string | null; source: 'none' | 'env' | 'local' } {
    const envKey = process.env.GEMINI_API_KEY?.trim();
    if (envKey) {
      return { key: envKey, source: 'env' };
    }
    const stored = this.db.getLocalSecret(SECRET_NAME);
    if (stored) {
      try {
        const plain = this.cipher.decrypt(stored).trim();
        if (plain) return { key: plain, source: 'local' };
      } catch {
        return { key: null, source: 'none' };
      }
    }
    return { key: null, source: 'none' };
  }

  public getKeyStatus(): AIKeyStatus {
    const resolved = this.resolveKey();
    if (!resolved.key) {
      return {
        configured: false,
        source: 'none',
        maskedSuffix: null,
        storageMechanism: this.cipher.mechanismName,
      };
    }
    const suffix = resolved.key.length >= 4 ? resolved.key.slice(-4) : '••••';
    return {
      configured: true,
      source: resolved.source,
      maskedSuffix: `••••${suffix}`,
      storageMechanism:
        resolved.source === 'env'
          ? 'Environment variable (GEMINI_API_KEY)'
          : this.cipher.mechanismName,
    };
  }

  public saveLocalKey(apiKey: string): AIKeyStatus {
    const encrypted = this.cipher.encrypt(apiKey.trim());
    this.db.setLocalSecret(SECRET_NAME, encrypted);
    return this.getKeyStatus();
  }

  public clearLocalKey(): AIKeyStatus {
    this.db.deleteLocalSecret(SECRET_NAME);
    return this.getKeyStatus();
  }

  public async analyze(params: {
    dateStart: string;
    dateEnd: string;
    mode: 'auto' | 'gemini' | 'offline';
    consentConfirmed: boolean;
  }): Promise<{ report: ProgressIntelligenceReport; notice: string | null }> {
    const tasks = this.db.listTasks();
    const checkIns = this.db.listCheckIns();
    const plans = this.db.listPlans();
    const reportId = crypto.randomUUID();

    const offlineBaseline = buildOfflineIntelligenceReport(
      params.dateStart,
      params.dateEnd,
      tasks,
      checkIns,
      plans,
      reportId
    );

    if (params.mode === 'offline') {
      this.db.saveReport(offlineBaseline);
      return { report: offlineBaseline, notice: null };
    }

    const { key } = this.resolveKey();
    if (!key) {
      if (params.mode === 'gemini') {
        this.db.saveReport(offlineBaseline);
        return {
          report: offlineBaseline,
          notice:
            'No Gemini API key is configured. Generated an offline local analysis from your stored records instead.',
        };
      }
      this.db.saveReport(offlineBaseline);
      return {
        report: offlineBaseline,
        notice: 'Running in offline mode (no Gemini API key configured).',
      };
    }

    if (!params.consentConfirmed) {
      throw new Error(
        'Consent is required before sending your task and check-in summary to the Gemini API.'
      );
    }

    try {
      const summaryPayload = this.buildSanitizedPromptData(
        params.dateStart,
        params.dateEnd,
        tasks,
        checkIns,
        plans
      );

      const ai = new GoogleGenAI({
        apiKey: key,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        store: false,
        system_instruction:
          'You are Progress Intelligence inside DAYMARK, a calm personal planning desktop app. Analyze ONLY the factual JSON data supplied. Never fabricate achievements, never infer facts unsupported by the records, and never treat productivity as a measure of personal worth. Be honest, constructive, specific, and non-judgmental. Clearly separate factual observations from interpretive suggestions.',
        input: `Analyze this local productivity record from ${params.dateStart} to ${params.dateEnd} and return JSON strictly matching the schema:\n${JSON.stringify(summaryPayload)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reflection: { type: 'string' },
              wentWell: { type: 'array', items: { type: 'string' } },
              leftUnfinished: { type: 'array', items: { type: 'string' } },
              recurringObstacles: { type: 'array', items: { type: 'string' } },
              patternsAcrossDays: { type: 'array', items: { type: 'string' } },
              improvementSuggestions: { type: 'array', items: { type: 'string' } },
              monthlySummary: { type: 'string' },
              tomorrowPriorities: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'reflection',
              'wentWell',
              'leftUnfinished',
              'recurringObstacles',
              'patternsAcrossDays',
              'improvementSuggestions',
              'tomorrowPriorities',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error('Empty response from Gemini API');
      const parsed = JSON.parse(raw) as {
        reflection: string;
        wentWell: string[];
        leftUnfinished: string[];
        recurringObstacles: string[];
        patternsAcrossDays: string[];
        improvementSuggestions: string[];
        monthlySummary?: string;
        tomorrowPriorities: string[];
      };

      const report: ProgressIntelligenceReport = {
        ...offlineBaseline,
        mode: 'gemini',
        model: MODEL_ID,
        reflection: parsed.reflection,
        wentWell: Array.isArray(parsed.wentWell) ? parsed.wentWell : [],
        leftUnfinished: Array.isArray(parsed.leftUnfinished) ? parsed.leftUnfinished : [],
        recurringObstacles: Array.isArray(parsed.recurringObstacles)
          ? parsed.recurringObstacles
          : [],
        patternsAcrossDays: Array.isArray(parsed.patternsAcrossDays)
          ? parsed.patternsAcrossDays
          : [],
        improvementSuggestions: Array.isArray(parsed.improvementSuggestions)
          ? parsed.improvementSuggestions
          : [],
        monthlySummary: parsed.monthlySummary || offlineBaseline.monthlySummary,
        tomorrowPriorities: Array.isArray(parsed.tomorrowPriorities)
          ? parsed.tomorrowPriorities
          : [],
        disclaimer:
          'Interpretations generated by Gemini from the consented date-range summary above. Factual metrics come directly from your local SQLite database.',
      };
      this.db.saveReport(report);
      return { report, notice: null };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini API';
      this.db.saveReport(offlineBaseline);
      return {
        report: offlineBaseline,
        notice: `Gemini analysis unavailable (${message.slice(0, 120)}). Saved an offline local analysis instead.`,
      };
    }
  }

  private buildSanitizedPromptData(
    dateStart: string,
    dateEnd: string,
    tasks: Task[],
    checkIns: CheckIn[],
    plans: DailyPlan[]
  ) {
    const rangeTasks = tasks.filter(
      (t) => t.scheduledDate >= dateStart && t.scheduledDate <= dateEnd && isEligibleTask(t)
    );
    const rangeCheckIns = checkIns.filter((c) => c.date >= dateStart && c.date <= dateEnd);
    const rangePlans = plans.filter((p) => p.date >= dateStart && p.date <= dateEnd);
    const dates = Array.from(new Set(rangeTasks.map((t) => t.scheduledDate))).sort();

    return {
      dateRange: { start: dateStart, end: dateEnd },
      dailyStats: dates.map((d) => computeDailyMetric(d, rangeTasks, rangeCheckIns, rangePlans)),
      tasks: rangeTasks.slice(0, 150).map((t) => ({
        title: t.title,
        date: t.scheduledDate,
        priority: t.priority,
        category: t.category,
        status: t.status,
        unfinishedReason: t.unfinishedReason,
      })),
      focusStatements: rangePlans
        .filter((p) => p.focusStatement.trim())
        .map((p) => ({ date: p.date, focus: p.focusStatement })),
      checkIns: rangeCheckIns.slice(0, 60).map((c) => ({
        date: c.date,
        recordedAt: c.recordedAt,
        newlyCompletedText: c.newlyCompletedText,
        obstacles: c.obstacles,
        unexpectedActivities: c.unexpectedActivities,
        notes: c.notes,
        unfinishedExplanations: c.unfinishedExplanations,
      })),
    };
  }
}
