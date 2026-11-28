import { ProvenanceType } from '../../../domain/investigator.ts';

export type SimulationScenarioId = 'phishing' | 'bec' | 'benign';
export type AuthCheckState = 'PENDING' | 'PASS' | 'FAIL' | 'NONE';
export type NodeTone = 'primary' | 'malicious' | 'suspicious' | 'enriched' | 'benign' | 'neutral';

export interface SimGraphNode {
  id: string;
  label: string;
  sublabel: string;
  entityType: string;
  x: number;
  y: number;
  radius: number;
  tone: NodeTone;
  unlockStep: number;
  provenance: ProvenanceType;
  summary: string;
  attributes: { key: string; value: string }[];
  connectedIds: string[];
}

export interface SimGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
  unlockStep: number;
}

export interface SimTimelineStep {
  step: number;
  time: string;
  title: string;
  detail: string;
  provenance: ProvenanceType;
  riskScore: number;
  focusNodeId: string;
  authState: {
    spf: AuthCheckState;
    dkim: AuthCheckState;
    dmarc: AuthCheckState;
  };
}

export interface SimEvidenceItem {
  id: string;
  unlockStep: number;
  nodeId: string;
  provenance: ProvenanceType;
  label: string;
  detail: string;
}

export interface SimIocItem {
  ioc: string;
  type: string;
  reputation: 'MALICIOUS' | 'SUSPICIOUS' | 'BENIGN';
  tags: string[];
  unlockStep: number;
  nodeId: string;
}

export interface SimMitreItem {
  technique: string;
  tone: 'danger' | 'amber' | 'primary' | 'neutral';
  unlockStep: number;
}

export interface SimulationScenario {
  id: SimulationScenarioId;
  shortLabel: string;
  caseId: string;
  subject: string;
  sender: string;
  recipient: string;
  originIp: string;
  verdict: 'MALICIOUS' | 'SUSPICIOUS' | 'BENIGN';
  finalRiskScore: number;
  confidencePct: number;
  defaultFocusNodeId: string;
  nodes: SimGraphNode[];
  edges: SimGraphEdge[];
  steps: SimTimelineStep[];
  evidence: SimEvidenceItem[];
  iocs: SimIocItem[];
  mitre: SimMitreItem[];
}

