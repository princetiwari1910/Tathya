import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ArrowRight,
  Copy,
  Check,
  Menu,
  X,
  ScanLine,
  Network,
  FileCheck2,
  Plus,
  Code2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { highRiskWallet } from '@/fixtures/highRiskWallet';
import { cleanWallet } from '@/fixtures/cleanWallet';
import { SNIPPETS, type Lang } from '@/constants/snippets';
import { BRAND } from '@/constants/brand';
import './landing.css';

const links = [
  ['How it works', 'how-it-works'],
  ['Developers', 'developer'],
  ['FAQ', 'faq'],
];
const faq = [
  [
    'What does a wallet score mean?',
    'The score combines weighted signals on a scale of 0 to 100. A higher score calls for closer review. Analysts can inspect each contribution before making a decision.',
  ],
  [
    'Is the sample based on real transactions?',
    'Both examples on this page use test fixtures. In API responses, check data_mode to distinguish fixtures from live results.',
  ],
  [
    'Do I need to connect a wallet?',
    'No. Screening uses a public address. Tathya never needs a private key or permission to move funds.',
  ],
  [
    'Who decides what happens after screening?',
    'Your team reviews the evidence and decides whether to escalate. Tathya does not file regulatory reports.',
  ],
];
const steps = [
  [
    ScanLine,
    'Screen a wallet',
    'Enter a public address to check for signals such as sanctions matches and mixer exposure.',
  ],
  [
    Network,
    'Trace the score',
    'Follow fund flows and inspect the points each rule added to the result.',
  ],
  [
    FileCheck2,
    'Export the evidence',
    'Share a PDF case memo with reviewers or save the JSON evidence pack for your audit trail.',
  ],
] as const;

