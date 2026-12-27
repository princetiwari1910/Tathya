import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import NumberFlow from '@number-flow/react';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ShieldAlert,
  Copy,
  Check,
  Upload,
  ShieldCheck,
  RotateCcw,
  Bookmark,
  FolderOpen,
  Trash2,
  History as HistoryIcon,
} from 'lucide-react';
import { cleanWallet, defaultWallet } from '@/fixtures/cleanWallet';
import { highRiskWallet } from '@/fixtures/highRiskWallet';
import type {
  RiskResult,
  UsageResponse,
  ReportCreateResponse,
  BatchFlatRow,
  BatchErrorRow,
  AuditVerifyResponse,
  ExplainResponse,
  VerifyReportResponse,
  ApprovalResponse,
  ApprovalDecision,
  SavedInvestigation,
} from '@/types/api';
import { BRAND } from '@/constants/brand';
import { ArrowRight, ScanLine, Network, Shield } from 'lucide-react';
import './workspace.css';
import { DemoGraph } from '@/components/DemoGraph';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAuth } from '@/context/AuthContext';
import {
  API_BASE_URL as BASE,
  API_KEY,
  apiFetch,
  parseErrorMessage,
  apiSaveInvestigation,
  apiListInvestigations,
  apiDeleteInvestigation,
} from '@/lib/api';

const CHAIN = 'ethereum' as const;
const ETH_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

const CLEAN_TEST_ADDRESS = '0x1111111111111111111111111111111111111111';
const HIGH_RISK_TEST_ADDRESS = '0x2222222222222222222222222222222222222222';
const COUNTERPARTY_TEST_ADDRESS = '0x3333333333333333333333333333333333333333';
const SAMPLE_CSV = `address\n${CLEAN_TEST_ADDRESS}\n${HIGH_RISK_TEST_ADDRESS}\n${COUNTERPARTY_TEST_ADDRESS}\n`;

// ── Helpers ────────────────────────────────────────────────────────────────────
function scoreColor(score: number): string {
  if (score >= 70) return '#ff8b7e';
  if (score >= 30) return '#85f5cc';
  return '#61d9b5';
}

function scoreBackground(score: number): string {
  if (score >= 70) return 'rgba(226, 85, 79, 0.12)';
  if (score >= 30) return 'rgba(242, 169, 59, 0.15)';
  return 'rgba(29, 156, 134, 0.12)';
}

function bandBarColor(band: string): string {
  const key = band.toLowerCase();
  if (key === 'severe' || key === 'high') return '#ff8b7e';
  if (key === 'medium') return '#85f5cc';
  return '#61d9b5';
}

function bandTextColor(band: string): string {
  const key = band.toLowerCase();
  if (key === 'severe' || key === 'high') return '#ffa096';
  if (key === 'medium') return '#ffc581';
  return '#85f5cc';
}

function bandLabel(band: string): string {
  const key = band.toLowerCase();
  return { low: 'Low', medium: 'Medium', high: 'High', severe: 'Severe' }[key] ?? band;
}

function isBatchErrorRow(row: BatchFlatRow): row is BatchErrorRow {
  return 'error' in row && row.error !== undefined;
}

function fixtureForAddress(addr: string): RiskResult {
  const lower = addr.toLowerCase();
  if (lower === CLEAN_TEST_ADDRESS) {
    return { ...cleanWallet, address: addr, chain: CHAIN, data_mode: 'fixture' };
  }
  if (lower === HIGH_RISK_TEST_ADDRESS) {
    return { ...highRiskWallet, address: addr, chain: CHAIN, data_mode: 'fixture' };
  }
  return { ...defaultWallet, address: addr, chain: CHAIN, data_mode: 'fixture' };
}

function parseCsvAddresses(csvText: string): string[] {
  return csvText
    .split(/\r?\n/)
    .map(line => line.split(',')[0]?.trim() ?? '')
    .filter(cell => cell.length > 0 && cell.toLowerCase() !== 'address');
}

function csvCell(val: string): string {
  const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  return `"${safe.replace(/"/g, '""')}"`;
}

// ── Risk Gauge ────────────────────────────────────────────────────────────────
function DemoGauge({ score, band }: { score: number; band: string }) {
  const reduced = useReducedMotion();
  const radius = 70;
  const circumference = Math.PI * radius;
  const offset = circumference * (1 - score / 100);
  const color = scoreColor(score);
  const angle = Math.PI * (score / 100) - Math.PI;
  const needleX = 90 + radius * Math.cos(angle);
  const needleY = 90 + radius * Math.sin(angle);

  return (
    <div className="flex flex-col items-center gap-1" role="img" aria-label={`Risk score ${score} out of 100, ${band}`}>
      <svg width="180" height="100" viewBox="0 0 180 100" aria-hidden="true">
        <path d="M 20 90 A 70 70 0 0 1 160 90" fill="none" stroke="rgba(184,227,220,0.12)" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: reduced ? 'none' : 'stroke 0.3s ease' }}
        />
        <line x1={90} y1={90} x2={needleX} y2={needleY} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <text x="20" y="85" fontSize="8" fill="#85f5cc" fontFamily="DM Mono, monospace">0</text>
        <text x="88" y="22" fontSize="8" fill="#ffc581" fontFamily="DM Mono, monospace" textAnchor="middle">50</text>
        <text x="158" y="85" fontSize="8" fill="#ffa096" fontFamily="DM Mono, monospace" textAnchor="end">100</text>
      </svg>
      <div className="tabular-nums text-5xl font-black" style={{ color, fontFamily: 'Arial, sans-serif' }}>
        <NumberFlow value={score} animated={!reduced}/>
      </div>
      <div className="text-xs tracking-widest uppercase" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
        risk score · {bandLabel(band)}
      </div>
    </div>
  );
}

// ── Reason list with visible integer weight sum ───────────────────────────────
function ReasonList({ reasons, score }: { reasons: RiskResult['reasons']; score: number }) {
  const rawSum = reasons.reduce((acc, r) => acc + Math.trunc(r.weight), 0);
  const terms = reasons.map(r => Math.trunc(r.weight));

  return (
    <div className="overflow-x-auto max-w-full">
      <ul className="space-y-3" aria-label="Risk reasons">
        {reasons.map(r => {
          const pts = Math.trunc(r.weight);
          const color = pts >= 30 ? '#ffa096' : pts > 0 ? '#ffc581' : '#85f5cc';
          const barColor = pts >= 30 ? '#ff8b7e' : pts > 0 ? '#85f5cc' : '#61d9b5';
          return (
            <li
              key={r.code}
              className="rounded-lg p-4"
              style={{ background: 'rgba(184,227,220,0.04)', border: '1px solid rgba(184,227,220,0.08)' }}
            >
              <div className="flex items-start justify-between gap-4 mb-1">
                <div>
                  <span className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                    {r.code}
                  </span>
                  <div className="font-semibold text-sm mt-0.5" style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}>
                    {r.title}
                  </div>
                </div>
                <div className="shrink-0 text-sm font-bold tabular-nums" style={{ color }}>
                  {pts > 0 ? `+${pts}` : pts}
                </div>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: '#a5baba' }}>{r.detail}</p>
              <div className="mt-2 h-1 rounded-full" style={{ background: 'rgba(184,227,220,0.08)' }}>
                <div className="h-1 rounded-full" style={{ width: `${Math.min(100, Math.abs(pts))}%`, background: barColor }} />
              </div>
            </li>
          );
        })}
      </ul>

      <div
        className="mt-4 pt-3 flex items-center justify-between text-xs font-mono"
        style={{
          borderTop: '1px solid rgba(184,227,220,0.1)',
          color: '#edf7f4',
          fontFamily: 'DM Mono, monospace',
        }}
      >
        <span>Weight sum</span>
        <span className="tabular-nums font-semibold">
          {terms.length > 0 ? `${terms.join(' + ')} = ${rawSum}` : '0'}
          {rawSum > 100 ? ` (capped at ${score})` : ` → score ${score}`}
        </span>
      </div>
    </div>
  );
}

