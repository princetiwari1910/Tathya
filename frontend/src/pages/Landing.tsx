import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { motion, useInView } from 'motion/react';
import useEmblaCarousel from 'embla-carousel-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import type { Swiper as Slider } from 'swiper';
import 'swiper/css';
import NumberFlow from '@number-flow/react';
import { Action } from '@/components/Action';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  Component,
  type ReactNode,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from 'react';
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
const SignalField = lazy(() => import('@/components/SignalField'));
class RenderGuard extends Component<{
  children: ReactNode;
  onError: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function Artwork() {
  const host = useRef<HTMLDivElement>(null);
  const visible = useInView(host);
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const ctx = document
      .createElement('canvas')
      .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    setSupported(Boolean(ctx));
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
  }, [reduced]);
  const animated = supported && !reduced;

  return (
    <div className="orb" ref={host}>
      {animated && (
        <div className="signal" aria-hidden="true">
          <RenderGuard onError={() => setSupported(false)}>
            <Suspense fallback={null}>
              <SignalField
                ready={() => setReady(true)}
                active={visible && !paused}
              />
            </Suspense>
          </RenderGuard>
        </div>
      )}
      {animated && ready && (
        <button
          className="pause"
          aria-label={paused ? 'Play animation' : 'Pause animation'}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
      <div
        aria-hidden="true"
        className={animated && ready ? 'silk hidden' : 'silk'}
      >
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
              <path
                key={i}
                d={d}
                opacity={0.45 + 0.45 * Math.abs(i / 42 - 1)}
              />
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
  const reduced = useReducedMotion();
  const [track, carousel] = useEmblaCarousel({
    align: 'start',
    breakpoints: { '(min-width: 761px)': { active: false } },
  });
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!carousel) return;
    const update = () => setStep(carousel.selectedScrollSnap());
    carousel.on('select', update);
    return () => {
      carousel.off('select', update);
    };
  }, [carousel]);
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
            <NumberFlow value={sample.score} animated={!reduced} />
            <span> / 100</span>
          </div>
          <div className="meter">
            {sample.reasons.map((r, i) => (
              <motion.i
                initial={false}
                animate={{ width: r.weight + '%' }}
                transition={{ duration: reduced ? 0 : 0.48 }}
                key={r.code}
                style={{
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
      <Action
        className="sample-action px-0"
        tone="quiet"
        to="/demo"
        state={{ sample: sample.address }}
      >
        Inspect this wallet <ArrowUpRight size={17} />
      </Action>
      <div className="step-track" ref={track}>
        <div className="steps">
          {steps.map(([Icon, title, body], index) => (
            <article key={title}>
              <div className="row">
                <Icon />
                <code>0{index + 1}</code>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </div>
      <div className="step-nav">
        {steps.map(([, title], i) => (
          <button
            key={title}
            aria-label={title}
            aria-pressed={step === i}
            onClick={() => carousel?.scrollTo(i, reduced)}
          />
        ))}
      </div>
    </section>
  );
}
const langs = Object.keys(SNIPPETS) as Lang[];
function Api() {
  const slider = useRef<Slider | null>(null);
  const reduced = useReducedMotion();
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
                  slider.current?.slideTo(langs.indexOf(l));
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
        <Swiper
          speed={reduced ? 0 : 280}
          autoHeight
          onSwiper={(api) => {
            slider.current = api;
          }}
          onSlideChange={(api) => {
            setLang(langs[api.activeIndex]);
            setStatus('');
          }}
        >
          {langs.map((l) => (
            <SwiperSlide key={l} aria-hidden={l !== lang}>
              <pre>{SNIPPETS[l].code}</pre>
            </SwiperSlide>
          ))}
        </Swiper>
        <span role="status">{status}</span>
      </div>
    </section>
  );
}
export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useGSAP(
    () => {
      if (reduced) return;
      gsap.from('.copy > *', {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.075,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    },
    { scope: root, dependencies: [reduced], revertOnUpdate: true },
  );
  const [open, setOpen] = useState(false);
  const { isAuthenticated, logout, openAuthModal } = useAuth();
  return (
    <div className="tathya" id="top" ref={root}>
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
                <Action className="hero-action" to="/demo">
                  Explore demo <ArrowRight />
                </Action>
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
