import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  Edit3,
  FileDown,
  GitBranch,
  GitCommitHorizontal,
  LayoutGrid,
  Maximize2,
  Monitor,
  Network,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { exportInfographicAsPdf, exportInfographicAsPng } from '../../lib/infographicExport';
import { useLanguage } from '../../context/LanguageContext';
import type {
  InfographicFormat,
  InfographicItem,
  MeetingInfographic,
  MeetingSummary,
} from '../../types/campus';

const FORMAT_OPTIONS: Array<{
  id: InfographicFormat;
  labelKey: 'fmtMindMap' | 'fmtKeyPoints' | 'fmtFlow' | 'fmtTimeline' | 'fmtDecisionTree' | 'fmtStats';
  descKey: 'fmtMindMapDesc' | 'fmtKeyPointsDesc' | 'fmtFlowDesc' | 'fmtTimelineDesc' | 'fmtDecisionTreeDesc' | 'fmtStatsDesc';
  icon: React.ReactNode;
}> = [
  { id: 'mind_map', labelKey: 'fmtMindMap', descKey: 'fmtMindMapDesc', icon: <Network className="h-3.5 w-3.5" /> },
  { id: 'key_points', labelKey: 'fmtKeyPoints', descKey: 'fmtKeyPointsDesc', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { id: 'flow_diagram', labelKey: 'fmtFlow', descKey: 'fmtFlowDesc', icon: <Workflow className="h-3.5 w-3.5" /> },
  { id: 'timeline', labelKey: 'fmtTimeline', descKey: 'fmtTimelineDesc', icon: <GitCommitHorizontal className="h-3.5 w-3.5" /> },
  { id: 'decision_tree', labelKey: 'fmtDecisionTree', descKey: 'fmtDecisionTreeDesc', icon: <GitBranch className="h-3.5 w-3.5" /> },
  { id: 'stats', labelKey: 'fmtStats', descKey: 'fmtStatsDesc', icon: <BarChart3 className="h-3.5 w-3.5" /> },
];

const ACCENT_PALETTE = ['#9B7BFF', '#45B8FF', '#43E6D1', '#FFBD69', '#FF718A', '#7DA2FF'];

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 2)}…` : `${last}…`;
  }
  return lines;
}

function buildFallbackFromSummary(
  format: InfographicFormat,
  meetingTitle: string,
  summary: MeetingSummary,
): MeetingInfographic {
  let items: InfographicItem[] = [];
  if (format === 'decision_tree') {
    const decItems = summary.decisions.slice(0, 3).map((d) => ({
      label: d.slice(0, 42),
      detail: d,
      tag: 'Decided',
      children: [],
    }));
    const qItems = summary.importantQuestions.slice(0, 2).map((q) => ({
      label: q.slice(0, 42),
      detail: q,
      tag: 'Open Question',
      children: summary.followUpRecommendations.slice(0, 1),
    }));
    items = [...decItems, ...qItems].slice(0, 5);
  } else if (format === 'timeline' || format === 'flow_diagram') {
    items = summary.actionItems.slice(0, 6).map((a, idx) => ({
      label: a.task.slice(0, 42),
      detail: a.pic !== 'Not specified' ? `PIC: ${a.pic}` : a.task,
      tag: a.deadline !== 'Not specified' ? a.deadline : `Step ${idx + 1}`,
      children: a.pic !== 'Not specified' ? [`PIC: ${a.pic}`] : [],
    }));
  } else {
    items = summary.importantTopics.slice(0, 6).map((t, idx) => ({
      label: t.topic,
      detail: t.detail,
      tag: `Topic ${idx + 1}`,
      children: summary.keyPoints.slice(idx, idx + 2),
    }));
  }

  if (items.length === 0) {
    items = summary.keyPoints.slice(0, 6).map((kp, idx) => ({
      label: kp.slice(0, 44),
      detail: kp,
      tag: `Point ${idx + 1}`,
      children: [],
    }));
  }

  return {
    format,
    title: meetingTitle,
    subtitle: summary.executiveSummary.slice(0, 120),
    centerLabel: meetingTitle.slice(0, 28),
    items,
    stats: (summary.numericalHighlights || []).map((n) => ({
      label: n.label,
      value: n.value,
      unit: n.unit,
    })),
  };
}

function CosmicBackdrop({ width, height, title, subtitle, badge }: {
  width: number;
  height: number;
  title: string;
  subtitle: string;
  badge: string;
}) {
  const titleLines = wrapLines(title, 58, 1);
  const subLines = wrapLines(subtitle, 96, 2);
  return (
    <g>
      <defs>
        <linearGradient id="orb-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B1020" />
          <stop offset="55%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#14132D" />
        </linearGradient>
        <radialGradient id="nebula-purple" cx="18%" cy="18%" r="48%">
          <stop offset="0%" stopColor="#9B7BFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#9B7BFF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nebula-cyan" cx="84%" cy="82%" r="45%">
          <stop offset="0%" stopColor="#43E6D1" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#43E6D1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nebula-blue" cx="76%" cy="14%" r="36%">
          <stop offset="0%" stopColor="#45B8FF" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#45B8FF" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width={width} height={height} fill="url(#orb-bg)" />
      <rect x="0" y="0" width={width} height={height} fill="url(#nebula-purple)" />
      <rect x="0" y="0" width={width} height={height} fill="url(#nebula-cyan)" />
      <rect x="0" y="0" width={width} height={height} fill="url(#nebula-blue)" />

      {/* Subtle orbital curves */}
      <ellipse cx={width * 0.5} cy={height * 0.55} rx={540} ry={255} fill="none" stroke="#293550" strokeWidth="1" strokeDasharray="4 6" opacity="0.55" />
      <ellipse cx={width * 0.5} cy={height * 0.55} rx={380} ry={175} fill="none" stroke="#9B7BFF" strokeWidth="0.9" opacity="0.18" />

      {/* Subtle constellation points */}
      <circle cx="90" cy="110" r="1.6" fill="#F1F4FF" opacity="0.45" />
      <circle cx="1115" cy="96" r="1.8" fill="#43E6D1" opacity="0.5" />
      <circle cx="1040" cy="142" r="1.2" fill="#F1F4FF" opacity="0.35" />
      <circle cx="145" cy="645" r="1.4" fill="#45B8FF" opacity="0.45" />
      <circle cx="1085" cy="625" r="1.7" fill="#FFBD69" opacity="0.45" />
      <circle cx="58" cy="390" r="1.2" fill="#9B7BFF" opacity="0.45" />

      {/* Outer frame */}
      <rect x="20" y="20" width={width - 40} height={height - 40} rx="22" fill="none" stroke="#293550" strokeWidth="1.2" opacity="0.85" />

      {/* Header */}
      <g>
        <rect x="52" y="46" width="168" height="24" rx="12" fill="#19243C" stroke="#9B7BFF" strokeOpacity="0.45" />
        <circle cx="67" cy="58" r="3.5" fill="#9B7BFF" />
        <text x="79" y="62" fill="#D5C8FF" fontSize="11" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif" letterSpacing="0.8">
          {badge.toUpperCase()}
        </text>
        <text x={width - 52} y="62" textAnchor="end" fill="#7F8BA8" fontSize="11" fontWeight="600" fontFamily="system-ui, -apple-system, sans-serif">
          ORBYTE AI MEETING INTELLIGENCE
        </text>

        <text x="52" y="102" fill="#F1F4FF" fontSize="27" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">
          {titleLines[0] || 'Meeting Infographic'}
        </text>
        {subLines.map((line, i) => (
          <text
            key={i}
            x="52"
            y={126 + i * 17}
            fill="#AAB6D1"
            fontSize="13"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {line}
          </text>
        ))}
        <line x1="52" y1="158" x2={width - 52} y2="158" stroke="#293550" strokeWidth="1" />
      </g>

      {/* Footer */}
      <text x="52" y={height - 34} fill="#7F8BA8" fontSize="10.5" fontFamily="system-ui, -apple-system, sans-serif">
        Generated from verified transcript summary · Never includes fabricated decisions or deadlines
      </text>
      <text x={width - 52} y={height - 34} textAnchor="end" fill="#9B7BFF" fontSize="10.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
        orbyte.orbit
      </text>
    </g>
  );
}

function renderMindMap(data: MeetingInfographic) {
  const cx = 600;
  const cy = 415;
  const items = data.items.slice(0, 6);
  const count = Math.max(1, items.length);
  const rx = 365;
  const ry = 175;
  const centerLines = wrapLines(data.centerLabel || data.title, 18, 3);

  return (
    <g>
      {/* Orbital connectors */}
      {items.map((item, idx) => {
        const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
        const nx = cx + Math.cos(angle) * rx;
        const ny = cy + Math.sin(angle) * ry;
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const mx = (cx + nx) / 2;
        const my = (cy + ny) / 2 - (idx % 2 === 0 ? 18 : -18);
        return (
          <path
            key={`line-${idx}`}
            d={`M ${cx} ${cy} Q ${mx} ${my} ${nx} ${ny}`}
            fill="none"
            stroke={accent}
            strokeWidth="2.2"
            strokeOpacity="0.65"
          />
        );
      })}

      {/* Center node */}
      <circle cx={cx} cy={cy} r="94" fill="#19243C" stroke="#9B7BFF" strokeWidth="2.5" />
      <circle cx={cx} cy={cy} r="106" fill="none" stroke="#43E6D1" strokeWidth="1" strokeDasharray="3 5" opacity="0.55" />
      {centerLines.map((line, i) => (
        <text
          key={i}
          x={cx}
          y={cy - ((centerLines.length - 1) * 9) + i * 19}
          textAnchor="middle"
          fill="#F1F4FF"
          fontSize="15"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {line}
        </text>
      ))}

      {/* Branch cards */}
      {items.map((item, idx) => {
        const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
        const nx = cx + Math.cos(angle) * rx;
        const ny = cy + Math.sin(angle) * ry;
        const w = 236;
        const h = item.children && item.children.length > 0 ? 120 : 94;
        const x = Math.min(Math.max(nx - w / 2, 40), 1160 - w);
        const y = Math.min(Math.max(ny - h / 2, 174), 662 - h);
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const titleLines = wrapLines(item.label, 24, 2);
        const detailLines = wrapLines(item.detail, 30, 2);

        return (
          <g key={`node-${idx}`}>
            <rect x={x} y={y} width={w} height={h} rx="16" fill="#131B30" stroke={accent} strokeOpacity="0.65" strokeWidth="1.4" />
            <circle cx={x + 18} cy={y + 20} r="5" fill={accent} />
            <text x={x + 30} y={y + 24} fill={accent} fontSize="10" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {(item.tag || `Branch ${idx + 1}`).slice(0, 20).toUpperCase()}
            </text>
            {titleLines.map((line, i) => (
              <text key={i} x={x + 14} y={y + 44 + i * 16} fill="#F1F4FF" fontSize="13.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
            {(item.children && item.children.length > 0 ? item.children.slice(0, 2) : detailLines).map((line, i) => (
              <text
                key={i}
                x={x + 14}
                y={y + 44 + titleLines.length * 16 + 10 + i * 15}
                fill="#AAB6D1"
                fontSize="11"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {item.children && item.children.length > 0 ? `• ${wrapLines(line, 28, 1)[0] || ''}` : line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

function renderKeyPoints(data: MeetingInfographic) {
  const items = data.items.slice(0, 6);
  const cols = items.length <= 4 ? 2 : 3;
  const rows = Math.ceil(Math.max(1, items.length) / cols);
  const gap = 24;
  const startX = 52;
  const startY = 188;
  const cardW = Math.floor((1096 - gap * (cols - 1)) / cols);
  const cardH = rows === 1 ? 260 : 212;

  return (
    <g>
      {items.map((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = startX + col * (cardW + gap);
        const y = startY + row * (cardH + 22);
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const titleLines = wrapLines(item.label, cols === 3 ? 28 : 42, 2);
        const detailLines = wrapLines(item.detail, cols === 3 ? 38 : 60, 4);

        return (
          <g key={`kp-${idx}`}>
            <rect x={x} y={y} width={cardW} height={cardH} rx="18" fill="#131B30" stroke="#293550" strokeWidth="1.2" />
            <rect x={x} y={y} width={cardW} height="5" rx="3" fill={accent} />
            <text x={x + 22} y={y + 34} fill={accent} fontSize="11" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {String(idx + 1).padStart(2, '0')} · {(item.tag || 'KEY POINT').slice(0, 22).toUpperCase()}
            </text>
            {titleLines.map((line, i) => (
              <text key={i} x={x + 22} y={y + 62 + i * 21} fill="#F1F4FF" fontSize="16.5" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
            {detailLines.map((line, i) => (
              <text key={i} x={x + 22} y={y + 72 + titleLines.length * 21 + i * 18} fill="#AAB6D1" fontSize="12.5" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

function renderFlowDiagram(data: MeetingInfographic) {
  const items = data.items.slice(0, 6);
  const count = Math.max(1, items.length);
  const gap = 22;
  const totalW = 1096;
  const cardW = Math.floor((totalW - gap * (count - 1)) / count);
  const y = 265;
  const cardH = 265;

  return (
    <g>
      <line x1="72" y1={y - 42} x2="1128" y2={y - 42} stroke="#293550" strokeWidth="2.5" />
      {items.map((item, idx) => {
        const x = 52 + idx * (cardW + gap);
        const cx = x + cardW / 2;
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const titleLines = wrapLines(item.label, Math.max(14, Math.floor(cardW / 9.2)), 3);
        const detailLines = wrapLines(item.detail, Math.max(16, Math.floor(cardW / 7.5)), 5);

        return (
          <g key={`flow-${idx}`}>
            {idx < count - 1 ? (
              <path
                d={`M ${x + cardW + 2} ${y + cardH / 2} L ${x + cardW + gap - 4} ${y + cardH / 2}`}
                stroke={accent}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            ) : null}
            <circle cx={cx} cy={y - 42} r="18" fill="#19243C" stroke={accent} strokeWidth="2.5" />
            <text x={cx} y={y - 37} textAnchor="middle" fill="#F1F4FF" fontSize="13" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">
              {idx + 1}
            </text>
            <line x1={cx} y1={y - 24} x2={cx} y2={y} stroke={accent} strokeWidth="1.5" strokeDasharray="3 3" />

            <rect x={x} y={y} width={cardW} height={cardH} rx="16" fill="#131B30" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" />
            <text x={x + 14} y={y + 26} fill={accent} fontSize="10" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {(item.tag || `STAGE ${idx + 1}`).slice(0, 18).toUpperCase()}
            </text>
            {titleLines.map((line, i) => (
              <text key={i} x={x + 14} y={y + 52 + i * 18} fill="#F1F4FF" fontSize="14" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
            {detailLines.map((line, i) => (
              <text key={i} x={x + 14} y={y + 62 + titleLines.length * 18 + i * 16} fill="#AAB6D1" fontSize="11.5" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

function renderTimeline(data: MeetingInfographic) {
  const items = data.items.slice(0, 6);
  const count = Math.max(1, items.length);
  const lineY = 412;
  const startX = 115;
  const endX = 1085;
  const step = count > 1 ? (endX - startX) / (count - 1) : 0;

  return (
    <g>
      <line x1={70} y1={lineY} x2={1130} y2={lineY} stroke="#45B8FF" strokeWidth="3" strokeOpacity="0.5" />
      <circle cx={1130} cy={lineY} r="4.5" fill="#43E6D1" />

      {items.map((item, idx) => {
        const cx = count === 1 ? 600 : startX + idx * step;
        const isTop = idx % 2 === 0;
        const cardW = count <= 4 ? 228 : 196;
        const cardH = 152;
        const cardX = Math.min(Math.max(cx - cardW / 2, 42), 1158 - cardW);
        const cardY = isTop ? lineY - 40 - cardH : lineY + 40;
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const titleLines = wrapLines(item.label, count <= 4 ? 24 : 20, 2);
        const detailLines = wrapLines(item.detail, count <= 4 ? 28 : 24, 3);

        return (
          <g key={`tl-${idx}`}>
            <line x1={cx} y1={lineY} x2={cx} y2={isTop ? cardY + cardH : cardY} stroke={accent} strokeWidth="1.6" strokeDasharray="3 3" />
            <circle cx={cx} cy={lineY} r="10" fill="#0B1020" stroke={accent} strokeWidth="3" />
            <circle cx={cx} cy={lineY} r="3.5" fill={accent} />

            <rect x={cardX} y={cardY} width={cardW} height={cardH} rx="14" fill="#131B30" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" />
            <text x={cardX + 14} y={cardY + 24} fill={accent} fontSize="10.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {(item.tag || `PHASE ${idx + 1}`).slice(0, 22).toUpperCase()}
            </text>
            {titleLines.map((line, i) => (
              <text key={i} x={cardX + 14} y={cardY + 48 + i * 17} fill="#F1F4FF" fontSize="13.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
            {detailLines.map((line, i) => (
              <text key={i} x={cardX + 14} y={cardY + 56 + titleLines.length * 17 + i * 15} fill="#AAB6D1" fontSize="11.2" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

function renderDecisionTree(data: MeetingInfographic) {
  const items = data.items.slice(0, 4);
  const startY = 192;
  const rowGap = items.length <= 2 ? 170 : items.length === 3 ? 150 : 114;

  return (
    <g>
      <rect x="52" y="370" width="160" height="72" rx="16" fill="#19243C" stroke="#9B7BFF" strokeWidth="2" />
      <text x="132" y="401" textAnchor="middle" fill="#D5C8FF" fontSize="10" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
        MEETING ROOT
      </text>
      <text x="132" y="421" textAnchor="middle" fill="#F1F4FF" fontSize="13" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">
        {wrapLines(data.centerLabel || data.title, 18, 1)[0]}
      </text>

      {items.map((item, idx) => {
        const y = startY + idx * rowGap;
        const h = items.length <= 3 ? 116 : 96;
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        const midY = y + h / 2;
        const hasChildren = item.children && item.children.length > 0;

        return (
          <g key={`dt-${idx}`}>
            <path
              d={`M 212 406 C 252 406, 252 ${midY}, 296 ${midY}`}
              fill="none"
              stroke={accent}
              strokeWidth="2"
              strokeOpacity="0.65"
            />
            <rect x="296" y={y} width="415" height={h} rx="14" fill="#131B30" stroke={accent} strokeOpacity="0.65" strokeWidth="1.2" />
            <text x="314" y={y + 24} fill={accent} fontSize="10" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {(item.tag || 'DECISION').slice(0, 22).toUpperCase()}
            </text>
            {wrapLines(item.label, 42, 1).map((line, i) => (
              <text key={i} x="314" y={y + 46} fill="#F1F4FF" fontSize="14.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
            {wrapLines(item.detail, 54, 2).map((line, i) => (
              <text key={i} x="314" y={y + 66 + i * 16} fill="#AAB6D1" fontSize="11.5" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}

            {hasChildren ? (
              item.children.slice(0, 2).map((child, cIdx) => {
                const cy = item.children.length === 1 ? y + h / 2 - 22 : y + 10 + cIdx * 48;
                return (
                  <g key={`child-${idx}-${cIdx}`}>
                    <path
                      d={`M 711 ${midY} C 742 ${midY}, 742 ${cy + 20}, 772 ${cy + 20}`}
                      fill="none"
                      stroke={accent}
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                    <rect x="772" y={cy} width="374" height="40" rx="10" fill="#19243C" stroke="#293550" strokeWidth="1" />
                    <text x="788" y={cy + 24} fill="#F1F4FF" fontSize="11.8" fontWeight="600" fontFamily="system-ui, -apple-system, sans-serif">
                      {wrapLines(child, 46, 1)[0]}
                    </text>
                  </g>
                );
              })
            ) : (
              <g>
                <line x1="711" y1={midY} x2="772" y2={midY} stroke={accent} strokeWidth="1.5" strokeDasharray="3 3" />
                <rect x="772" y={midY - 22} width="374" height="44" rx="10" fill="#19243C" stroke="#293550" strokeWidth="1" />
                <text x="788" y={midY + 4} fill="#AAB6D1" fontSize="11.5" fontFamily="system-ui, -apple-system, sans-serif">
                  Recorded directly from transcript — no sub-branches
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function renderStats(data: MeetingInfographic, summary?: MeetingSummary) {
  const realStats = (data.stats || []).filter((s) => Number.isFinite(s.value));
  const fallbackCounts = summary
    ? [
        { label: 'Topics Discussed', value: summary.importantTopics.length, unit: 'topics' },
        { label: 'Decisions Made', value: summary.decisions.length, unit: 'items' },
        { label: 'Action Items', value: summary.actionItems.length, unit: 'tasks' },
        { label: 'Open Questions', value: summary.importantQuestions.length, unit: 'items' },
      ]
    : [];
  const usingFallback = realStats.length === 0;
  const chartStats = (usingFallback ? fallbackCounts : realStats).slice(0, 6);
  const maxVal = Math.max(1, ...chartStats.map((s) => Math.abs(s.value)));

  return (
    <g>
      <text x="52" y="190" fill={usingFallback ? '#FFBD69' : '#43E6D1'} fontSize="11.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
        {usingFallback
          ? 'NO EXPLICIT QUANTITATIVE METRICS IN TRANSCRIPT — SHOWING VERIFIED SUMMARY STRUCTURE COUNTS'
          : 'VERIFIED NUMERICAL FIGURES EXTRACTED FROM MEETING TRANSCRIPT'}
      </text>

      {/* Bar Chart Card */}
      <rect x="52" y="210" width="668" height="432" rx="18" fill="#131B30" stroke="#293550" strokeWidth="1.2" />
      {chartStats.map((stat, idx) => {
        const y = 248 + idx * 62;
        const barW = Math.max(20, Math.round((Math.abs(stat.value) / maxVal) * 440));
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        return (
          <g key={`st-${idx}`}>
            <text x="78" y={y} fill="#F1F4FF" fontSize="13" fontWeight="600" fontFamily="system-ui, -apple-system, sans-serif">
              {wrapLines(stat.label, 36, 1)[0]}
            </text>
            <rect x="78" y={y + 10} width="540" height="22" rx="11" fill="#19243C" />
            <rect x="78" y={y + 10} width={barW} height="22" rx="11" fill={accent} />
            <text x="692" y={y + 26} textAnchor="end" fill="#F1F4FF" fontSize="14" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">
              {stat.value} {stat.unit}
            </text>
          </g>
        );
      })}

      {/* Context Notes */}
      <rect x="748" y="210" width="400" height="432" rx="18" fill="#131B30" stroke="#293550" strokeWidth="1.2" />
      <text x="774" y="246" fill="#9B7BFF" fontSize="11" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
        CONTEXT &amp; HIGHLIGHTS
      </text>
      {data.items.slice(0, 4).map((item, idx) => {
        const y = 268 + idx * 88;
        const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
        return (
          <g key={`note-${idx}`}>
            <circle cx="782" cy={y + 14} r="4.5" fill={accent} />
            <text x="796" y={y + 18} fill="#F1F4FF" fontSize="13.5" fontWeight="700" fontFamily="system-ui, -apple-system, sans-serif">
              {wrapLines(item.label, 34, 1)[0]}
            </text>
            {wrapLines(item.detail, 42, 2).map((line, i) => (
              <text key={i} x="796" y={y + 38 + i * 16} fill="#AAB6D1" fontSize="11.5" fontFamily="system-ui, -apple-system, sans-serif">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

export interface InfographicCanvasProps {
  meetingTitle: string;
  summary?: MeetingSummary;
  infographic?: MeetingInfographic;
  aiConfigured: boolean;
  canEdit: boolean;
  generating: boolean;
  onGenerate: (format: InfographicFormat) => Promise<void>;
  onSave: (next: MeetingInfographic) => Promise<void>;
}

export function InfographicCanvas({
  meetingTitle,
  summary,
  infographic,
  aiConfigured,
  canEdit,
  generating,
  onGenerate,
  onSave,
}: InfographicCanvasProps) {
  const { dict, fmt, language } = useLanguage();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeFormat, setActiveFormat] = useState<InfographicFormat>(infographic?.format || 'mind_map');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MeetingInfographic | null>(null);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'canvas' | 'reader'>('canvas');
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const isId = language === 'id';

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenOpen]);

  const displayed = useMemo<MeetingInfographic | null>(() => {
    if (editing && draft) return draft;
    if (infographic && infographic.format === activeFormat) return infographic;
    if (summary) return buildFallbackFromSummary(activeFormat, meetingTitle, summary);
    return infographic || null;
  }, [activeFormat, draft, editing, infographic, meetingTitle, summary]);

  const isPreviewFallback = Boolean(
    summary && (!infographic || infographic.format !== activeFormat) && !editing,
  );

  const handleExport = async (kind: 'png' | 'pdf') => {
    if (!displayed) return;
    if (viewMode === 'reader' || !svgRef.current) {
      setLocalError(
        isId
          ? 'Beralih ke tampilan Kanvas SVG untuk mengekspor PNG atau PDF.'
          : 'Switch to SVG Canvas view to export PNG or PDF.',
      );
      return;
    }
    setLocalError(null);
    setExporting(kind);
    try {
      if (kind === 'png') {
        await exportInfographicAsPng(svgRef.current, `${displayed.title}-${displayed.format}`);
      } else {
        await exportInfographicAsPdf(svgRef.current, `${displayed.title}-${displayed.format}`);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : `Failed to export ${kind.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  const handleStartEdit = () => {
    if (!displayed) return;
    setDraft(JSON.parse(JSON.stringify(displayed)) as MeetingInfographic);
    setEditing(true);
    setLocalError(null);
  };

  const handleSaveEdit = async () => {
    if (!draft) return;
    setSaving(true);
    setLocalError(null);
    try {
      await onSave({ ...draft, format: activeFormat });
      setEditing(false);
      setDraft(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to save infographic changes.');
    } finally {
      setSaving(false);
    }
  };

  if (!summary && !infographic) {
    return (
      <div className="w-full max-w-full min-w-0 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/80 dark:border-[#293550] dark:bg-[#131b30]/85 p-6 sm:p-10 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#9b7bff]/15 text-[#7a5cf0] dark:text-[#b69cff]">
          <Sparkles className="h-6 w-6" />
        </div>
        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
          {dict.infographic.generateFirstTitle}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
          {dict.infographic.generateFirstDesc}
        </p>
      </div>
    );
  }

  const matchedFmt = FORMAT_OPTIONS.find((f) => f.id === activeFormat);
  const badgeLabel = matchedFmt ? dict.infographic[matchedFmt.labelKey] : 'Infographic';

  return (
    <div className="w-full max-w-full min-w-0 space-y-4">
      {/* Toolbar */}
      <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/88 dark:border-[#293550] dark:bg-[#131b30]/92 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {dict.infographic.studioTitle}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {isPreviewFallback ? dict.infographic.previewHint : dict.infographic.savedHint}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {canEdit && !editing ? (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void onGenerate(activeFormat)}
                  disabled={generating || !aiConfigured || !summary}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                  {generating
                    ? dict.infographic.generating
                    : infographic?.format === activeFormat
                      ? dict.infographic.regenerateAi
                      : dict.infographic.generateAi}
                </Button>
                <Button variant="outline" size="sm" onClick={handleStartEdit} disabled={!displayed}>
                  <Edit3 className="h-3.5 w-3.5" />
                  {dict.common.edit}
                </Button>
              </>
            ) : null}
            {editing ? (
              <>
                <Button variant="primary" size="sm" onClick={() => void handleSaveEdit()} disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? dict.common.saving : dict.common.save}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditing(false);
                    setDraft(null);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  {dict.common.cancel}
                </Button>
              </>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleExport('png')}
              disabled={!displayed || exporting !== null}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'png' ? dict.infographic.exporting : dict.infographic.exportPng}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExport('pdf')}
              disabled={!displayed || exporting !== null}
            >
              <FileDown className="h-3.5 w-3.5" />
              {exporting === 'pdf' ? dict.infographic.exporting : dict.infographic.exportPdf}
            </Button>
            {displayed ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode((v) => (v === 'canvas' ? 'reader' : 'canvas'))}
                  title={isId ? 'Ganti tampilan kanvas / pembaca kartu' : 'Switch canvas / card reader view'}
                >
                  {viewMode === 'canvas' ? (
                    <>
                      <Smartphone className="h-3.5 w-3.5" />
                      {isId ? 'Mode Kartu' : 'Card Reader'}
                    </>
                  ) : (
                    <>
                      <Monitor className="h-3.5 w-3.5" />
                      {isId ? 'Kanvas SVG' : 'SVG Canvas'}
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFullscreenOpen(true)}
                  title={isId ? 'Lihat layar penuh' : 'Open fullscreen preview'}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{isId ? 'Layar Penuh' : 'Fullscreen'}</span>
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {/* Format Picker */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {FORMAT_OPTIONS.map((formatOpt) => {
            const active = activeFormat === formatOpt.id;
            return (
              <button
                key={formatOpt.id}
                type="button"
                onClick={() => {
                  setActiveFormat(formatOpt.id);
                  if (editing && draft) {
                    setDraft({ ...draft, format: formatOpt.id });
                  }
                }}
                className={`flex flex-col items-start gap-0.5 rounded-[12px] border px-3 py-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#9b7bff] bg-[#9b7bff]/14 text-[var(--text-primary)] shadow-[0_0_16px_-8px_rgba(155,123,255,0.6)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 dark:border-[#293550] dark:bg-[#19243c]/60 text-[var(--text-secondary)] hover:border-[#9b7bff]/50'
                }`}
              >
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${active ? 'text-[#6c4ae6] dark:text-[#d7c9ff]' : ''}`}>
                  {formatOpt.icon}
                  {dict.infographic[formatOpt.labelKey]}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">{dict.infographic[formatOpt.descKey]}</span>
              </button>
            );
          })}
        </div>

        {localError ? (
          <div className="rounded-[10px] border border-[#ff718a]/40 bg-[#ff718a]/12 px-3 py-2 text-xs text-[#ff718a]">
            {localError}
          </div>
        ) : null}
      </div>

      {/* Live Canvas Preview or Mobile Card Reader */}
      {displayed ? (
        viewMode === 'reader' ? (
          <div className="w-full max-w-full min-w-0 rounded-[20px] border border-[#293550] bg-gradient-to-br from-[#0e152b] via-[#121936] to-[#1b153a] p-4 sm:p-6 text-[#f1f4ff] shadow-[0_24px_56px_-24px_rgba(6,10,24,0.8)] space-y-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center rounded-md border border-[#9b7bff]/45 bg-[#9b7bff]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#d9ceff]">
                {badgeLabel}
              </span>
              <h4 className="font-display text-lg sm:text-xl font-bold text-white break-words">
                {displayed.title}
              </h4>
              {displayed.subtitle ? (
                <p className="text-xs text-[#b7c1dd] break-words">{displayed.subtitle}</p>
              ) : null}
              {displayed.centerLabel ? (
                <p className="text-[11px] font-semibold text-[#43e6d1]">
                  {isId ? 'Fokus Utama:' : 'Core Focus:'} {displayed.centerLabel}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {displayed.items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-[14px] border border-white/12 bg-white/[0.05] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ffbd69]">
                      {String(idx + 1).padStart(2, '0')} · {item.tag || (isId ? 'Poin' : 'Point')}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white break-words">{item.label}</div>
                  {item.detail ? (
                    <p className="text-xs leading-relaxed text-[#c6cfe6] break-words">{item.detail}</p>
                  ) : null}
                  {item.children && item.children.length > 0 ? (
                    <ul className="mt-1 space-y-1 list-disc pl-4 text-[11px] text-[#9eb0d8] break-words">
                      {item.children.map((ch, cIdx) => (
                        <li key={cIdx}>{ch}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-full min-w-0 space-y-1.5">
            <div className="w-full max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-[20px] border border-[#293550] bg-[#0B1020] p-2 shadow-[0_24px_56px_-24px_rgba(6,10,24,0.8)]">
              <svg
                ref={svgRef}
                viewBox="0 0 1200 720"
                className="w-full min-w-[720px] h-auto block rounded-[14px]"
                role="img"
                aria-label={`${badgeLabel} infographic for ${displayed.title}`}
              >
                <CosmicBackdrop
                  width={1200}
                  height={720}
                  title={displayed.title}
                  subtitle={displayed.subtitle}
                  badge={badgeLabel}
                />
                {activeFormat === 'mind_map' ? renderMindMap(displayed) : null}
                {activeFormat === 'key_points' ? renderKeyPoints(displayed) : null}
                {activeFormat === 'flow_diagram' ? renderFlowDiagram(displayed) : null}
                {activeFormat === 'timeline' ? renderTimeline(displayed) : null}
                {activeFormat === 'decision_tree' ? renderDecisionTree(displayed) : null}
                {activeFormat === 'stats' ? renderStats(displayed, summary) : null}
              </svg>
            </div>
            <p className="sm:hidden text-center text-[11px] text-[var(--text-muted)]">
              {isId
                ? '← Geser untuk melihat seluruh kanvas, atau pakai Mode Kartu →'
                : '← Swipe to view full canvas, or switch to Card Reader →'}
            </p>
          </div>
        )
      ) : null}

      {/* Fullscreen SVG Preview Modal */}
      {fullscreenOpen && displayed ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={displayed.title}
          className="fixed inset-0 z-[100] flex flex-col bg-[#050814]/95 p-3 sm:p-6"
          onClick={() => setFullscreenOpen(false)}
        >
          <div className="mx-auto mb-3 flex w-full max-w-6xl items-center justify-between gap-3 text-white">
            <div className="min-w-0">
              <div className="truncate font-display text-sm sm:text-base font-bold">{displayed.title}</div>
              <div className="text-[11px] text-[#a5b4d6]">{badgeLabel}</div>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenOpen(false)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              aria-label={isId ? 'Tutup layar penuh' : 'Close fullscreen'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <svg
              viewBox="0 0 1200 720"
              className="w-full min-w-[680px] max-h-[82vh] h-auto block rounded-[16px] border border-[#293550] shadow-2xl"
              role="img"
              aria-label={`${badgeLabel} fullscreen infographic for ${displayed.title}`}
            >
              <CosmicBackdrop
                width={1200}
                height={720}
                title={displayed.title}
                subtitle={displayed.subtitle}
                badge={badgeLabel}
              />
              {activeFormat === 'mind_map' ? renderMindMap(displayed) : null}
              {activeFormat === 'key_points' ? renderKeyPoints(displayed) : null}
              {activeFormat === 'flow_diagram' ? renderFlowDiagram(displayed) : null}
              {activeFormat === 'timeline' ? renderTimeline(displayed) : null}
              {activeFormat === 'decision_tree' ? renderDecisionTree(displayed) : null}
              {activeFormat === 'stats' ? renderStats(displayed, summary) : null}
            </svg>
          </div>
        </div>
      ) : null}

      {/* Inline Editor */}
      {editing && draft ? (
        <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/92 dark:border-[#293550] dark:bg-[#131b30]/95 p-3.5 sm:p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{dict.infographic.headline}</span>
              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{dict.infographic.centerLabel}</span>
              <input
                value={draft.centerLabel}
                onChange={(e) => setDraft({ ...draft, centerLabel: e.target.value })}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{dict.infographic.subtitle}</span>
              <input
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {fmt(dict.infographic.diagramItems, { count: draft.items.length })}
              </span>
              {draft.items.length < 6 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      items: [
                        ...draft.items,
                        { label: 'New Point', detail: 'Describe verified meeting insight.', tag: 'Note', children: [] },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {dict.infographic.addItem}
                </Button>
              ) : null}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {draft.items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 dark:border-[#293550] dark:bg-[#19243c]/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={item.tag}
                      onChange={(e) => {
                        const next = [...draft.items];
                        next[idx] = { ...next[idx], tag: e.target.value };
                        setDraft({ ...draft, items: next });
                      }}
                      placeholder={dict.infographic.tagPlaceholder}
                      className="w-32 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) })}
                      className="rounded-md p-1 text-[var(--text-muted)] hover:text-[#ff718a] cursor-pointer"
                      aria-label={dict.common.delete}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input
                    value={item.label}
                    onChange={(e) => {
                      const next = [...draft.items];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setDraft({ ...draft, items: next });
                    }}
                    placeholder={dict.infographic.titlePlaceholder}
                    className="w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                  />
                  <textarea
                    rows={2}
                    value={item.detail}
                    onChange={(e) => {
                      const next = [...draft.items];
                      next[idx] = { ...next[idx], detail: e.target.value };
                      setDraft({ ...draft, items: next });
                    }}
                    placeholder={dict.infographic.detailPlaceholder}
                    className="w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