// ── Main Demo Page ─────────────────────────────────────────────────────────────
export function Demo() {
  const reduced = useReducedMotion();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState<'single' | 'batch' | 'history'>('single');

  // Single wallet screening
  const guest = !isAuthenticated && !API_KEY;
  const requested = useLocation().state?.sample;
  const sampleAddress = [CLEAN_TEST_ADDRESS,HIGH_RISK_TEST_ADDRESS].includes(requested) ? String(requested) : '';
  const [address, setAddress] = useState(sampleAddress);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<RiskResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wakingUpBanner, setWakingUpBanner] = useState(false);
  const [isNetworkFallback, setIsNetworkFallback] = useState(false);

  // Saved investigations
  const [savedInvestigations, setSavedInvestigations] = useState<SavedInvestigation[]>([]);
  const [savingInvestigation, setSavingInvestigation] = useState(false);
  const [saveSuccessToast, setSaveSuccessToast] = useState(false);
  const [sessionRestoredBanner, setSessionRestoredBanner] = useState(false);

  // Usage & Config
  const [checksUsed, setChecksUsed] = useState<number>(0);
  const [quota, setQuota] = useState<number | null>(null);

  // Retry ref
  const lastRetryRef = useRef<(() => void) | null>(null);

  // What-if / Explainability
  const [explainData, setExplainData] = useState<ExplainResponse | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  // Report & Attestation
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportSha256, setReportSha256] = useState<string | null>(null);
  const [copiedAttestCmd, setCopiedAttestCmd] = useState(false);

  // Evidence pack & Proof summary copy
  const [downloadingEvidence, setDownloadingEvidence] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [copiedVerifyEvidenceCmd, setCopiedVerifyEvidenceCmd] = useState(false);
  const [copiedReportHash, setCopiedReportHash] = useState(false);

  // Verify report
  const [verifyResult, setVerifyResult] = useState<VerifyReportResponse | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyIsTamper, setVerifyIsTamper] = useState(false);

  // Analyst review / approval
  const [approval, setApproval] = useState<ApprovalResponse | null>(null);
  const [analystName, setAnalystName] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  // Feedback
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Batch CSV
  const [batchResults, setBatchResults] = useState<BatchFlatRow[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // Audit verify
  const [auditResult, setAuditResult] = useState<AuditVerifyResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const singleTabRef = useRef<HTMLButtonElement>(null);
  const batchTabRef = useRef<HTMLButtonElement>(null);

  const fetchUsage = useCallback(async () => {
    if (guest) return;
    try {
      const res = await apiFetch(`${BASE}/v1/usage`, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
      });
      if (!res.ok) return;
      const data = (await res.json()) as UsageResponse;
      if (typeof data.checks_used === 'number') {
        setChecksUsed(data.checks_used);
      }
      if (typeof data.quota === 'number' && data.quota > 0) {
        setQuota(data.quota);
      }
    } catch {
      // Backend unreachable; retain local counter
    }
  }, [guest]);

  const loadInvestigations = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedInvestigations([]);
      return;
    }
    try {
      const data = await apiListInvestigations();
      setSavedInvestigations(data.investigations || []);
    } catch {
      // Ignore if unauthenticated or offline
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadInvestigations();
  }, [loadInvestigations]);

  // Preserve active screening in sessionStorage
  useEffect(() => {
    if (result) {
      try {
        sessionStorage.setItem(
          'tathya_active_screening',
          JSON.stringify({
            result,
            address: result.address,
            reportSha256,
          })
        );
      } catch {}
    }
  }, [result, reportSha256]);

  // Restore active screening on mount
  useEffect(() => {
    try {
      if (sampleAddress) return;
      const saved = sessionStorage.getItem('tathya_active_screening');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.result && parsed?.address) {
          setResult(parsed.result);
          setAddress(parsed.result.address);
          if (parsed.reportSha256) setReportSha256(parsed.reportSha256);
          setSessionRestoredBanner(true);
        }
      }
    } catch {}
  }, []);

  async function handleSaveInvestigation(customNotes?: string) {
    if (!result) return;
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }

    setSavingInvestigation(true);
    try {
      await apiSaveInvestigation({
        address: result.address,
        chain: result.chain,
        score: result.score,
        band: result.band,
        sanctions_hit: result.sanctions_hit,
        data_mode: result.data_mode,
        reasons: result.reasons,
        graph: result.graph,
        report_sha256: reportSha256,
        notes: customNotes || undefined,
      });
      setSaveSuccessToast(true);
      setTimeout(() => setSaveSuccessToast(false), 4000);
      loadInvestigations();
    } catch (err: any) {
      setError(err.message || 'Failed to save investigation');
    } finally {
      setSavingInvestigation(false);
    }
  }

  function handleReopenInvestigation(inv: SavedInvestigation) {
    setAddress(inv.address);
    setResult({
      address: inv.address,
      chain: inv.chain,
      score: inv.score,
      band: inv.band,
      sanctions_hit: inv.sanctions_hit,
      reasons: inv.reasons,
      graph: inv.graph || { nodes: [], edges: [] },
      generated_at: inv.created_at,
      data_mode: inv.data_mode,
      data_note: inv.notes || undefined,
    });
    setReportSha256(inv.report_sha256 || null);
    setIsNetworkFallback(false);
    setActiveTab('single');
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  async function handleDeleteInvestigation(id: string) {
    try {
      await apiDeleteInvestigation(id);
      setSavedInvestigations(prev => prev.filter(item => item.id !== id));
    } catch (err: any) {
      alert(err.message || 'Failed to delete investigation');
    }
  }

  const fetchConfig = useCallback(async () => {
    if (guest) return;
    try {
      const res = await apiFetch(`${BASE}/v1/config`, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
      });
      if (!res.ok) return;
      const cfg = (await res.json()) as { quota?: number };
      if (typeof cfg.quota === 'number' && cfg.quota > 0) {
        setQuota(cfg.quota);
      }
    } catch {
      // Optional config endpoint unreachable
    }
  }, [guest]);

  useEffect(() => {
    // Cold start silent warm-up (no key, errors ignored)
    apiFetch(`${BASE}/health`).catch(() => {});
    apiFetch(`${BASE}/v1/health`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && typeof data.quota === 'number' && data.quota > 0) {
          setQuota(data.quota);
        }
      })
      .catch(() => {});
    fetchConfig();
    fetchUsage();
  }, [fetchConfig, fetchUsage]);

  async function ensureReportForAddress(currentResult: RiskResult): Promise<{ reportId: string; sha256: string } | null> {
    if (!currentResult || isNetworkFallback) return null;
    try {
      const res = await apiFetch(`${BASE}/v1/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
        body: JSON.stringify({ address: currentResult.address, chain: CHAIN }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as ReportCreateResponse;
      const cleanId = data.report_id?.trim();
      const sha = data.sha256?.trim();
      if (!cleanId) return null;
      setReportId(cleanId);
      setReportSha256(sha ?? null);
      loadApprovalStatus(cleanId);
      return { reportId: cleanId, sha256: sha ?? '' };
    } catch {
      return null;
    }
  }

  async function loadExplain(addr: string) {
    setExplainLoading(true);
    setExplainError(null);
    try {
      const endpoint = (!isAuthenticated && !API_KEY)
        ? `${BASE}/v1/demo/explain/${CHAIN}/${addr}`
        : `${BASE}/v1/explain/${CHAIN}/${addr}`;

      const res = await apiFetch(endpoint, {
        headers: {
          Accept: 'application/json',
          ...(API_KEY ? { 'X-API-Key': API_KEY } : {}),
        },
      });
      if (!res.ok) {
        setExplainData(null);
        setExplainLoading(false);
        return;
      }
      const data = (await res.json()) as ExplainResponse;
      setExplainData(data);
    } catch {
      setExplainData(null);
    } finally {
      setExplainLoading(false);
    }
  }

  async function loadApprovalStatus(cleanId: string) {
    if (!cleanId || !cleanId.trim() || isNetworkFallback) return;
    try {
      const res = await apiFetch(`${BASE}/v1/reports/${cleanId}/approval`, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
      });
      if (!res.ok) {
        if (res.status === 404) {
          try {
            const errBody = (await res.json()) as { error?: string; message?: string };
            const msg = errBody.error || errBody.message || 'report_not_found';
            setApprovalError(msg);
            setApproval(null);
            return;
          } catch {
            setApprovalError('report_not_found');
            setApproval(null);
            return;
          }
        }
        setApprovalError(await parseErrorMessage(res, checksUsed, quota));
        setApproval(null);
        return;
      }
      const data = (await res.json()) as ApprovalResponse;
      setApproval(data);
      setApprovalError(null);
    } catch {
      setApproval({ decision: 'pending' });
    }
  }

  async function performScreen(trimmed: string) {
    setValidationError(null);
    setLoading(true);
    setError(null);
    setWakingUpBanner(false);
    setIsNetworkFallback(false);
    setExplainData(null);
    setExplainError(null);
    setReportError(null);
    setReportId(null);
    setReportSha256(null);
    setDownloadingEvidence(false);
    setEvidenceError(null);
    setCopiedVerifyEvidenceCmd(false);
    setCopiedReportHash(false);
    setVerifyResult(null);
    setVerifyError(null);
    setApproval(null);
    setApprovalError(null);
    setFeedbackSent(null);
    setFeedbackError(null);
    setResult(null);

    lastRetryRef.current = () => performScreen(trimmed);

    try {
      const usePublicDemo = !isAuthenticated && !API_KEY;
      const endpoint = usePublicDemo
        ? `${BASE}/v1/demo/screen/${CHAIN}/${trimmed}`
        : `${BASE}/v1/risk/${CHAIN}/${trimmed}`;

      const res = await apiFetch(endpoint, {
        headers: {
          Accept: 'application/json',
          ...(API_KEY ? { 'X-API-Key': API_KEY } : {}),
        },
      });

      if (!res.ok) {
        // If backend hasn't deployed the demo endpoint yet or service throws 500/404,
        // seamlessly fall back to local fixture so visitor is never blocked
        if (usePublicDemo || res.status === 404 || res.status >= 500) {
          console.warn('[Tathya] Public demo fallback activated');
          const fixture = fixtureForAddress(trimmed);
          setIsNetworkFallback(true);
          setChecksUsed(prev => (quota !== null ? Math.min(quota, prev + 1) : prev + 1));
          setResult(fixture);
          setLoading(false);
          loadExplain(trimmed);
          return;
        }

        const msg = await parseErrorMessage(res, checksUsed, quota);
        setError(msg);
        setLoading(false);
        return;
      }

      const data = (await res.json()) as RiskResult;
      if (import.meta.env.DEV) {
        const weightSum = data.reasons.reduce((acc, r) => acc + Math.trunc(r.weight), 0);
        const expected = Math.min(100, weightSum);
        if (data.score !== expected) {
          console.warn(
            `[Tathya] Score mismatch for ${data.address}: score=${data.score}, min(100, sum(weights))=${expected}`
          );
        }
      }
      setWakingUpBanner(false);
      setResult(data);
      setLoading(false);
      fetchUsage();
      loadExplain(trimmed);
      if (!guest) ensureReportForAddress(data);
      return;
    } catch {
      setWakingUpBanner(true);
    }

    const fixture = fixtureForAddress(trimmed);
    setIsNetworkFallback(true);
    setChecksUsed(prev => (quota !== null ? Math.min(quota, prev + 1) : prev + 1));
    setResult(fixture);
    setLoading(false);
  }

  function handleScreen(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = address.trim();

    if (!ETH_ADDRESS_RE.test(trimmed)) {
      setValidationError('Enter a valid Ethereum address (0x followed by 40 hex characters).');
      return;
    }

    performScreen(trimmed);
  }

  async function handleDownloadReport() {
    if (!result) return;
    setDownloadingReport(true);
    setReportError(null);

    try {
      let cleanId = reportId;
      let sha = reportSha256;

      // Unauthenticated public demo download
      if (!isAuthenticated && !API_KEY) {
        const demoPdfRes = await apiFetch(`${BASE}/v1/demo/reports/${CHAIN}/${result.address}/pdf`);
        if (demoPdfRes.ok) {
          const blob = await demoPdfRes.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `tathya-demo-report-${result.address.slice(0, 10)}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
          setDownloadingReport(false);
          return;
        }
      }

      if (!cleanId) {
        const createRes = await apiFetch(`${BASE}/v1/reports`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(API_KEY ? { 'X-API-Key': API_KEY } : {}),
          },
          body: JSON.stringify({ address: result.address, chain: CHAIN }),
        });

        if (!createRes.ok) {
          setReportError(await parseErrorMessage(createRes, checksUsed, quota));
          setReportSha256(null);
          setDownloadingReport(false);
          return;
        }

        const createData = (await createRes.json()) as ReportCreateResponse;
        cleanId = createData.report_id.trim();
        sha = createData.sha256?.trim() ?? null;
        setReportId(cleanId);
        setReportSha256(sha);
      }

      const pdfRes = await apiFetch(`${BASE}/v1/reports/${cleanId}.pdf`, {
        headers: API_KEY ? { "X-API-Key": API_KEY } : {},
      });

      if (!pdfRes.ok) {
        setReportError(await parseErrorMessage(pdfRes, checksUsed, quota));
        setDownloadingReport(false);
        return;
      }

      const apiSha256 = pdfRes.headers.get('X-Report-SHA256') ?? sha ?? null;
      const blob = await pdfRes.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `tathya-report-${result.address.slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

      setReportSha256(apiSha256);
      loadApprovalStatus(cleanId);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network failure';
      setReportError(`Could not reach backend to generate PDF report (${reason}).`);
      setReportSha256(null);
    } finally {
      setDownloadingReport(false);
    }
  }

  async function handleVerifyReport(tamper: boolean) {
    if (!result || isNetworkFallback) return;

    setVerifyLoading(true);
    setVerifyError(null);
    setVerifyIsTamper(tamper);

    let currentSha256 = reportSha256;
    if (!currentSha256) {
      const created = await ensureReportForAddress(result);
      currentSha256 = created?.sha256 ?? null;
    }

    if (!currentSha256) {
      setVerifyError('Create a report first to verify its integrity.');
      setVerifyLoading(false);
      return;
    }

    const scoreToSend = tamper ? (result.score === 100 ? 99 : result.score + 1) : result.score;

    try {
      const res = await apiFetch(`${BASE}/v1/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
        body: JSON.stringify({
          address: result.address,
          chain: result.chain,
          score: scoreToSend,
          band: result.band,
          reasons: result.reasons,
          generated_at: result.generated_at,
          sha256: currentSha256,
        }),
      });

      if (!res.ok) {
        setVerifyError(await parseErrorMessage(res, checksUsed, quota));
        setVerifyResult(null);
        setVerifyLoading(false);
        return;
      }

      const data = (await res.json()) as VerifyReportResponse;
      setVerifyResult(data);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network failure';
      setVerifyError(`Could not reach verify endpoint (${reason}).`);
      setVerifyResult(null);
    } finally {
      setVerifyLoading(false);
    }
  }

  async function handleApprove(decision: 'approved' | 'rejected' | 'needs_review') {
    if (!result || isNetworkFallback) return;
    const trimmedName = analystName.trim();
    if (!trimmedName) {
      setApprovalError('Enter analyst name before recording a decision.');
      return;
    }

    setApprovalLoading(true);
    setApprovalError(null);

    if (!isAuthenticated && !API_KEY) {
      // Guest local simulation for unauthenticated visitors
      setApproval({
        decision,
        analyst_name: trimmedName,
        note: reviewNote.trim() || undefined,
        decided_at: new Date().toISOString(),
      });
      setApprovalLoading(false);
      return;
    }

    let currentReportId = reportId;
    if (!currentReportId) {
      const created = await ensureReportForAddress(result);
      currentReportId = created?.reportId ?? null;
    }

    if (!currentReportId) {
      setApprovalError('Create a report first before recording a decision.');
      setApprovalLoading(false);
      return;
    }

    try {
      const res = await apiFetch(`${BASE}/v1/reports/${currentReportId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
        body: JSON.stringify({
          analyst_name: trimmedName,
          decision,
          note: reviewNote.trim() || undefined,
        }),
      });

      if (!res.ok) {
        setApprovalError(await parseErrorMessage(res, checksUsed, quota));
        setApprovalLoading(false);
        return;
      }

      const data = (await res.json()) as ApprovalResponse;
      setApproval({
        decision: data.decision ?? decision,
        analyst_name: data.analyst_name ?? trimmedName,
        note: data.note ?? (reviewNote.trim() || undefined),
        decided_at: data.decided_at ?? data.timestamp ?? new Date().toISOString(),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network failure';
      setApprovalError(`Could not save approval (${reason}).`);
    } finally {
      setApprovalLoading(false);
    }
  }

  async function handleFeedback(verdict: 'true_positive' | 'false_positive' | 'unsure') {
    if (!result || isNetworkFallback) return;
    setSubmittingFeedback(true);
    setFeedbackError(null);

    try {
      const res = await apiFetch(`${BASE}/v1/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
        body: JSON.stringify({ address: result.address, verdict }),
      });

      if (!res.ok) {
        setFeedbackError(await parseErrorMessage(res, checksUsed, quota));
        setSubmittingFeedback(false);
        return;
      }

      setFeedbackSent(verdict);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network failure';
      setFeedbackError(`Could not submit feedback (${reason}).`);
    } finally {
      setSubmittingFeedback(false);
    }
  }

  async function runBatchCsv(csvText: string, file?: File) {
    setBatchLoading(true);
    setBatchError(null);
    setBatchNotice(null);

    const addresses = parseCsvAddresses(csvText);
    if (addresses.length === 0) {
      setBatchError('No wallet addresses found in CSV.');
      setBatchLoading(false);
      return;
    }

    lastRetryRef.current = () => runBatchCsv(csvText, file);

    if (!file && csvText === SAMPLE_CSV) {
      toast.success('3 sample wallets screened');
      setBatchNotice('Demo data · Three sample addresses screened locally.');
      setBatchResults([cleanWallet, highRiskWallet, defaultWallet].map(wallet => ({
        address: wallet.address,
        score: wallet.score,
        band: wallet.band,
        sanctions_hit: wallet.sanctions_hit,
        top_reason_code: wallet.reasons[0]?.code ?? 'NONE',
      })));
      setBatchLoading(false);
      return;
    }

    try {
      const formData = new FormData();
      const csvFile = file ?? new File([csvText], 'wallets.csv', { type: 'text/csv' });
      formData.append('file', csvFile);

      const res = await apiFetch(`${BASE}/v1/batch`, {
        method: 'POST',
        headers: {
          'X-API-Key': API_KEY,
          Accept: 'application/json',
        },
        body: formData,
      });

      if (!res.ok) {
        setBatchResults([]);
        setBatchError(await parseErrorMessage(res, checksUsed, quota));
        setBatchLoading(false);
        return;
      }

      const payload: unknown = await res.json();
      if (!Array.isArray(payload)) {
        setBatchResults([]);
        setBatchError('Unexpected response from server');
        setBatchLoading(false);
        return;
      }

      setWakingUpBanner(false);
      setBatchResults(payload as BatchFlatRow[]);
      setBatchLoading(false);
      fetchUsage();
      return;
    } catch {
      setBatchResults([]);
      setBatchError('Could not reach the screening service. Please retry your upload.');
      setBatchLoading(false);
    }
  }

  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      runBatchCsv(text, file);
    };
    reader.readAsText(file);
  }

  function downloadBatchCsv() {
    if (batchResults.length === 0) return;
    const header = ['address', 'score', 'band', 'sanctions_hit', 'top_reason'];
    const lines = [
      header.join(','),
      ...batchResults.map(row => {
        if (isBatchErrorRow(row)) {
          return [
            csvCell(row.address),
            '',
            csvCell('error'),
            '',
            csvCell(row.error.message || row.error.error),
          ].join(',');
        }
        return [
          csvCell(row.address),
          String(row.score),
          csvCell(row.band),
          String(row.sanctions_hit),
          csvCell(row.top_reason_code),
        ].join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tathya-batch-results.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function handleVerifyAudit() {
    setAuditLoading(true);
    setAuditError(null);

    try {
      const res = await apiFetch(`${BASE}/v1/audit/verify`, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
      });

      if (!res.ok) {
        setAuditError(await parseErrorMessage(res, checksUsed, quota));
        setAuditResult(null);
        setAuditLoading(false);
        return;
      }

      const data = (await res.json()) as { valid?: boolean; entries?: number; entry_count?: number };
      setAuditResult({
        valid: Boolean(data.valid),
        entries: data.entries ?? data.entry_count ?? 0,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network failure';
      setAuditError(`Could not reach audit endpoint (${reason}).`);
      setAuditResult(null);
    } finally {
      setAuditLoading(false);
    }
  }

  function loadTestAddress(addr: string) {
    setAddress(addr);
    setValidationError(null);
    setError(null);
  }

  function handleResetDemo() {
    try { sessionStorage.removeItem('tathya_active_screening'); } catch {}

    setAddress('');
    setValidationError(null);
    setResult(null);
    setError(null);
    setWakingUpBanner(false);
    setIsNetworkFallback(false);
    setExplainData(null);
    setExplainError(null);
    setReportId(null);
    setReportSha256(null);
    setDownloadingEvidence(false);
    setEvidenceError(null);
    setCopiedVerifyEvidenceCmd(false);
    setCopiedReportHash(false);
    setReportError(null);
    setCopiedAttestCmd(false);
    setVerifyResult(null);
    setVerifyError(null);
    setApproval(null);
    setAnalystName('');
    setReviewNote('');
    setApprovalError(null);
    setFeedbackSent(null);
    setFeedbackError(null);
    setBatchResults([]);
    setBatchError(null);
    setBatchNotice(null);
    setAuditResult(null);
    setAuditError(null);
  }

  function handleRetry() {
    setWakingUpBanner(false);
    if (lastRetryRef.current) {
      lastRetryRef.current();
    } else {
      const target = address.trim() || CLEAN_TEST_ADDRESS;
      performScreen(target);
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next =
        e.key === 'Home'
          ? 'single'
          : e.key === 'End'
            ? 'batch'
            : activeTab === 'single'
              ? 'batch'
              : 'single';
      setActiveTab(next);
      (next === 'single' ? singleTabRef.current : batchTabRef.current)?.focus();
    }
  }

  const usagePct = quota && quota > 0 ? Math.min(100, Math.round((checksUsed / quota) * 100)) : 0;
  const reportHash = reportSha256?.trim() ?? null;
  const attestCmd = reportHash && result
    ? `REPORT_HASH=${reportHash} BAND=${result.band.toLowerCase()} npx hardhat run scripts/demo-attest.js --network hardhat`
    : '';
  const verifyEvidenceCmd = `python scripts/verify_evidence.py evidence_${reportId || '<reportId>'}.json`;
  const currentDecision: ApprovalDecision = approval?.decision ?? 'pending';

  async function handleCopyAttestCmd() {
    if (!attestCmd) return;
    try {
      await navigator.clipboard.writeText(attestCmd);
      toast.success('Copied to clipboard');
      setCopiedAttestCmd(true);
      setTimeout(() => setCopiedAttestCmd(false), 2000);
    } catch {
      toast.error('Clipboard unavailable. Select the text to copy it.');
    }
  }

  async function handleCopyVerifyEvidenceCmd() {
    try {
      await navigator.clipboard.writeText(verifyEvidenceCmd);
      toast.success('Copied to clipboard');
      setCopiedVerifyEvidenceCmd(true);
      setTimeout(() => setCopiedVerifyEvidenceCmd(false), 2000);
    } catch {
      toast.error('Clipboard unavailable. Select the text to copy it.');
    }
  }

  async function handleCopyReportHash() {
    if (!reportHash) return;
    try {
      await navigator.clipboard.writeText(reportHash);
      toast.success('Copied to clipboard');
      setCopiedReportHash(true);
      setTimeout(() => setCopiedReportHash(false), 2000);
    } catch {
      toast.error('Clipboard unavailable. Select the text to copy it.');
    }
  }

  async function handleDownloadEvidence() {
    if (!reportId) return;
    setDownloadingEvidence(true);
    setEvidenceError(null);

    try {
      const res = await apiFetch(`${BASE}/v1/reports/${reportId}/evidence`, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': API_KEY,
        },
      });

      if (!res.ok) {
        setEvidenceError(await parseErrorMessage(res, checksUsed, quota));
        setDownloadingEvidence(false);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `evidence_${reportId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadingEvidence(false);
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'Network error';
      setEvidenceError(`Could not download evidence (${reason}).`);
      setDownloadingEvidence(false);
    }
  }

  return (
    <>
      <main className="studio">
        <div className="max-w-6xl mx-auto">
          <div className="studio-heading">
            <div>
              <span className="eyebrow">Ethereum / Risk intelligence</span>
              <h1>{activeTab === 'single' ? <>Wallet <em>screening</em></> : activeTab === 'batch' ? <>Batch <em>screening</em></> : <>Saved <em>investigations</em></>}</h1>
              <p>{activeTab === 'single' ? 'Trace fund flows, review risk signals and export evidence.' : activeTab === 'batch' ? 'Review multiple addresses in one CSV file.' : 'Revisit the wallets and notes you saved.'}</p>
            </div>
            {/* Verify audit log & Reset controls */}
            <div className="flex flex-col items-start md:items-end gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleVerifyAudit}
                  disabled={auditLoading}
                  className="px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-mono border inline-flex items-center gap-2 transition-colors duration-150"
                  style={{
                    borderColor: 'rgba(184,227,220,0.25)',
                    background: '#102025',
                    color: '#edf7f4',
                    cursor: auditLoading ? 'not-allowed' : 'pointer',
                    fontFamily: 'DM Mono, monospace',
                  }}
                  aria-label="Verify audit log"
                >
                  {auditLoading ? (
                    <Loader2 size={14} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={14} aria-hidden="true" />
                  )}
                  Verify audit log
                </button>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-mono border inline-flex items-center gap-2 transition-colors duration-150"
                  style={{
                    borderColor: 'rgba(184,227,220,0.25)',
                    background: '#102025',
                    color: '#edf7f4',
                    cursor: 'pointer',
                    fontFamily: 'DM Mono, monospace',
                  }}
                  aria-label="Reset demo"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {auditResult && (
                <div
                  className="text-xs px-2.5 py-1 rounded font-mono"
                  style={{
                    background: auditResult.valid ? 'rgba(29,156,134,0.12)' : 'rgba(226,85,79,0.12)',
                    color: auditResult.valid ? '#85f5cc' : '#ffa096',
                    fontFamily: 'DM Mono, monospace',
                  }}
                  role="status"
                >
                  {auditResult.valid ? `Audit log valid, ${auditResult.entries} entries` : 'Audit log INVALID'}
                </div>
              )}

              {auditError && (
                <div
                  className="text-xs font-mono"
                  style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }}
                  role="alert"
                >
                  {auditError}
                </div>
              )}
            </div>
          </div>

          {/* Mode Tabs */}
          <div role="tablist" aria-label="Demo screening modes" className="flex gap-2 mb-6 border-b pb-3" style={{ borderColor: 'rgba(184,227,220,0.12)' }}>
            <button
              ref={singleTabRef}
              id="tab-single"
              type="button"
              role="tab"
              aria-selected={activeTab === 'single'}
              aria-controls="panel-single"
              tabIndex={activeTab === 'single' ? 0 : -1}
              onClick={() => setActiveTab('single')}
              onKeyDown={handleTabKeyDown}
              className="px-4 py-2 min-h-[44px] rounded-lg text-sm font-semibold transition-colors duration-150"
              style={{
                background: activeTab === 'single' ? '#85f5cc' : 'transparent',
                color: activeTab === 'single' ? '#071614' : '#a5baba',
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'Arial, sans-serif',
              }}
            >
              Single wallet
            </button>
            <button
              ref={batchTabRef}
              id="tab-batch"
              type="button"
              role="tab"
              aria-selected={activeTab === 'batch'}
              aria-controls="panel-batch"
              tabIndex={activeTab === 'batch' ? 0 : -1}
              onClick={() => setActiveTab('batch')}
              onKeyDown={handleTabKeyDown}
              className="px-4 py-2 min-h-[44px] rounded-lg text-sm font-semibold transition-colors duration-150"
              style={{
                background: activeTab === 'batch' ? '#85f5cc' : 'transparent',
                color: activeTab === 'batch' ? '#071614' : '#a5baba',
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'Arial, sans-serif',
              }}
            >
              Batch CSV
            </button>
            {isAuthenticated && (
              <button
                id="tab-history"
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                aria-controls="panel-history"
                tabIndex={activeTab === 'history' ? 0 : -1}
                onClick={() => setActiveTab('history')}
                className="px-4 py-2 min-h-[44px] rounded-lg text-sm font-semibold transition-colors duration-150 inline-flex items-center gap-2 cursor-pointer"
                style={{
                  background: activeTab === 'history' ? '#85f5cc' : 'transparent',
                  color: activeTab === 'history' ? '#071614' : '#a5baba',
                  border: 'none',
                  fontFamily: 'Arial, sans-serif',
                }}
              >
                <HistoryIcon size={14} />
                <span>My investigations</span>
                {savedInvestigations.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#85f5cc] text-[#071614] font-bold">
                    {savedInvestigations.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* ── WALLET CHECK TAB ───────────────────────────────────────────── */}
          {activeTab === 'single' && (
            <div id="panel-single" role="tabpanel" aria-labelledby="tab-single">
              <form onSubmit={handleScreen} className="screen-box mb-6" noValidate>
                <label htmlFor="wallet"><ScanLine size={19}/> Wallet address</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div
                    className="rounded-lg px-4 py-3 min-h-[44px] text-sm border flex items-center"
                    style={{
                      background: 'rgba(184,227,220,0.05)',
                      borderColor: 'rgba(184,227,220,0.15)',
                      color: '#edf7f4',
                      fontFamily: 'DM Mono, monospace',
                      minWidth: '115px',
                    }}
                    aria-label="Blockchain network"
                  >
                    {CHAIN}
                  </div>
                  <input
                    type="text"
                    value={address}
                    onChange={e => {
                      setAddress(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    id="wallet" placeholder="Paste a 0x address"
                    className="flex-1 min-h-[44px] rounded-lg px-4 py-3 text-sm border"
                    style={{
                      background: '#102025',
                      borderColor: validationError ? '#ff8b7e' : 'rgba(184,227,220,0.15)',
                      color: '#edf7f4',
                      fontFamily: 'DM Mono, monospace',
                    }}
                    aria-label="Ethereum wallet address"
                    aria-invalid={Boolean(validationError)}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-8 py-3 min-h-[44px] rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150"
                    style={{
                      background: !loading ? '#85f5cc' : 'rgba(184,227,220,0.5)',
                      color: '#071614',
                      border: 'none',
                      cursor: !loading ? 'pointer' : 'not-allowed',
                      fontFamily: 'Arial, sans-serif',
                    }}
                  >
                    {loading ? (
                      <>
                        <Loader2 size={15} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                        Screening…
                      </>
                    ) : (
                      <>Screen wallet <ArrowRight size={17}/></>
                    )}
                  </button>
                </div>

                {validationError && (
                  <p className="mt-2 text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                    {validationError}
                  </p>
                )}
                <div className="sample-title">Try a sample <span>Fixture data</span></div>
                <div className="samples">
                  {([
                    [CLEAN_TEST_ADDRESS,'Low risk',Shield,'#85f5cc'],
                    [HIGH_RISK_TEST_ADDRESS,'High risk',ShieldAlert,'#ff998b'],
                    [COUNTERPARTY_TEST_ADDRESS,'Counterparty',Network,'#eac68b'],
                  ] as const).map(([addr,label,Icon,tint])=>(
                    <button key={addr} type="button" aria-pressed={addr===address} onClick={()=>loadTestAddress(addr)}>
                      <Icon color={tint} size={22}/><span>{label}<code>{addr.slice(0,6)}…{addr.slice(-4)}</code></span>
                      {addr===address ? <Check size={16}/> : <ArrowRight size={16}/>}
                    </button>
                  ))}
                </div>
              </form>
              {!isAuthenticated && !result && <div className="join"><span>Screen without an account. Sign up to save investigations.</span><button onClick={()=>openAuthModal('register')}>Create account ↗</button></div>}

              {error && (
                <div
                  className="mb-6 p-4 rounded-xl flex items-center justify-between gap-3 text-xs md:text-sm font-mono"
                  style={{ background: 'rgba(226,85,79,0.08)', border: '1px solid rgba(226,85,79,0.35)', color: '#ffa096' }}
                  role="alert"
                >
                  <div className="flex items-center gap-3">
                    <AlertTriangle size={18} aria-hidden="true" className="shrink-0 text-[#ff8b7e]" />
                    <span className="font-medium break-all">{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="px-3 py-1.5 rounded-lg border font-semibold text-xs transition-colors shrink-0"
                    style={{
                      background: '#102025',
                      borderColor: 'rgba(226,85,79,0.4)',
                      color: '#ffa096',
                      cursor: 'pointer',
                      fontFamily: 'DM Mono, monospace',
                    }}
                  >
                    Retry
                  </button>
                </div>
              )}

              {wakingUpBanner && (
                <div
                  className="mb-6 p-3.5 rounded-lg text-xs font-mono flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  style={{
                    background: 'rgba(133,245,204,0.16)',
                    border: '1px solid rgba(133,245,204,0.45)',
                    color: '#ffc581',
                    fontFamily: 'DM Mono, monospace',
                  }}
                  role="status"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={15} aria-hidden="true" className="shrink-0 text-[#85f5cc]" />
                    <span>The API is waking up (free hosting can take about a minute).</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="px-3 py-1.5 rounded min-h-[36px] font-semibold text-xs transition-colors shrink-0"
                    style={{
                      background: '#85f5cc',
                      color: '#071614',
                      cursor: 'pointer',
                      fontFamily: 'DM Mono, monospace',
                    }}
                    aria-label="Retry"
                  >
                    Retry
                  </button>
                </div>
              )}

              {result && (
                <div className="space-y-6">
                  <div className="result-title" role="status">
                    <h2>Screening results</h2>
                    <code>{result.address.slice(0, 8)}…{result.address.slice(-6)}</code>
                  </div>
                  {address.trim().toLowerCase() !== result.address.toLowerCase() && (
                    <p className="text-sm text-amber-200">These results belong to the previous wallet. Screen the new address to update them.</p>
                  )}
                  {sessionRestoredBanner && (
                    <div
                      className="rounded-xl p-4 text-xs flex flex-wrap items-center justify-between gap-3 border shadow-sm"
                      style={{
                        background: 'rgba(29, 156, 134, 0.08)',
                        borderColor: 'rgba(29, 156, 134, 0.3)',
                        color: '#85f5cc',
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle size={16} className="text-[#61d9b5] shrink-0" />
                        <span>
                          <strong>Prior screening restored:</strong> Your active investigation for <code className="font-mono">{result.address}</code> was preserved during sign-in without resetting your session.
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveInvestigation()}
                          disabled={savingInvestigation}
                          className="px-3 py-1 rounded text-xs font-semibold cursor-pointer"
                          style={{ background: '#85f5cc', color: '#071614' }}
                        >
                          {savingInvestigation ? 'Saving…' : 'Save to account'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSessionRestoredBanner(false)}
                          className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── 4 NUMBERED NAVIGATION CHIPS ─────────────────── */}
                  <nav aria-label="Demo sections" className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'panel-check', label: '1 Check wallet' },
                      { id: 'panel-what-if', label: '2 What-if' },
                      { id: 'panel-report-verify', label: '3 Report and verify' },
                      { id: 'panel-review', label: '4 Review' },
                    ].map(chip => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          const el = document.getElementById(chip.id);
                          el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
                        }}
                        className="px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-mono border transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#85f5cc]"
                        style={{
                          background: '#102025',
                          borderColor: 'rgba(184,227,220,0.18)',
                          color: '#edf7f4',
                          cursor: 'pointer',
                          fontFamily: 'DM Mono, monospace',
                        }}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </nav>

                  {/* ── PROOF SUMMARY STRIP ─────────────────────────── */}
                  {(() => {
                    const weightSum = result.reasons.reduce((acc, r) => acc + Math.trunc(r.weight), 0);
                    return (
                      <div
                        className="rounded-xl p-4 text-xs font-mono border flex flex-wrap items-center gap-x-6 gap-y-3"
                        style={{
                          background: 'rgba(184,227,220,0.03)',
                          borderColor: 'rgba(184,227,220,0.12)',
                          color: '#edf7f4',
                          fontFamily: 'DM Mono, monospace',
                        }}
                        aria-label="Proof summary"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: '#a5baba' }}>
                            Score:
                          </span>
                          <span className="font-bold">{result.score}</span>
                          <span style={{ color: '#a5baba' }}>(sum: {weightSum})</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: '#a5baba' }}>
                            Band:
                          </span>
                          <span className="font-semibold" style={{ color: bandTextColor(result.band) }}>
                            {result.band}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: '#a5baba' }}>
                            Report hash:
                          </span>
                          <span>{reportHash ? `${reportHash.slice(0, 12)}…` : '—'}</span>
                          {reportHash && (
                            <button
                              type="button"
                              onClick={handleCopyReportHash}
                              className="px-2 py-1 min-h-[32px] rounded border inline-flex items-center gap-1 text-[11px] font-mono transition-colors"
                              style={{
                                borderColor: 'rgba(184,227,220,0.2)',
                                background: '#102025',
                                color: '#edf7f4',
                                cursor: 'pointer',
                                fontFamily: 'DM Mono, monospace',
                              }}
                              aria-label="Copy report data hash"
                            >
                              {copiedReportHash ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                              <span>{copiedReportHash ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: '#a5baba' }}>
                            Approval:
                          </span>
                          <span className="font-semibold">
                            {currentDecision === 'pending' ? 'Pending' : currentDecision}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: '#a5baba' }}>
                            Audit entries:
                          </span>
                          <span>{auditResult ? `${auditResult.entries} entries` : '—'}</span>
                        </div>

                        <div className="ml-auto flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveInvestigation()}
                            disabled={savingInvestigation}
                            className="px-3 py-1.5 min-h-[32px] rounded border inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                            style={{
                              borderColor: '#85f5cc',
                              background: '#85f5cc',
                              color: '#071614',
                              cursor: savingInvestigation ? 'not-allowed' : 'pointer',
                              fontFamily: 'Arial, sans-serif',
                            }}
                            aria-label="Save investigation to your account"
                          >
                            <Bookmark size={13} aria-hidden="true" />
                            <span>{savingInvestigation ? 'Saving…' : saveSuccessToast ? 'Saved ✓' : 'Save investigation'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* ── 1 CHECK WALLET PANEL ───────────────────────── */}
                  <div id="panel-check" className="space-y-6">
                    {/* Data mode & Sanctions badges */}
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className="inline-flex items-center px-3 py-1 rounded text-xs font-mono"
                      style={
                        result.data_mode === 'fixture'
                          ? {
                              background: 'rgba(133,245,204,0.18)',
                              border: '1px solid rgba(133,245,204,0.5)',
                              color: '#ffc581',
                              fontFamily: 'DM Mono, monospace',
                            }
                          : {
                              background: 'rgba(29,156,134,0.12)',
                              border: '1px solid rgba(29,156,134,0.35)',
                              color: '#85f5cc',
                              fontFamily: 'DM Mono, monospace',
                            }
                      }
                      role="status"
                    >
                      {result.data_mode === 'fixture' ? 'Demo data' : 'Live data'}
                    </span>

                    {result.sanctions_hit ? (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono font-semibold"
                        style={{
                          background: 'rgba(226,85,79,0.12)',
                          border: '1px solid rgba(226,85,79,0.4)',
                          color: '#ffa096',
                          fontFamily: 'DM Mono, monospace',
                        }}
                        role="alert"
                      >
                        <ShieldAlert size={13} aria-hidden="true" />
                        Sanctions hit
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono"
                        style={{
                          background: 'rgba(29,156,134,0.1)',
                          border: '1px solid rgba(29,156,134,0.3)',
                          color: '#85f5cc',
                          fontFamily: 'DM Mono, monospace',
                        }}
                      >
                        <CheckCircle size={13} aria-hidden="true" />
                        No sanctions hit
                      </span>
                    )}
                  </div>

                  {/* Three-column results */}
                  <div className="grid lg:grid-cols-3 gap-6">
                    {/* Gauge + Report */}
                    <div
                      className="min-w-0 rounded-xl p-6 flex flex-col items-center justify-between"
                      style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                    >
                      <DemoGauge score={result.score} band={result.band} />
                      <div className="mt-4 text-center">
                        <div className="text-xs mb-1" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                          {result.chain.toLowerCase()} · {result.band}
                        </div>
                        <div className="text-xs break-all" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                          {result.address.slice(0, 10)}…{result.address.slice(-6)}
                        </div>
                        <div className="text-xs mt-1" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                          {new Date(result.generated_at).toLocaleString()}
                        </div>
                      </div>

                      <div className="w-full mt-6">
                        <button
                          type="button"
                          onClick={handleDownloadReport}
                          disabled={downloadingReport}
                          className="w-full py-2.5 min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150"
                          style={{
                            background: downloadingReport ? 'rgba(184,227,220,0.5)' : '#85f5cc',
                            color: '#071614',
                            border: 'none',
                            cursor: downloadingReport ? 'not-allowed' : 'pointer',
                            fontFamily: 'Arial, sans-serif',
                          }}
                        >
                          {downloadingReport ? (
                            <>
                              <Loader2 size={14} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                              Generating PDF…
                            </>
                          ) : (
                            <>
                              <Download size={14} aria-hidden="true" />
                              Download report
                            </>
                          )}
                        </button>

                        {reportError && (
                          <p className="mt-2 text-xs text-center" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                            {reportError}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Reasons */}
                    <div
                      className="min-w-0 rounded-xl p-6"
                      style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                    >
                      <h2
                        className="text-base font-bold mb-4"
                        style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                      >
                        Proof — why this score
                      </h2>
                      <ReasonList reasons={result.reasons} score={result.score} />
                    </div>

                    {/* Fund-flow graph */}
                    <div
                      className="min-w-0 rounded-xl p-6"
                      style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                    >
                      <h2
                        className="text-base font-bold mb-4"
                        style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                      >
                        Fund-flow graph
                      </h2>
                      <DemoGraph nodes={result.graph.nodes} edges={result.graph.edges} />
                      <div className="flex gap-4 mt-3 justify-center">
                        {[
                          { label: 'Low', color: '#61d9b5' },
                          { label: 'Medium', color: '#85f5cc' },
                          { label: 'High/Severe', color: '#ff8b7e' },
                        ].map(l => (
                          <div key={l.label} className="flex items-center gap-1.5 text-xs" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                            <span className="w-2.5 h-2.5 rounded-full" style={{ background: l.color }} />
                            {l.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  </div>

                  {/* ── 2 WHAT-IF PANEL ────────────────────────────── */}
                  <div
                    id="panel-what-if"
                    className="min-w-0 rounded-xl p-6"
                    style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h2
                        className="text-base font-bold"
                        style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                      >
                        What would change this score?
                      </h2>
                      {result.data_mode === 'fixture' && (
                        <span
                          className="text-xs px-2.5 py-0.5 rounded font-mono"
                          style={{
                            background: 'rgba(133,245,204,0.16)',
                            color: '#ffc581',
                            fontFamily: 'DM Mono, monospace',
                          }}
                        >
                          What-if (fake demo data)
                        </span>
                      )}
                    </div>

                    {isNetworkFallback ? (
                      <p className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                        Disabled in offline Demo data mode — start the backend API to run counterfactual analysis.
                      </p>
                    ) : explainLoading ? (
                      <div className="flex items-center gap-2 text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                        <Loader2 size={14} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                        Loading counterfactuals…
                      </div>
                    ) : explainError ? (
                      <p className="text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                        {explainError}
                      </p>
                    ) : explainData ? (
                      <div className="space-y-4">
                        {explainData.band_gap?.next_band && (
                          <div className="text-xs font-mono" style={{ color: '#edf7f4', fontFamily: 'DM Mono, monospace' }}>
                            {explainData.band_gap.points_needed} points to reach {explainData.band_gap.next_band}
                          </div>
                        )}
                        {explainData.counterfactuals.length === 0 ? (
                          <p className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                            No single-rule counterfactuals change this score.
                          </p>
                        ) : (
                          <ul className="space-y-3" aria-label="Counterfactual scenarios">
                            {explainData.counterfactuals.map(item => (
                              <li key={item.without_code} className="space-y-1">
                                <div className="flex items-center justify-between text-xs font-mono" style={{ fontFamily: 'DM Mono, monospace' }}>
                                  <span style={{ color: '#edf7f4' }}>
                                    Without {item.without_code}: {item.score_without} ({item.band_without})
                                  </span>
                                  <span style={{ color: bandTextColor(item.band_without) }} className="font-semibold">
                                    {item.score_without}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full" style={{ background: 'rgba(184,227,220,0.08)' }}>
                                  <div
                                    className="h-1.5 rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(2, item.score_without))}%`,
                                      background: bandBarColor(item.band_without),
                                    }}
                                  />
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* ── 3 REPORT AND VERIFY PANEL ──────────────────── */}
                  <div id="panel-report-verify" className="space-y-6">
                    <div className="grid lg:grid-cols-2 gap-6">
                      {/* Verify report */}
                      <div
                        className="min-w-0 rounded-xl p-6"
                        style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                      >
                        <h2
                          className="text-base font-bold mb-2"
                          style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                        >
                          Verify report
                        </h2>
                        <p className="text-xs mb-4" style={{ color: '#a5baba' }}>
                          Verify the API-issued report hash on the server, or simulate a 1-point tamper check.
                        </p>

                        {isNetworkFallback ? (
                          <p className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                            Disabled in offline Demo data mode — start the backend API to verify reports.
                          </p>
                        ) : (
                          <>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={verifyLoading || !reportSha256}
                                onClick={() => handleVerifyReport(false)}
                                className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-semibold transition-colors duration-150"
                                style={{
                                  background: '#85f5cc',
                                  color: '#071614',
                                  border: 'none',
                                  cursor: verifyLoading || !reportSha256 ? 'not-allowed' : 'pointer',
                                  fontFamily: 'Arial, sans-serif',
                                }}
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                disabled={verifyLoading || !reportSha256}
                                onClick={() => handleVerifyReport(true)}
                                className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-mono border transition-colors duration-150"
                                style={{
                                  borderColor: '#ff8b7e',
                                  color: '#ffa096',
                                  background: '#102025',
                                  cursor: verifyLoading || !reportSha256 ? 'not-allowed' : 'pointer',
                                  fontFamily: 'DM Mono, monospace',
                                }}
                              >
                                Tamper test
                              </button>
                            </div>

                            {verifyResult && (
                              <div
                                className="mt-4 p-3 rounded-lg text-xs font-mono"
                                style={{
                                  background: verifyResult.valid ? 'rgba(29,156,134,0.1)' : 'rgba(226,85,79,0.1)',
                                  color: verifyResult.valid ? '#85f5cc' : '#ffa096',
                                  fontFamily: 'DM Mono, monospace',
                                }}
                                role="status"
                              >
                                <div className="font-semibold">
                                  {verifyResult.valid ? 'Hash matches' : 'Hash does NOT match'}
                                  {verifyIsTamper ? ' (tamper test: score altered by 1)' : ''}
                                </div>
                                {verifyResult.computed_sha256 && (
                                  <div className="mt-1 break-all">computed: {verifyResult.computed_sha256}</div>
                                )}
                              </div>
                            )}

                            {verifyError && (
                              <p className="mt-3 text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                                {verifyError}
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      {/* Evidence pack card */}
                      <div
                        className="min-w-0 rounded-xl p-6 flex flex-col justify-between"
                        style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                      >
                        <div>
                          <h2
                            className="text-base font-bold mb-2"
                            style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                          >
                            Evidence pack
                          </h2>
                          <p className="text-xs mb-4" style={{ color: '#a5baba' }}>
                            Cryptographic evidence pack containing report payload, canonicalization, and bands.
                          </p>

                          <button
                            type="button"
                            disabled={!reportId || downloadingEvidence}
                            onClick={handleDownloadEvidence}
                            className="w-full py-2.5 min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150"
                            style={{
                              background: !reportId || downloadingEvidence ? 'rgba(184,227,220,0.5)' : '#85f5cc',
                              color: '#071614',
                              border: 'none',
                              cursor: !reportId || downloadingEvidence ? 'not-allowed' : 'pointer',
                              fontFamily: 'Arial, sans-serif',
                            }}
                            aria-label="Download evidence (JSON)"
                          >
                            {downloadingEvidence ? (
                              <>
                                <Loader2 size={14} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                                Downloading…
                              </>
                            ) : (
                              <>
                                <Download size={14} aria-hidden="true" />
                                Download evidence (JSON)
                              </>
                            )}
                          </button>

                          {evidenceError && (
                            <p className="mt-2 text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                              {evidenceError}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 pt-4 border-t" style={{ borderColor: 'rgba(184,227,220,0.08)' }}>
                          <div className="text-xs mb-1.5" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                            Verify without trusting our server:
                          </div>
                          <div className="flex items-center gap-2 mb-2">
                            <code
                              className="flex-1 text-xs p-2 rounded break-all"
                              style={{ background: 'rgba(184,227,220,0.05)', color: '#85f5cc', fontFamily: 'DM Mono, monospace' }}
                            >
                              python scripts/verify_evidence.py evidence_{reportId || '&lt;reportId&gt;'}.json
                            </code>
                            <button
                              type="button"
                              onClick={handleCopyVerifyEvidenceCmd}
                              className="px-3 py-2 min-h-[44px] min-w-[44px] rounded border shrink-0 text-xs font-mono inline-flex items-center justify-center gap-1.5 transition-colors"
                              style={{
                                borderColor: 'rgba(184,227,220,0.2)',
                                background: '#102025',
                                color: '#edf7f4',
                                cursor: 'pointer',
                                fontFamily: 'DM Mono, monospace',
                              }}
                              aria-label="Copy verification command"
                            >
                              {copiedVerifyEvidenceCmd ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                              <span>{copiedVerifyEvidenceCmd ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                          <p className="text-xs font-mono" style={{ color: '#ffc581', fontFamily: 'DM Mono, monospace' }}>
                            Demo and fixture data only.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Local attestation card */}
                    <div
                      className="min-w-0 rounded-xl p-6"
                      style={{ background: '#0d2024', color: '#eefbf6' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <h2
                          className="text-base font-bold"
                          style={{ color: '#efffff', fontFamily: 'Arial, sans-serif' }}
                        >
                          Local attestation
                        </h2>
                        <span
                          className="px-2.5 py-0.5 rounded text-xs font-mono"
                          style={{
                            background: 'rgba(133,245,204,0.2)',
                            color: '#85f5cc',
                            fontFamily: 'DM Mono, monospace',
                          }}
                        >
                          LOCAL DEMO - not legal proof
                        </span>
                      </div>

                      {reportHash ? (
                        <div className="space-y-4">
                          <div>
                            <div className="text-xs mb-1" style={{ color: 'rgba(237,240,247,0.72)', fontFamily: 'DM Mono, monospace' }}>
                              Report data hash
                            </div>
                            <code
                              className="block text-xs p-2 rounded break-all"
                              style={{ background: 'rgba(255,255,255,0.08)', color: '#85f5cc', fontFamily: 'DM Mono, monospace' }}
                            >
                              {reportHash}
                            </code>
                          </div>

                          <div>
                            <div className="text-xs mb-1" style={{ color: 'rgba(237,240,247,0.72)', fontFamily: 'DM Mono, monospace' }}>
                              Local demo attestation command
                            </div>
                            <div className="flex items-center gap-2">
                              <code
                                className="flex-1 text-xs p-2 rounded break-all"
                                style={{ background: 'rgba(255,255,255,0.08)', color: '#85f5cc', fontFamily: 'DM Mono, monospace' }}
                              >
                                {attestCmd}
                              </code>
                              <button
                                type="button"
                                onClick={handleCopyAttestCmd}
                                className="px-3 py-2 min-h-[44px] min-w-[44px] rounded border shrink-0 text-xs font-mono inline-flex items-center justify-center gap-1.5"
                                style={{
                                  borderColor: 'rgba(237,240,247,0.25)',
                                  background: 'transparent',
                                  color: '#efffff',
                                  cursor: 'pointer',
                                  fontFamily: 'DM Mono, monospace',
                                }}
                                aria-label="Copy local attestation command"
                              >
                                {copiedAttestCmd ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                                <span>{copiedAttestCmd ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs" style={{ color: 'rgba(237,240,247,0.72)', fontFamily: 'DM Mono, monospace' }}>
                          Create a report first
                        </p>
                      )}
                    </div>
                  </div>

                  {/* ── 4 REVIEW PANEL ─────────────────────────────── */}
                  <div id="panel-review" className="grid lg:grid-cols-2 gap-6">
                    {/* Analyst review */}
                    <div
                      className="min-w-0 rounded-xl p-6"
                      style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h2
                          className="text-base font-bold"
                          style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                        >
                          Analyst review
                        </h2>
                        <span
                          className="px-2.5 py-0.5 rounded text-xs font-mono"
                          style={{
                            background:
                              currentDecision === 'approved'
                                ? 'rgba(29,156,134,0.12)'
                                : currentDecision === 'rejected'
                                  ? 'rgba(226,85,79,0.12)'
                                  : 'rgba(133,245,204,0.18)',
                            color:
                              currentDecision === 'approved'
                                ? '#85f5cc'
                                : currentDecision === 'rejected'
                                  ? '#ffa096'
                                  : '#ffc581',
                            fontFamily: 'DM Mono, monospace',
                          }}
                          role="status"
                        >
                          {currentDecision === 'pending' ? 'Pending review' : currentDecision}
                          {approval?.analyst_name ? ` · ${approval.analyst_name}` : ''}
                          {approval?.decided_at || approval?.timestamp
                            ? ` · ${new Date(approval.decided_at ?? approval.timestamp ?? '').toLocaleTimeString()}`
                            : ''}
                        </span>
                      </div>

                      <p className="text-xs mb-4" style={{ color: '#a5baba' }}>
                        Draft report. A human compliance officer decides.
                      </p>

                      {!isAuthenticated && (
                        <div
                          className="mb-4 p-3 rounded-lg flex items-center justify-between gap-3 text-xs"
                          style={{ background: 'rgba(133,245,204,0.1)', border: '1px solid rgba(133,245,204,0.3)', color: '#ffc581' }}
                        >
                          <span>Sign in as a compliance analyst to save signed decisions to the immutable audit log.</span>
                          <button
                            type="button"
                            onClick={() => openAuthModal('login')}
                            className="font-semibold underline shrink-0 cursor-pointer"
                          >
                            Sign In
                          </button>
                        </div>
                      )}

                      {isNetworkFallback ? (
                        <p className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                          Disabled in offline Demo data mode — start the backend API to record analyst review.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              value={analystName}
                              onChange={e => setAnalystName(e.target.value)}
                              placeholder="Analyst name"
                              aria-label="Analyst name"
                              className="min-h-[44px] rounded-lg px-3 py-2 text-xs border"
                              style={{
                                background: '#102025',
                                borderColor: 'rgba(184,227,220,0.18)',
                                color: '#edf7f4',
                                fontFamily: 'DM Mono, monospace',
                              }}
                            />
                            <input
                              type="text"
                              value={reviewNote}
                              onChange={e => setReviewNote(e.target.value)}
                              placeholder="Optional note"
                              aria-label="Review note"
                              className="min-h-[44px] rounded-lg px-3 py-2 text-xs border"
                              style={{
                                background: '#102025',
                                borderColor: 'rgba(184,227,220,0.18)',
                                color: '#edf7f4',
                                fontFamily: 'DM Mono, monospace',
                              }}
                            />
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { id: 'approved', label: 'Approved' },
                                { id: 'rejected', label: 'Rejected' },
                                { id: 'needs_review', label: 'Needs review' },
                              ] as const
                            ).map(btn => (
                              <button
                                key={btn.id}
                                type="button"
                                disabled={approvalLoading}
                                onClick={() => handleApprove(btn.id)}
                                className="px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-mono border transition-colors duration-150"
                                style={{
                                  background: currentDecision === btn.id ? '#85f5cc' : '#071614',
                                  color: currentDecision === btn.id ? '#071614' : '#edf7f4',
                                  borderColor: currentDecision === btn.id ? '#edf7f4' : 'rgba(184,227,220,0.18)',
                                  cursor: approvalLoading ? 'not-allowed' : 'pointer',
                                  fontFamily: 'DM Mono, monospace',
                                }}
                              >
                                {btn.label}
                              </button>
                            ))}
                          </div>

                          {approvalError && (
                            <p className="text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                              {approvalError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Feedback */}
                    <div
                      className="min-w-0 rounded-xl p-6"
                      style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                    >
                      <h2
                        className="text-base font-bold mb-2"
                        style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                      >
                        Analyst feedback
                      </h2>
                      <p className="text-xs mb-4" style={{ color: '#a5baba' }}>
                        Record whether this screening outcome matches your analyst review.
                      </p>
                      {isNetworkFallback ? (
                        <p className="text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                          Disabled in offline Demo data mode — start the backend API to submit feedback.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { id: 'true_positive', label: 'True positive' },
                                { id: 'false_positive', label: 'False positive' },
                                { id: 'unsure', label: 'Unsure' },
                              ] as const
                            ).map(btn => {
                              const selected = feedbackSent === btn.id;
                              return (
                                <button
                                  key={btn.id}
                                  type="button"
                                  disabled={submittingFeedback}
                                  onClick={() => handleFeedback(btn.id)}
                                  className="px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-mono border transition-colors duration-150"
                                  style={{
                                    background: selected ? '#85f5cc' : '#071614',
                                    color: selected ? '#071614' : '#edf7f4',
                                    borderColor: selected ? '#edf7f4' : 'rgba(184,227,220,0.18)',
                                    cursor: submittingFeedback ? 'not-allowed' : 'pointer',
                                    fontFamily: 'DM Mono, monospace',
                                  }}
                                >
                                  {btn.label}
                                </button>
                              );
                            })}
                          </div>
                          {feedbackSent && (
                            <p className="mt-3 text-xs font-mono" style={{ color: '#85f5cc', fontFamily: 'DM Mono, monospace' }} role="status">
                              Feedback recorded ({feedbackSent.replace('_', ' ')})
                            </p>
                          )}
                          {feedbackError && (
                            <p className="mt-3 text-xs font-mono" style={{ color: '#ffa096', fontFamily: 'DM Mono, monospace' }} role="alert">
                              {feedbackError}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── BATCH CSV TAB ──────────────────────────────────────────────── */}
          {activeTab === 'batch' && (
            <div id="panel-batch" role="tabpanel" aria-labelledby="tab-batch" className="space-y-6">
              {!isAuthenticated && (
                <div
                  className="rounded-xl p-6 sm:p-7 border shadow-sm"
                  style={{
                    background: '#10262a',
                    borderColor: 'rgba(133,245,204,0.3)',
                    color: '#efffff',
                  }}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="max-w-xl">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono font-medium mb-3" style={{ background: 'rgba(133,245,204,0.15)', color: '#85f5cc' }}>
                        <span>Batch screening</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold mb-2 text-white" style={{ fontFamily: 'Arial, sans-serif' }}>
                        Screen a list of wallets
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
                        Upload a CSV to check multiple addresses and download the results. Try the sample file below or sign in to screen your own list.
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => openAuthModal('login')}
                          className="px-5 py-2.5 rounded-lg text-xs font-semibold transition-colors"
                          style={{ background: '#85f5cc', color: '#071614', fontFamily: 'Arial, sans-serif' }}
                        >
                          Sign in to access Batch CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuthModal('register')}
                          className="px-5 py-2.5 rounded-lg text-xs font-semibold border transition-colors text-white"
                          style={{ borderColor: 'rgba(237,240,247,0.3)', fontFamily: 'Arial, sans-serif' }}
                        >
                          Create Free Account
                        </button>
                      </div>
                    </div>
                    <div className="border border-white/10 rounded-xl p-4 bg-white/5 max-w-sm w-full">
                      <p className="text-[11px] font-mono text-amber-400 mb-1">SAMPLE PREVIEW</p>
                      <p className="text-xs text-slate-300 mb-3">You can test the 3-address demo batch without signing in:</p>
                      <button
                        type="button"
                        onClick={() => runBatchCsv(SAMPLE_CSV)}
                        disabled={batchLoading}
                        className="w-full py-2 px-3 rounded text-xs font-mono border text-center transition-colors hover:bg-white/10"
                        style={{ borderColor: 'rgba(237,240,247,0.2)', color: '#efffff' }}
                      >
                        {batchLoading ? 'Processing batch…' : 'Run sample CSV (3 addresses)'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div
                className="rounded-xl p-6"
                style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2
                      className="text-base font-bold mb-1"
                      style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                    >
                      Upload wallet CSV
                    </h2>
                    <p className="text-xs" style={{ color: '#a5baba' }}>
                      One Ethereum address per row (first column). Submits to POST /v1/batch.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <label
                      className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                      style={{
                        background: '#85f5cc',
                        color: '#071614',
                        fontFamily: 'Arial, sans-serif',
                      }}
                    >
                      <Upload size={14} aria-hidden="true" />
                      Upload CSV
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvUpload}
                        className="sr-only"
                        aria-label="Upload CSV file of wallet addresses"
                      />
                    </label>
                    {isAuthenticated && <button
                      type="button"
                      onClick={() => runBatchCsv(SAMPLE_CSV)}
                      disabled={batchLoading}
                      className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-mono border"
                      style={{
                        borderColor: 'rgba(184,227,220,0.25)',
                        background: '#071614',
                        color: '#edf7f4',
                        cursor: batchLoading ? 'not-allowed' : 'pointer',
                        fontFamily: 'DM Mono, monospace',
                      }}
                    >
                      Run sample CSV (3 addresses)
                    </button>}
                  </div>
                </div>

                {batchLoading && (
                  <div className="mt-4 flex items-center gap-2 text-xs font-mono" style={{ color: '#a5baba', fontFamily: 'DM Mono, monospace' }}>
                    <Loader2 size={14} className={reduced ? '' : 'animate-spin'} aria-hidden="true" />
                    Processing batch…
                  </div>
                )}

                {batchError && (
                  <div
                    className="mt-4 p-3 rounded-lg flex items-center gap-2 text-xs"
                    style={{ background: 'rgba(226,85,79,0.1)', color: '#ffa096' }}
                    role="alert"
                  >
                    <AlertTriangle size={14} aria-hidden="true" />
                    {batchError}
                  </div>
                )}

                {wakingUpBanner && (
                  <div
                    className="mt-4 p-3.5 rounded-lg text-xs font-mono flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{
                      background: 'rgba(133,245,204,0.16)',
                      border: '1px solid rgba(133,245,204,0.45)',
                      color: '#ffc581',
                      fontFamily: 'DM Mono, monospace',
                    }}
                    role="status"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={15} aria-hidden="true" className="shrink-0 text-[#85f5cc]" />
                      <span>The API is waking up (free hosting can take about a minute).</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="px-3 py-1.5 rounded min-h-[36px] font-semibold text-xs transition-colors shrink-0"
                      style={{
                        background: '#85f5cc',
                        color: '#071614',
                        cursor: 'pointer',
                        fontFamily: 'DM Mono, monospace',
                      }}
                      aria-label="Retry"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {batchNotice && (
                  <div
                    className="mt-4 p-3 rounded-lg text-xs font-mono"
                    style={{
                      background: 'rgba(133,245,204,0.16)',
                      border: '1px solid rgba(133,245,204,0.45)',
                      color: '#ffc581',
                      fontFamily: 'DM Mono, monospace',
                    }}
                    role="status"
                  >
                    {batchNotice}
                  </div>
                )}
              </div>

              {batchResults.length > 0 && (
                <div
                  className="rounded-xl p-6"
                  style={{ background: '#102025', border: '1px solid rgba(184,227,220,0.08)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <h2
                        className="text-base font-bold"
                        style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
                      >
                        Batch results ({batchResults.length})
                      </h2>
                      <span
                        className="px-2.5 py-0.5 rounded text-xs font-mono"
                        style={
                          batchNotice
                            ? { background: 'rgba(133,245,204,0.18)', color: '#ffc581', fontFamily: 'DM Mono, monospace' }
                            : { background: 'rgba(29,156,134,0.12)', color: '#85f5cc', fontFamily: 'DM Mono, monospace' }
                        }
                      >
                        {batchNotice ? 'Demo data' : 'API response'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={downloadBatchCsv}
                      className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-semibold inline-flex items-center gap-2"
                      style={{
                        background: '#85f5cc',
                        color: '#071614',
                        border: 'none',
                        cursor: 'pointer',
                        fontFamily: 'Arial, sans-serif',
                      }}
                    >
                      <Download size={14} aria-hidden="true" />
                      Download results as CSV
                    </button>
                  </div>

                  <div className="overflow-x-auto max-w-full">
                    <table className="w-full text-left border-collapse text-xs font-mono" style={{ fontFamily: 'DM Mono, monospace' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(184,227,220,0.12)', color: '#a5baba' }}>
                          <th className="py-2 pr-4">Address</th>
                          <th className="py-2 pr-4">Score</th>
                          <th className="py-2 pr-4">Band</th>
                          <th className="py-2 pr-4">Sanctions</th>
                          <th className="py-2">Top reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResults.map((row, i) => {
                          if (isBatchErrorRow(row)) {
                            return (
                              <tr key={`${row.address}-${i}`} style={{ borderBottom: '1px solid rgba(184,227,220,0.06)' }}>
                                <td className="py-2.5 pr-4 break-all" style={{ color: '#edf7f4' }}>{row.address}</td>
                                <td className="py-2.5 pr-4" style={{ color: '#a5baba' }}>—</td>
                                <td className="py-2.5 pr-4" style={{ color: '#ffa096' }}>error</td>
                                <td className="py-2.5 pr-4" style={{ color: '#a5baba' }}>—</td>
                                <td className="py-2.5" style={{ color: '#ffa096' }} role="alert">
                                  {row.error.message || row.error.error}
                                </td>
                              </tr>
                            );
                          }
                          return (
                            <tr key={`${row.address}-${i}`} style={{ borderBottom: '1px solid rgba(184,227,220,0.06)', color: '#edf7f4' }}>
                              <td className="py-2.5 pr-4 break-all">{row.address}</td>
                              <td className="py-2.5 pr-4 font-bold tabular-nums">{row.score}</td>
                              <td className="py-2.5 pr-4">{row.band}</td>
                              <td className="py-2.5 pr-4">
                                <span
                                  className="inline-block px-2 py-0.5 rounded"
                                  style={{
                                    background: row.sanctions_hit ? 'rgba(226,85,79,0.12)' : 'rgba(29,156,134,0.12)',
                                    color: row.sanctions_hit ? '#ffa096' : '#85f5cc',
                                  }}
                                >
                                  {row.sanctions_hit ? 'hit' : 'clear'}
                                </span>
                              </td>
                              <td className="py-2.5">{row.top_reason_code}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── SAVED INVESTIGATIONS TAB ────────────────────────────────────── */}
          {activeTab === 'history' && isAuthenticated && (
            <div id="panel-history" role="tabpanel" aria-labelledby="tab-history" className="space-y-6">
              <div
                className="rounded-xl p-6 sm:p-7 border shadow-sm"
                style={{
                  background: '#102025',
                  borderColor: 'rgba(184,227,220,0.08)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b" style={{ borderColor: 'rgba(184,227,220,0.08)' }}>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold" style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}>
                      My Saved Investigations
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Private, isolated risk reports stored securely in your TATHYA account.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('single')}
                      className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        background: '#85f5cc',
                        color: '#071614',
                        fontFamily: 'Arial, sans-serif',
                      }}
                    >
                      Screen new wallet
                    </button>
                  </div>
                </div>

                {savedInvestigations.length === 0 ? (
                  <div className="py-16 text-center">
                    <HistoryIcon size={36} className="mx-auto text-slate-300 mb-3" />
                    <p className="text-sm font-semibold text-slate-700">No saved investigations yet</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5">
                      Screen any wallet address and click "Save investigation" to store the complete evidence graph and report.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('single')}
                      className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{ background: '#85f5cc', color: '#071614', fontFamily: 'Arial, sans-serif' }}
                    >
                      Screen a wallet now
                    </button>
                  </div>
                ) : (
                  <div className="divide-y" style={{ borderColor: 'rgba(184,227,220,0.06)' }}>
                    {savedInvestigations.map(inv => (
                      <div key={inv.id} className="py-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 -mx-4 px-4 rounded-lg transition-colors">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-sm font-bold text-slate-900 truncate">
                              {inv.address}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[11px] font-mono font-bold"
                              style={{
                                background: scoreBackground(inv.score),
                                color: scoreColor(inv.score),
                              }}
                            >
                              Score: {inv.score} ({inv.band.toUpperCase()})
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-mono uppercase"
                              style={{
                                background: inv.data_mode === 'live' ? 'rgba(29,156,134,0.1)' : 'rgba(133,245,204,0.15)',
                                color: inv.data_mode === 'live' ? '#85f5cc' : '#ffc581',
                              }}
                            >
                              {inv.data_mode === 'live' ? 'Live data' : 'Demo data'}
                            </span>
                            {inv.sanctions_hit && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-red-100 text-red-700">
                                Sanctions hit
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono">
                            <span>Saved: {new Date(inv.created_at).toLocaleString()}</span>
                            <span>Reasons: {inv.reasons?.length ?? 0}</span>
                            {inv.report_sha256 && (
                              <span title={inv.report_sha256}>
                                Hash: {inv.report_sha256.slice(0, 10)}…
                              </span>
                            )}
                          </div>

                          {inv.notes && (
                            <p className="text-xs text-slate-600 bg-slate-100/70 rounded px-2.5 py-1 inline-block">
                              Note: {inv.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReopenInvestigation(inv)}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors border cursor-pointer"
                            style={{
                              borderColor: 'rgba(184,227,220,0.2)',
                              color: '#edf7f4',
                              background: '#102025',
                            }}
                          >
                            <FolderOpen size={13} />
                            <span>Reopen</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              handleReopenInvestigation(inv);
                              setTimeout(() => handleDownloadReport(), 200);
                            }}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            style={{
                              background: '#85f5cc',
                              color: '#071614',
                            }}
                          >
                            <Download size={13} />
                            <span>PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete saved investigation for ${inv.address.slice(0, 10)}…?`)) {
                                handleDeleteInvestigation(inv.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete investigation"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Usage meter */}
          {!guest && <div
            className="mt-8 rounded-xl p-5"
            style={{ background: 'rgba(184,227,220,0.04)', border: '1px solid rgba(184,227,220,0.08)' }}
          >
            <div className="flex items-center justify-between mb-2">
              <h2
                className="text-sm font-bold"
                style={{ color: '#edf7f4', fontFamily: 'Arial, sans-serif' }}
              >
                API quota usage
              </h2>
              <span className="text-xs font-mono tabular-nums" style={{ color: '#edf7f4', fontFamily: 'DM Mono, monospace' }}>
                {checksUsed} / {quota !== null ? quota : '—'}
              </span>
            </div>
            <div
              className="h-2 rounded-full overflow-hidden"
              style={{ background: 'rgba(184,227,220,0.1)' }}
              role="progressbar"
              aria-label="API checks used"
              aria-valuenow={checksUsed}
              aria-valuemin={0}
              aria-valuemax={quota ?? checksUsed}
            >
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${usagePct}%`,
                  background: usagePct >= 80 ? '#ff8b7e' : '#61d9b5',
                }}
              />
            </div>
          </div>}
        </div>
      </main>
      <footer className="studio-end"><span>{BRAND.name} / Risk intelligence</span><a href={"mailto:"+BRAND.partnerEmail}>Contact support ↗</a></footer>
    </>
  );
}
