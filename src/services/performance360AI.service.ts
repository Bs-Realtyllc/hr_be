/**
 * Sends an EmployeeSnapshot to the configured AI provider and returns a
 * structured AIDraft + bias flags. The prompt is kept separate from the
 * transport so provider swaps don't require touching this file.
 */
import { createAIProvider } from '../pkg/ai/factory';
import type { EmployeeSnapshot } from './performance360Aggregator.service';
import type { AIDraft, BiasFlag } from '../../drizzle/schema';
import type { AIResponse } from '../pkg/ai/provider.interface';

const RECENCY_THRESHOLD = Number(process.env.PERF_360_RECENCY_THRESHOLD ?? 0.25);

function detectBiasFlags(snap: EmployeeSnapshot): BiasFlag[] {
  const flags: BiasFlag[] = [];

  // Recency bias — attendance
  const attDiff = Math.abs(snap.last30.attendanceRate - snap.full.attendanceRate);
  if (attDiff / (snap.full.attendanceRate || 1) > RECENCY_THRESHOLD) {
    flags.push({
      type: 'recency',
      message: `Attendance in the last 30 days (${snap.last30.attendanceRate}%) differs significantly from the full period (${snap.full.attendanceRate}%). Consider whether recent performance is representative.`,
      module: 'attendance',
    });
  }

  // Recency bias — standup rate
  const sdDiff = Math.abs(snap.last30.standupRate - snap.full.standupRate);
  if (sdDiff / (snap.full.standupRate || 1) > RECENCY_THRESHOLD) {
    flags.push({
      type: 'recency',
      message: `Standup submission rate shifted in the last 30 days (${snap.last30.standupRate}% vs ${snap.full.standupRate}% for the full period).`,
      module: 'standups',
    });
  }

  // Thin data
  if (snap.full.issuesAssigned === 0) {
    flags.push({ type: 'thin_data', message: 'No task/issue data found for this period — issue tracking may not be used by this employee.', module: 'issues' });
  }
  if (snap.full.standupsSubmitted === 0) {
    flags.push({ type: 'thin_data', message: 'No standup entries found for this period.', module: 'standups' });
  }

  // New employee
  if (snap.employee.tenureDays < 90) {
    flags.push({ type: 'new_employee', message: `Employee has been with the company for only ${snap.employee.tenureDays} days. Data is limited — weight qualitative signals more than metrics.` });
  }

  return flags;
}

function buildPrompt(snap: EmployeeSnapshot, flags: BiasFlag[]): string {
  return `You are an objective HR analyst. Write a structured 360° performance review FIRST DRAFT for a manager to review and edit.

Rules:
- Use gender-neutral language (refer to the employee by name, not pronouns).
- Use constructive, specific language: "demonstrates", "contributes to", "has shown growth in".
- Never speculate about attitude, personality, or character — only observable data.
- If data is thin for a module, acknowledge the limitation instead of inferring.
- Keep each strength and growth area to 1–2 sentences max.

EMPLOYEE: ${snap.employee.name}
DESIGNATION: ${snap.employee.designation ?? 'N/A'}
DEPARTMENT: ${snap.employee.department ?? 'N/A'}
REVIEW PERIOD: ${snap.period.start} to ${snap.period.end}
TENURE: ${snap.employee.tenureDays} days

PERFORMANCE DATA:
${JSON.stringify({ full_period: snap.full, last_30_days: snap.last30 }, null, 2)}

RECENT STANDUP ENTRIES (qualitative signal):
${snap.qualitative.recentStandups.map(s => `  [${s.date}] Worked on: ${s.workedOn}${s.blockers ? ` | Blockers: ${s.blockers}` : ''}`).join('\n') || '  None available'}

ACTIVE GOALS:
${snap.qualitative.activeGoals.map(g => `  - ${g.title} (${g.status}, ${g.progress}% progress)`).join('\n') || '  None'}

LAST PERFORMANCE REVIEW:
${snap.qualitative.lastReview ? `  Period: ${snap.qualitative.lastReview.period}, Rating: ${snap.qualitative.lastReview.overallRating ?? 'N/A'}/5, Strengths noted: ${snap.qualitative.lastReview.strengths ?? 'N/A'}` : '  No prior review on record'}

BIAS FLAGS DETECTED:
${flags.length > 0 ? flags.map(f => `  [${f.type.toUpperCase()}] ${f.message}`).join('\n') : '  None'}

DATA CONFIDENCE: ${snap.dataConfidence}

Respond with ONLY valid JSON in this exact shape:
{
  "summary": "2–3 sentence executive summary of overall performance",
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "areas_for_growth": ["area 1", "area 2"],
  "notable_patterns": "1 paragraph on patterns, trends, or anything worth a manager's attention",
  "suggested_goals": ["suggested goal for next period 1", "suggested goal 2"],
  "data_confidence": "${snap.dataConfidence}"
}`;
}

export interface GenerateResult {
  aiDraft: AIDraft;
  biasFlags: BiasFlag[];
  modelUsed: string;
  tokensUsed: number | undefined;
}

export async function generateDraft(snap: EmployeeSnapshot): Promise<GenerateResult> {
  const provider = createAIProvider();
  const flags = detectBiasFlags(snap);

  const response: AIResponse = await provider.complete([
    {
      role: 'system',
      content: 'You are an objective HR analyst. You respond only with valid JSON — no markdown, no explanation, no preamble.',
    },
    {
      role: 'user',
      content: buildPrompt(snap, flags),
    },
  ], { temperature: 0.3, maxTokens: 2048 });

  let aiDraft: AIDraft;
  try {
    // Strip markdown code fences if the model wrapped the JSON
    const cleaned = response.text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    aiDraft = JSON.parse(cleaned);
  } catch {
    throw new Error(`AI returned non-JSON response. Raw: ${response.text.slice(0, 300)}`);
  }

  return {
    aiDraft,
    biasFlags: flags,
    modelUsed: response.model,
    tokensUsed: response.tokensUsed,
  };
}