// Project a twisted ribbon into a bundle of closed contours.
const strands = Array.from({ length: 84 }, (_, i) => {
  const u = (i / 83) * 2 - 1;
  return Array.from({ length: 241 }, (_, j) => {
    const t = (j * Math.PI) / 120;
    const r = 195 + u * 71 * Math.cos(2 * t) + 21 * Math.sin(3 * t);
    const x = r * Math.cos(t),
      y = 0.76 * r * Math.sin(t) + 77 * u * Math.sin(2 * t);
    return (
      (j ? 'L' : 'M') +
      (320 + 0.86 * x + 0.51 * y).toFixed(1) +
      ' ' +
      (285 - 0.51 * x + 0.86 * y).toFixed(1)
    );
  }).join('');
});
function Artwork() {
  return (
    <div className="orb" aria-hidden="true">
      <svg viewBox="0 0 640 570">
        <defs>
          <linearGradient id="silk" x2="1" y2=".65">
            <stop stopColor="#158c93" />
            <stop offset=".35" stopColor="#99ffdc" />
            <stop offset=".62" stopColor="#1bb7ac" />
            <stop offset="1" stopColor="#92ffdd" />
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#silk)" strokeWidth=".95">
          {strands.map((d, i) => (
            <path key={i} d={d} opacity={0.45 + 0.45 * Math.abs(i / 42 - 1)} />
          ))}
        </g>
        {[
          [156, 199],
          [469, 129],
          [439, 412],
          [194, 456],
        ].map(([cx, cy]) => (
          <g key={cx} transform={'translate(' + cx + ' ' + cy + ')'}>
            <circle r="14" fill="#65ffcd22" stroke="#7bffd599" />
            <circle r="5" fill="#afffe6" />
          </g>
        ))}
      </svg>
    </div>
  );
}
function Logo() {
  return (
    <a href="#top" className="word">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <path
          fill="currentColor"
          d="M1 4H31L27 10H1ZM4 13H17L13 19H4ZM20 13H26L16 29H10Z"
        />
      </svg>
      Tathya
    </a>
  );
}
function Examples() {
  const [sample, setSample] = useState(highRiskWallet);
  return (
    <section id="how-it-works" className="wrap block">
      <div className="split">
        <div>
          <small>01 / Wallet screening</small>
          <h2>
            See what drives
            <br />
            the score.
          </h2>
          <p>
            Compare two sample Ethereum wallets. Each signal shows exactly how
            many points it adds.
          </p>
          <div className="switch">
            {[highRiskWallet, cleanWallet].map((w) => (
              <button
                key={w.address}
                aria-pressed={w === sample}
                onClick={() => setSample(w)}
              >
                {w.band === 'low' ? 'Low risk' : 'Severe risk'}
              </button>
            ))}
          </div>
        </div>
        <div className="panel" aria-live="polite">
          <div className="row">
            <code>
              {sample.address.slice(0, 6)}…{sample.address.slice(-4)}
            </code>
            <small>Fixture data</small>
          </div>
          <div
            className="score"
            style={{ color: sample.band === 'low' ? '#77efc4' : '#ffad85' }}
          >
            {sample.score}
            <span> / 100</span>
          </div>
          <div className="meter">
            {sample.reasons.map((r, i) => (
              <i
                key={r.code}
                style={{
                  width: r.weight + '%',
                  background:
                    sample.band === 'low'
                      ? '#77efc4'
                      : i
                        ? '#ffd28a'
                        : '#ff966e',
                }}
              />
            ))}
          </div>
          {sample.reasons.map((r) => (
            <div className="row factor" key={r.code}>
              {r.title}
              <code>+{r.weight}</code>
            </div>
          ))}
        </div>
      </div>
      <div className="steps">
        {steps.map(([Icon, title, body]) => (
          <article key={title}>
            <Icon />
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
function Api() {
  const [lang, setLang] = useState<Lang>('curl');
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(SNIPPETS[lang].code);
      setStatus('Copied');
    } catch {
      setStatus('Select code to copy');
    }
  }
  return (
    <section id="developer" className="wrap block split">
      <div>
        <small>02 / Developers</small>
        <h2>Screen by API.</h2>
        <p>
          Run the backend locally, replace YOUR_API_KEY with your key and send a
          sample request. The response includes the score, risk band and
          reasons.
        </p>
      </div>
      <div className="panel">
        <div className="row">
          <div className="tabs">
            {(Object.keys(SNIPPETS) as Lang[]).map((l) => (
              <button
                key={l}
                aria-pressed={lang === l}
                onClick={() => {
                  setLang(l);
                  setStatus('');
                }}
              >
                {SNIPPETS[l].label.split(' ')[0]}
              </button>
            ))}
          </div>
          <button aria-label="Copy request" onClick={copy}>
            {status === 'Copied' ? <Check /> : <Copy />}
          </button>
        </div>
        <pre>{SNIPPETS[lang].code}</pre>
        <span role="status">{status}</span>
      </div>
    </section>
  );
}
export function Landing() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated, logout, openAuthModal } = useAuth();
  return (
    <div className="tathya" id="top">
      <header>
        <nav className="wrap row" aria-label="Main">
          <Logo />
          <div className="links" data-open={open}>
            {links.map(([label, id]) => (
              <a key={id} href={'#' + id} onClick={() => setOpen(false)}>
                {label}
              </a>
            ))}
          </div>
          <div className="actions">
            <button
              onClick={() => {
                setOpen(false);
                if (isAuthenticated) logout();
                else openAuthModal('login');
              }}
            >
              {isAuthenticated ? 'Sign out' : 'Sign in'}
            </button>
            <Link className="cta" to="/demo">
              Try demo <ArrowUpRight />
            </Link>
            <button
              className="toggle"
              aria-expanded={open}
              aria-label="Navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </nav>
      </header>
      <main>
        <div className="intro">
          <div className="wrap lead">
            <div className="copy">
              <small>
                <i /> On-chain risk intelligence
              </small>
              <h1>
                Wallet risk,
                <br />
                <em>explained.</em>
              </h1>
              <p>
                Screen crypto wallets, trace suspicious funds and turn every
                risk score into evidence your team can review.
              </p>
              <div className="actions">
                <Link className="cta" to="/demo">
                  Explore demo <ArrowRight />
                </Link>
                <a className="ghost" href="#developer">
                  <Code2 />
                  View API
                </a>
              </div>
            </div>
            <Artwork />
          </div>
        </div>
        <Examples />
        <Api />
        <section id="faq" className="wrap block split">
          <div>
            <small>03 / FAQ</small>
            <h2>Questions?</h2>
            <a className="contact" href={'mailto:' + BRAND.partnerEmail}>
              Contact the team ↗
            </a>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap row">
        <Logo />
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}