export const SIMULATION_SCENARIOS: Record<SimulationScenarioId, SimulationScenario> = {
  phishing: {
    id: 'phishing',
    shortLabel: 'Phishing',
    caseId: 'A2291',
    subject: 'PayPal Brand Impersonation Campaign',
    sender: 'security@paypal-verify.net',
    recipient: 'billing@targetcorp.in',
    originIp: '185.234.219.12',
    verdict: 'MALICIOUS',
    finalRiskScore: 91,
    confidencePct: 97,
    defaultFocusNodeId: 'email',
    nodes: [
      {
        id: 'email',
        label: 'EMAIL',
        sublabel: 'Case #A2291',
        entityType: 'Email Artifact',
        x: 320,
        y: 180,
        radius: 26,
        tone: 'primary',
        unlockStep: 1,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'MIME-parsed phishing lure impersonating PayPal account verification with urgent suspension framing.',
        attributes: [
          { key: 'From Header', value: 'security@paypal-verify.net' },
          { key: 'MIME Parts', value: '4 parts · 1 HTML body' },
          { key: 'Intent Class', value: 'Credential Harvest' },
        ],
        connectedIds: ['ip', 'domain', 'url', 'asn', 'geo'],
      },
      {
        id: 'ip',
        label: 'IP',
        sublabel: '185.234.219.12',
        entityType: 'Originating Relay IP',
        x: 150,
        y: 82,
        radius: 21,
        tone: 'malicious',
        unlockStep: 2,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'High-risk Tor exit relay observed in X-Originating-IP and first external Received hop.',
        attributes: [
          { key: 'IPv4 Address', value: '185.234.219.12' },
          { key: 'Abuse Score', value: '98 / 100' },
          { key: 'Relay Type', value: 'Tor Exit Node' },
        ],
        connectedIds: ['email', 'actor'],
      },
      {
        id: 'domain',
        label: 'DOM',
        sublabel: 'paypal-verify.net',
        entityType: 'Sender Domain',
        x: 490,
        y: 82,
        radius: 21,
        tone: 'malicious',
        unlockStep: 4,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Lookalike domain registered 48 hours prior to delivery, failing DMARC alignment.',
        attributes: [
          { key: 'Domain Age', value: '2 days' },
          { key: 'DMARC Policy', value: 'Fail (Alignment Mismatch)' },
          { key: 'Target Brand', value: 'PayPal Inc.' },
        ],
        connectedIds: ['email', 'campaign'],
      },
      {
        id: 'url',
        label: 'URL',
        sublabel: '3 links',
        entityType: 'Extracted Payload URI',
        x: 140,
        y: 278,
        radius: 21,
        tone: 'suspicious',
        unlockStep: 5,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'Obfuscated redirect chain resolving to a fake OAuth credential harvesting page.',
        attributes: [
          { key: 'Primary URI', value: 'login-secure[.]xyz/paypal' },
          { key: 'Redirect Hops', value: '2 chain redirects' },
          { key: 'LightURLNet', value: '0.94 Malicious' },
        ],
        connectedIds: ['email', 'org'],
      },
      {
        id: 'asn',
        label: 'ASN',
        sublabel: 'AS49870',
        entityType: 'Autonomous System',
        x: 500,
        y: 278,
        radius: 19,
        tone: 'neutral',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Bulletproof hosting provider frequently associated with short-lived phishing kits.',
        attributes: [
          { key: 'ASN', value: 'AS49870' },
          { key: 'Operator', value: 'Pindc LLC' },
          { key: 'Prefix Risk', value: 'Elevated' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'geo',
        label: 'GEO',
        sublabel: 'RU',
        entityType: 'Geolocation Telemetry',
        x: 320,
        y: 306,
        radius: 19,
        tone: 'enriched',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Relay origin resolved to St. Petersburg, RU—anomalous relative to PayPal US infrastructure.',
        attributes: [
          { key: 'Country', value: 'RU (St. Petersburg)' },
          { key: 'Expected Geo', value: 'US (San Jose)' },
          { key: 'Hop Distance', value: '8,140 km mismatch' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'actor',
        label: 'TA',
        sublabel: 'FIN-Cluster',
        entityType: 'Threat Cluster',
        x: 56,
        y: 42,
        radius: 16,
        tone: 'malicious',
        unlockStep: 7,
        provenance: 'AI ANALYSIS',
        summary: 'Correlated infrastructure pattern matching active credential harvesting cluster.',
        attributes: [
          { key: 'Cluster', value: 'FIN-Phish-09' },
          { key: 'Primary Tactic', value: 'T1566.001 Spearphish' },
          { key: 'Confidence', value: '97%' },
        ],
        connectedIds: ['ip'],
      },
      {
        id: 'campaign',
        label: 'CAMP',
        sublabel: 'PP-2026',
        entityType: 'Related Campaign',
        x: 584,
        y: 42,
        radius: 16,
        tone: 'suspicious',
        unlockStep: 7,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Shared registrar fingerprint across 14 recent brand-squatting domains.',
        attributes: [
          { key: 'Campaign ID', value: 'CMP-PP-Q4' },
          { key: 'Lookalikes', value: '14 active domains' },
          { key: 'First Seen', value: '48h ago' },
        ],
        connectedIds: ['domain'],
      },
      {
        id: 'org',
        label: 'ORG',
        sublabel: 'Kit Host',
        entityType: 'Registrar / Host',
        x: 56,
        y: 312,
        radius: 15,
        tone: 'neutral',
        unlockStep: 7,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Short-lived TLS certificate issuer and domain privacy proxy.',
        attributes: [
          { key: 'Cert Age', value: '18 hours' },
          { key: 'Registrar', value: 'AnonReg Ltd' },
          { key: 'Status', value: 'Active Sinkhole Pending' },
        ],
        connectedIds: ['url'],
      },
    ],
    edges: [
      { id: 'e-ip', from: 'email', to: 'ip', relation: 'originated_from', unlockStep: 2 },
      { id: 'e-dom', from: 'email', to: 'domain', relation: 'sender_domain', unlockStep: 4 },
      { id: 'e-url', from: 'email', to: 'url', relation: 'contains_uri', unlockStep: 5 },
      { id: 'e-asn', from: 'email', to: 'asn', relation: 'routed_via', unlockStep: 6 },
      { id: 'e-geo', from: 'email', to: 'geo', relation: 'geolocated_at', unlockStep: 6 },
      { id: 'e-ta', from: 'ip', to: 'actor', relation: 'attributed_to', unlockStep: 7 },
      { id: 'e-camp', from: 'domain', to: 'campaign', relation: 'part_of', unlockStep: 7 },
      { id: 'e-org', from: 'url', to: 'org', relation: 'hosted_on', unlockStep: 7 },
    ],
    steps: [
      {
        step: 1,
        time: '09:12:03',
        title: 'Email ingested & MIME dissected',
        detail: 'RFC 5322 envelope parsed · 4 MIME parts · 1 HTML form lure',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 14,
        focusNodeId: 'email',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 2,
        time: '09:12:04',
        title: 'Header relay hop extraction',
        detail: '3 Received hops traced · Origin IP 185.234.219.12 flagged',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 34,
        focusNodeId: 'ip',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 3,
        time: '09:12:05',
        title: 'Authentication matrix evaluated',
        detail: 'SPF fail, DKIM fail, and DMARC alignment rejected',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 52,
        focusNodeId: 'email',
        authState: { spf: 'FAIL', dkim: 'FAIL', dmarc: 'FAIL' },
      },
      {
        step: 4,
        time: '09:12:06',
        title: 'Domain squatting & WHOIS lookup',
        detail: 'paypal-verify.net registered 2 days ago · high brand similarity',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 68,
        focusNodeId: 'domain',
        authState: { spf: 'FAIL', dkim: 'FAIL', dmarc: 'FAIL' },
      },
      {
        step: 5,
        time: '09:12:07',
        title: 'URL redirect chain inspection',
        detail: '3 URIs extracted · 2 hops to credential harvest endpoint',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 79,
        focusNodeId: 'url',
        authState: { spf: 'FAIL', dkim: 'FAIL', dmarc: 'FAIL' },
      },
      {
        step: 6,
        time: '09:12:08',
        title: 'ASN & GeoIP enrichment correlated',
        detail: '185.234.219.12 resolved to Tor exit node in RU (AS49870)',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 86,
        focusNodeId: 'geo',
        authState: { spf: 'FAIL', dkim: 'FAIL', dmarc: 'FAIL' },
      },
      {
        step: 7,
        time: '09:12:09',
        title: 'Multi-agent synthesis & verdict',
        detail: 'Composite Risk 91/100 · MITRE T1566.001 confirmed',
        provenance: 'AI ANALYSIS',
        riskScore: 91,
        focusNodeId: 'actor',
        authState: { spf: 'FAIL', dkim: 'FAIL', dmarc: 'FAIL' },
      },
    ],
    evidence: [
      {
        id: 'ev-1',
        unlockStep: 1,
        nodeId: 'email',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Email Headers',
        detail: 'Return-Path mismatch · X-Originating-IP: 185.234.219.12',
      },
      {
        id: 'ev-2',
        unlockStep: 3,
        nodeId: 'email',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Authentication Matrix',
        detail: 'SPF=-all FAIL · DKIM signature missing · DMARC p=reject FAIL',
      },
      {
        id: 'ev-3',
        unlockStep: 2,
        nodeId: 'ip',
        provenance: 'THREAT INTELLIGENCE',
        label: 'IP Reputation',
        detail: '185.234.219.12 · Active Tor exit relay · Abuse score 98/100',
      },
      {
        id: 'ev-4',
        unlockStep: 4,
        nodeId: 'domain',
        provenance: 'THREAT INTELLIGENCE',
        label: 'Domain Intelligence',
        detail: 'paypal-verify.net · Brand squatting · Registered 48 hours ago',
      },
      {
        id: 'ev-5',
        unlockStep: 5,
        nodeId: 'url',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Extracted URL #1',
        detail: 'hxxps://login-secure[.]xyz/paypal/verify → credential form',
      },
      {
        id: 'ev-6',
        unlockStep: 7,
        nodeId: 'actor',
        provenance: 'AI ANALYSIS',
        label: 'Behavioral & Intent Reasoning',
        detail: 'High-confidence PayPal brand impersonation with account-lock urgency cue',
      },
    ],
    iocs: [
      { ioc: '185.234.219.12', type: 'IPv4', reputation: 'MALICIOUS', tags: ['Tor Exit', 'Phish'], unlockStep: 2, nodeId: 'ip' },
      { ioc: 'paypal-verify.net', type: 'Domain', reputation: 'MALICIOUS', tags: ['Lookalike', '2d Old'], unlockStep: 4, nodeId: 'domain' },
      { ioc: 'login-secure.xyz', type: 'Domain', reputation: 'SUSPICIOUS', tags: ['Redirect', 'Harvester'], unlockStep: 5, nodeId: 'url' },
      { ioc: 'AS49870 / Pindc LLC', type: 'ASN', reputation: 'SUSPICIOUS', tags: ['Bulletproof'], unlockStep: 6, nodeId: 'asn' },
    ],
    mitre: [
      { technique: 'T1566.002 - Phishing: Spearphishing Link', tone: 'danger', unlockStep: 5 },
      { technique: 'T1583.001 - Acquire Infrastructure: Domains', tone: 'danger', unlockStep: 4 },
      { technique: 'T1204.001 - User Execution: Malicious Link', tone: 'amber', unlockStep: 5 },
      { technique: 'T1598.003 - Phishing for Information: Spearphishing Link', tone: 'danger', unlockStep: 7 },
    ],
  },

  bec: {
    id: 'bec',
    shortLabel: 'BEC Fraud',
    caseId: 'B4082',
    subject: 'Urgent Wire Transfer — Revised Vendor Banking',
    sender: 'ceo-office@targetcorp-urgent.in',
    recipient: 'cfo@targetcorp.in',
    originIp: '103.251.167.22',
    verdict: 'SUSPICIOUS',
    finalRiskScore: 74,
    confidencePct: 89,
    defaultFocusNodeId: 'email',
    nodes: [
      {
        id: 'email',
        label: 'EMAIL',
        sublabel: 'Case #B4082',
        entityType: 'Email Artifact',
        x: 320,
        y: 180,
        radius: 26,
        tone: 'primary',
        unlockStep: 1,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'Executive impersonation message requesting an urgent $148,000 offshore acquisition wire.',
        attributes: [
          { key: 'Display Name', value: 'Executive Director' },
          { key: 'Reply-To', value: 'wire-desk@targetcorp-urgent.in' },
          { key: 'Urgency Index', value: '0.93 High' },
        ],
        connectedIds: ['ip', 'domain', 'nlp', 'asn', 'geo'],
      },
      {
        id: 'ip',
        label: 'IP',
        sublabel: '103.251.167.22',
        entityType: 'Originating Relay IP',
        x: 150,
        y: 82,
        radius: 21,
        tone: 'suspicious',
        unlockStep: 2,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Unrecognized VPS mail relay outside corporate Microsoft 365 tenant ranges.',
        attributes: [
          { key: 'IPv4 Address', value: '103.251.167.22' },
          { key: 'Relay Reputation', value: 'Newly Observed VPS' },
          { key: 'Corporate Match', value: 'No (External)' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'domain',
        label: 'DOM',
        sublabel: 'targetcorp-urg..',
        entityType: 'Lookalike Domain',
        x: 490,
        y: 82,
        radius: 21,
        tone: 'suspicious',
        unlockStep: 4,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Cousin domain registered 4 days prior. Passes its own SPF record while evading corporate DMARC.',
        attributes: [
          { key: 'Domain Age', value: '4 days' },
          { key: 'SPF Self-Check', value: 'Pass (Attacker SPF)' },
          { key: 'DKIM / DMARC', value: 'None / Unaligned' },
        ],
        connectedIds: ['email', 'campaign'],
      },
      {
        id: 'nlp',
        label: 'NLP',
        sublabel: 'Wire Cue',
        entityType: 'BEC Lexical Signal',
        x: 140,
        y: 278,
        radius: 21,
        tone: 'suspicious',
        unlockStep: 5,
        provenance: 'ML DETECTION',
        summary: 'Detects confidentiality coercion, same-day wire deadline, and vendor routing alteration.',
        attributes: [
          { key: 'BEC Model Score', value: '0.89 Confidence' },
          { key: 'Financial Entity', value: '$148,000 Wire' },
          { key: 'Payload Type', value: 'Text-Only Social Eng' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'asn',
        label: 'ASN',
        sublabel: 'AS138915',
        entityType: 'Autonomous System',
        x: 500,
        y: 278,
        radius: 19,
        tone: 'neutral',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Cloud VPS provider not present in organization baseline mail flows.',
        attributes: [
          { key: 'ASN', value: 'AS138915' },
          { key: 'Provider', value: 'Regional Cloud VPS' },
          { key: 'Org Baseline', value: 'Unseen ASN' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'geo',
        label: 'GEO',
        sublabel: 'SG',
        entityType: 'Geolocation Telemetry',
        x: 320,
        y: 306,
        radius: 19,
        tone: 'enriched',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Originated from Singapore relay while executive mailbox normally sends from Mumbai.',
        attributes: [
          { key: 'Observed Geo', value: 'Singapore (SG)' },
          { key: 'Executive Home', value: 'Mumbai (IN)' },
          { key: 'Impossible Travel', value: 'Flagged' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'campaign',
        label: 'CAMP',
        sublabel: 'BEC-FIN',
        entityType: 'Tactic Pattern',
        x: 584,
        y: 42,
        radius: 16,
        tone: 'suspicious',
        unlockStep: 7,
        provenance: 'AI ANALYSIS',
        summary: 'Matches executive impersonation playbook targeting CFO wire approval workflows.',
        attributes: [
          { key: 'Playbook', value: 'CEO Fraud / Wire Swap' },
          { key: 'MITRE Map', value: 'T1656 Impersonation' },
          { key: 'Action', value: 'Hold Wire & Verify' },
        ],
        connectedIds: ['domain'],
      },
    ],
    edges: [
      { id: 'e-ip', from: 'email', to: 'ip', relation: 'originated_from', unlockStep: 2 },
      { id: 'e-dom', from: 'email', to: 'domain', relation: 'cousin_domain', unlockStep: 4 },
      { id: 'e-nlp', from: 'email', to: 'nlp', relation: 'lexical_match', unlockStep: 5 },
      { id: 'e-asn', from: 'email', to: 'asn', relation: 'routed_via', unlockStep: 6 },
      { id: 'e-geo', from: 'email', to: 'geo', relation: 'geolocated_at', unlockStep: 6 },
      { id: 'e-camp', from: 'domain', to: 'campaign', relation: 'pattern_match', unlockStep: 7 },
    ],
    steps: [
      {
        step: 1,
        time: '10:24:01',
        title: 'Email ingested & headers extracted',
        detail: 'Plain-text executive directive · Reply-To diverges from corporate domain',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 12,
        focusNodeId: 'email',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 2,
        time: '10:24:02',
        title: 'Relay IP traced outside tenant',
        detail: '103.251.167.22 belongs to external VPS, not Microsoft 365 relay',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 28,
        focusNodeId: 'ip',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 3,
        time: '10:24:03',
        title: 'Authentication alignment checked',
        detail: 'SPF passes on lookalike domain · DKIM & DMARC absent',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 42,
        focusNodeId: 'email',
        authState: { spf: 'PASS', dkim: 'NONE', dmarc: 'NONE' },
      },
      {
        step: 4,
        time: '10:24:04',
        title: 'Cousin domain similarity detected',
        detail: 'targetcorp-urgent.in registered 4 days ago · Levenshtein distance flag',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 56,
        focusNodeId: 'domain',
        authState: { spf: 'PASS', dkim: 'NONE', dmarc: 'NONE' },
      },
      {
        step: 5,
        time: '10:24:05',
        title: 'BEC intent & urgency scoring',
        detail: 'Executive wire transfer pressure detected (confidence 89%)',
        provenance: 'ML DETECTION',
        riskScore: 66,
        focusNodeId: 'nlp',
        authState: { spf: 'PASS', dkim: 'NONE', dmarc: 'NONE' },
      },
      {
        step: 6,
        time: '10:24:06',
        title: 'ASN & geolocation baseline diff',
        detail: 'Sent from SG relay (AS138915) · Executive baseline is IN',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 71,
        focusNodeId: 'geo',
        authState: { spf: 'PASS', dkim: 'NONE', dmarc: 'NONE' },
      },
      {
        step: 7,
        time: '10:24:07',
        title: 'Synthesis & escalation verdict',
        detail: 'Risk 74/100 · Verdict SUSPICIOUS · Out-of-band verification advised',
        provenance: 'AI ANALYSIS',
        riskScore: 74,
        focusNodeId: 'campaign',
        authState: { spf: 'PASS', dkim: 'NONE', dmarc: 'NONE' },
      },
    ],
    evidence: [
      {
        id: 'bec-1',
        unlockStep: 1,
        nodeId: 'email',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Display Name & Reply-To',
        detail: 'Display "Executive Director" mismatches external cousin domain',
      },
      {
        id: 'bec-2',
        unlockStep: 3,
        nodeId: 'email',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Partial Auth Evasion',
        detail: 'SPF=PASS on attacker domain · DKIM=NONE · DMARC=NONE',
      },
      {
        id: 'bec-3',
        unlockStep: 4,
        nodeId: 'domain',
        provenance: 'THREAT INTELLIGENCE',
        label: 'Cousin Domain Age',
        detail: 'targetcorp-urgent.in registered 4 days prior via privacy registrar',
      },
      {
        id: 'bec-4',
        unlockStep: 5,
        nodeId: 'nlp',
        provenance: 'ML DETECTION',
        label: 'BEC Lexical Model',
        detail: 'Detected "confidential acquisition" + "$148,000 wire today" coercion',
      },
      {
        id: 'bec-5',
        unlockStep: 6,
        nodeId: 'geo',
        provenance: 'THREAT INTELLIGENCE',
        label: 'Geo Anomaly',
        detail: 'SG cloud relay deviates from executive Mumbai corporate baseline',
      },
    ],
    iocs: [
      { ioc: 'targetcorp-urgent.in', type: 'Domain', reputation: 'SUSPICIOUS', tags: ['Lookalike', '4d Old'], unlockStep: 4, nodeId: 'domain' },
      { ioc: '103.251.167.22', type: 'IPv4', reputation: 'SUSPICIOUS', tags: ['Unseen VPS', 'SG'], unlockStep: 2, nodeId: 'ip' },
      { ioc: 'AS138915', type: 'ASN', reputation: 'SUSPICIOUS', tags: ['Non-Corp'], unlockStep: 6, nodeId: 'asn' },
    ],
    mitre: [
      { technique: 'T1656 - Impersonation', tone: 'amber', unlockStep: 5 },
      { technique: 'T1566.004 - Spearphishing Voice/Text BEC', tone: 'amber', unlockStep: 7 },
    ],
  },

  benign: {
    id: 'benign',
    shortLabel: 'Benign',
    caseId: 'C1048',
    subject: 'Verified Zendesk Support Notification',
    sender: 'support@zendesk.com',
    recipient: 'secops@targetcorp.in',
    originIp: '192.161.148.22',
    verdict: 'BENIGN',
    finalRiskScore: 6,
    confidencePct: 98,
    defaultFocusNodeId: 'email',
    nodes: [
      {
        id: 'email',
        label: 'EMAIL',
        sublabel: 'Case #C1048',
        entityType: 'Email Artifact',
        x: 320,
        y: 180,
        radius: 26,
        tone: 'primary',
        unlockStep: 1,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'Standard SaaS ticket update notification with clean MIME structure and zero deceptive cues.',
        attributes: [
          { key: 'From Header', value: 'support@zendesk.com' },
          { key: 'MIME Parts', value: '2 parts · multipart/alt' },
          { key: 'Attachments', value: 'None' },
        ],
        connectedIds: ['ip', 'domain', 'url', 'asn', 'geo'],
      },
      {
        id: 'ip',
        label: 'IP',
        sublabel: '192.161.148.22',
        entityType: 'Originating Relay IP',
        x: 150,
        y: 82,
        radius: 21,
        tone: 'benign',
        unlockStep: 2,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Authorized Zendesk corporate mail outbound relay with clean long-term reputation.',
        attributes: [
          { key: 'IPv4 Address', value: '192.161.148.22' },
          { key: 'Abuse Score', value: '0 / 100' },
          { key: 'PTR Record', value: 'mail.zendesk.com' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'domain',
        label: 'DOM',
        sublabel: 'zendesk.com',
        entityType: 'Verified Domain',
        x: 490,
        y: 82,
        radius: 21,
        tone: 'benign',
        unlockStep: 4,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'Established enterprise domain with valid RSA-2048 DKIM signature and strict DMARC alignment.',
        attributes: [
          { key: 'Domain Age', value: '19 years' },
          { key: 'DMARC Policy', value: 'Pass (p=reject aligned)' },
          { key: 'DKIM Key', value: 'Valid RSA-SHA256' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'url',
        label: 'URL',
        sublabel: '1 link',
        entityType: 'Verified Destination URI',
        x: 140,
        y: 278,
        radius: 21,
        tone: 'benign',
        unlockStep: 5,
        provenance: 'OBSERVED EVIDENCE',
        summary: 'Single direct HTTPS link pointing to tenant Zendesk ticket portal without redirects.',
        attributes: [
          { key: 'Destination', value: 'targetcorp.zendesk.com' },
          { key: 'Redirects', value: '0 redirects' },
          { key: 'LightURLNet', value: '0.02 Benign' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'asn',
        label: 'ASN',
        sublabel: 'AS54004',
        entityType: 'Autonomous System',
        x: 500,
        y: 278,
        radius: 19,
        tone: 'neutral',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'Registered Zendesk Inc. autonomous system operating enterprise mail delivery.',
        attributes: [
          { key: 'ASN', value: 'AS54004' },
          { key: 'Operator', value: 'Zendesk Inc.' },
          { key: 'Allowlist', value: 'Verified SaaS' },
        ],
        connectedIds: ['email'],
      },
      {
        id: 'geo',
        label: 'GEO',
        sublabel: 'US',
        entityType: 'Geolocation Telemetry',
        x: 320,
        y: 306,
        radius: 19,
        tone: 'enriched',
        unlockStep: 6,
        provenance: 'THREAT INTELLIGENCE',
        summary: 'US West Coast SaaS mail infrastructure matching expected Zendesk sender geography.',
        attributes: [
          { key: 'Country', value: 'US (San Francisco)' },
          { key: 'Expected Geo', value: 'US (San Francisco)' },
          { key: 'Baseline Fit', value: '100% Match' },
        ],
        connectedIds: ['email'],
      },
    ],
    edges: [
      { id: 'e-ip', from: 'email', to: 'ip', relation: 'originated_from', unlockStep: 2 },
      { id: 'e-dom', from: 'email', to: 'domain', relation: 'aligned_domain', unlockStep: 4 },
      { id: 'e-url', from: 'email', to: 'url', relation: 'links_to', unlockStep: 5 },
      { id: 'e-asn', from: 'email', to: 'asn', relation: 'routed_via', unlockStep: 6 },
      { id: 'e-geo', from: 'email', to: 'geo', relation: 'geolocated_at', unlockStep: 6 },
    ],
    steps: [
      {
        step: 1,
        time: '16:18:01',
        title: 'Email ingested & MIME verified',
        detail: 'Standard multipart/alternative notification · no attachments',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 4,
        focusNodeId: 'email',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 2,
        time: '16:18:02',
        title: 'Relay IP reputation verified',
        detail: '192.161.148.22 verified as official mail.zendesk.com relay',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 4,
        focusNodeId: 'ip',
        authState: { spf: 'PENDING', dkim: 'PENDING', dmarc: 'PENDING' },
      },
      {
        step: 3,
        time: '16:18:03',
        title: 'Full cryptographic auth pass',
        detail: 'SPF pass, DKIM RSA-SHA256 pass, DMARC alignment pass',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 3,
        focusNodeId: 'email',
        authState: { spf: 'PASS', dkim: 'PASS', dmarc: 'PASS' },
      },
      {
        step: 4,
        time: '16:18:04',
        title: 'Domain & tenant alignment check',
        detail: 'zendesk.com matches established SaaS vendor baseline',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 5,
        focusNodeId: 'domain',
        authState: { spf: 'PASS', dkim: 'PASS', dmarc: 'PASS' },
      },
      {
        step: 5,
        time: '16:18:05',
        title: 'Destination URL inspection',
        detail: 'Single link to targetcorp.zendesk.com · zero redirects',
        provenance: 'OBSERVED EVIDENCE',
        riskScore: 5,
        focusNodeId: 'url',
        authState: { spf: 'PASS', dkim: 'PASS', dmarc: 'PASS' },
      },
      {
        step: 6,
        time: '16:18:06',
        title: 'ASN & GeoIP baseline confirmed',
        detail: 'AS54004 (Zendesk Inc., US) matches expected delivery route',
        provenance: 'THREAT INTELLIGENCE',
        riskScore: 6,
        focusNodeId: 'geo',
        authState: { spf: 'PASS', dkim: 'PASS', dmarc: 'PASS' },
      },
      {
        step: 7,
        time: '16:18:07',
        title: 'Baseline clearance confirmed',
        detail: 'Composite Risk 6/100 · Verdict BENIGN · Safe for delivery',
        provenance: 'ANALYST DECISION',
        riskScore: 6,
        focusNodeId: 'email',
        authState: { spf: 'PASS', dkim: 'PASS', dmarc: 'PASS' },
      },
    ],
    evidence: [
      {
        id: 'ben-1',
        unlockStep: 3,
        nodeId: 'email',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Cryptographic Auth Pass',
        detail: 'SPF=PASS · DKIM=PASS (zendesk.com) · DMARC=PASS (p=reject)',
      },
      {
        id: 'ben-2',
        unlockStep: 2,
        nodeId: 'ip',
        provenance: 'THREAT INTELLIGENCE',
        label: 'Relay Reputation',
        detail: '192.161.148.22 · Official Zendesk outbound relay · 0/100 abuse score',
      },
      {
        id: 'ben-3',
        unlockStep: 5,
        nodeId: 'url',
        provenance: 'OBSERVED EVIDENCE',
        label: 'Ticket Portal Link',
        detail: 'https://targetcorp.zendesk.com/agent/tickets/99142 · clean TLS',
      },
      {
        id: 'ben-4',
        unlockStep: 7,
        nodeId: 'email',
        provenance: 'ANALYST DECISION',
        label: 'Disposition Clearance',
        detail: 'Zero anomalous indicators; cleared with 98% confidence',
      },
    ],
    iocs: [
      { ioc: '192.161.148.22', type: 'IPv4', reputation: 'BENIGN', tags: ['Verified SaaS'], unlockStep: 2, nodeId: 'ip' },
      { ioc: 'zendesk.com', type: 'Domain', reputation: 'BENIGN', tags: ['DMARC Aligned'], unlockStep: 4, nodeId: 'domain' },
    ],
    mitre: [],
  },
};
