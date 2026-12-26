import { Flame, Shield, Sparkles, Swords, EyeOff, AlertTriangle } from 'lucide-react';
import { formatQuizModePt } from '@/core/labels';
import type { BattleState } from '@/types/game';
import type { RegionDefinition } from '@/types/content';

interface VectorArenaProps {
  region: RegionDefinition;
  battle: BattleState;
}

function ArenaBackdropSvg({ theme, act, isTower }: { theme: string; act: 1 | 2 | 3; isTower: boolean }) {
  const strokeMain = act === 1 ? 'var(--text-accent)' : act === 2 ? 'var(--text-info)' : 'var(--text-warning)';

  return (
    <svg
      viewBox="0 0 640 210"
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {/* Horizon CRT perspective grid */}
      <g stroke="var(--border-primary)" strokeWidth="1" opacity="0.55">
        <line x1="0" y1="145" x2="640" y2="145" />
        <line x1="0" y1="162" x2="640" y2="162" />
        <line x1="0" y1="183" x2="640" y2="183" />
        <line x1="0" y1="205" x2="640" y2="205" />
        <line x1="320" y1="145" x2="320" y2="210" />
        <line x1="250" y1="145" x2="180" y2="210" />
        <line x1="180" y1="145" x2="40" y2="210" />
        <line x1="390" y1="145" x2="460" y2="210" />
        <line x1="460" y1="145" x2="600" y2="210" />
      </g>

      {/* Regional lightweight vector CRT silhouette */}
      <g fill="none" stroke={strokeMain} strokeWidth="1.5" opacity="0.45">
        {isTower ? (
          <>
            <polygon points="285,145 300,20 340,20 355,145" />
            <line x1="293" y1="55" x2="347" y2="55" />
            <line x1="290" y1="90" x2="350" y2="90" />
            <line x1="287" y1="120" x2="353" y2="120" />
            <circle cx="320" cy="36" r="10" />
          </>
        ) : theme === 'shrine' || theme === 'void_sanctuary' ? (
          <>
            {/* Torii gate */}
            <path d="M220,52 Q320,38 420,52" strokeWidth="2.5" />
            <line x1="238" y1="66" x2="402" y2="66" strokeWidth="2" />
            <line x1="258" y1="54" x2="258" y2="145" strokeWidth="2.5" />
            <line x1="382" y1="54" x2="382" y2="145" strokeWidth="2.5" />
            <line x1="320" y1="50" x2="320" y2="66" />
          </>
        ) : theme === 'clocktower' || theme === 'time_overlook' ? (
          <>
            <rect x="275" y="26" width="90" height="119" />
            <circle cx="320" cy="76" r="30" />
            <line x1="320" y1="76" x2="320" y2="56" strokeWidth="2" />
            <line x1="320" y1="76" x2="337" y2="83" strokeWidth="2" />
            <circle cx="170" cy="112" r="22" strokeDasharray="5 4" />
            <circle cx="475" cy="108" r="26" strokeDasharray="6 4" />
          </>
        ) : theme === 'station' ? (
          <>
            <rect x="110" y="65" width="420" height="14" />
            <line x1="150" y1="79" x2="150" y2="145" />
            <line x1="490" y1="79" x2="490" y2="145" />
            <rect x="240" y="88" width="160" height="32" rx="4" />
            <line x1="255" y1="104" x2="385" y2="104" strokeDasharray="8 6" />
          </>
        ) : theme === 'castle' || theme === 'sunken_citadel' || theme === 'language_core' ? (
          <>
            <polygon points="210,145 225,105 415,105 430,145" />
            <polygon points="245,105 260,70 380,70 395,105" />
            <polygon points="280,70 320,30 360,70" />
            <line x1="320" y1="15" x2="320" y2="30" />
            <circle cx="320" cy="88" r="14" strokeDasharray="3 3" />
          </>
        ) : act === 2 ? (
          <>
            {/* Submerged sector sonar arcs & waves */}
            <path d="M0,120 Q80,104 160,120 T320,120 T480,120 T640,120" />
            <path d="M0,134 Q80,122 160,134 T320,134 T480,134 T640,134" opacity="0.6" />
            <circle cx="320" cy="86" r="56" strokeDasharray="4 6" />
            <circle cx="320" cy="86" r="32" strokeDasharray="2 4" />
          </>
        ) : act === 3 ? (
          <>
            {/* Language Core geometric prism */}
            <polygon points="320,22 410,84 320,145 230,84" />
            <polygon points="320,42 380,84 320,126 260,84" strokeDasharray="5 4" />
            <line x1="120" y1="84" x2="230" y2="84" />
            <line x1="410" y1="84" x2="520" y2="84" />
          </>
        ) : (
          <>
            {/* Default cyber-shrine / retro city skyline */}
            <rect x="90" y="75" width="46" height="70" />
            <rect x="150" y="52" width="60" height="93" />
            <rect x="430" y="58" width="56" height="87" />
            <rect x="500" y="82" width="48" height="63" />
            <circle cx="320" cy="70" r="38" strokeDasharray="4 4" />
          </>
        )}
      </g>
    </svg>
  );
}

export function VectorArena({ region, battle }: VectorArenaProps) {
  const hpPct = Math.max(0, Math.min(100, Math.round((battle.enemyHp / Math.max(1, battle.enemyMaxHp)) * 100)));
  const last = battle.lastResolution;
  const intentIsDanger =
    battle.enemyIntent.type === 'attack' ||
    battle.enemyIntent.type === 'heavy_charge' ||
    battle.enemyIntent.type === 'fog_furigana';

  return (
    <div className="kd-arena relative overflow-hidden rounded-panel border border-border-primary bg-bg-arena shadow-panel">
      {/* Vector CRT Backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-85">
        <ArenaBackdropSvg theme={region.arenaTheme} act={region.act} isTower={battle.isTower} />
      </div>

      {/* Foreground HUD inside Arena */}
      <div className="relative z-10 flex flex-col justify-between gap-3 p-4">
        {/* Top Row: Sector Badge + Enemy Intent */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="rounded-control border border-border-primary bg-bg-app/85 px-2.5 py-1.5 backdrop-blur-sm">
            <div className="text-[10px] uppercase tracking-widest text-ink-secondary">
              {battle.isTower
                ? `TORRE INFINITA · ANDAR ${battle.towerFloor ?? 1}`
                : `ATO ${region.act} · SETOR ${String(region.number).padStart(2, '0')} · NÓ ${battle.nodeIndex + 1}/8`}
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-ink-accent">
              <span className="jp-text text-sm">{region.glyph}</span>
              <span>{region.name}</span>
              <span className="jp-text font-normal text-ink-secondary">({region.jpName})</span>
            </div>
          </div>

          {/* Enemy Intent Telegraph */}
          <div
            className={`rounded-control border px-3 py-1.5 text-xs backdrop-blur-sm ${
              battle.enemySilenced
                ? 'border-ink-info/60 bg-bg-app/90 text-ink-info'
                : intentIsDanger
                  ? 'border-ink-danger/60 bg-bg-app/90 text-ink-danger'
                  : 'border-ink-warn/60 bg-bg-app/90 text-ink-warn'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {battle.enemySilenced ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>SILENCIADO (0 dano)</span>
                </>
              ) : (
                <>
                  {battle.enemyIntent.type === 'heavy_charge' ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : battle.enemyIntent.type === 'shield' ? (
                    <Shield className="h-3.5 w-3.5" />
                  ) : battle.enemyIntent.type === 'fog_furigana' ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Swords className="h-3.5 w-3.5" />
                  )}
                  <span>
                    INTENÇÃO: {battle.enemyIntent.label} ({battle.enemyIntent.value})
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Center Entity Silhouette + Stats */}
        <div className="my-1 flex flex-col items-center justify-center text-center">
          <div
            className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 bg-bg-app/85 transition-transform ${
              battle.enemyPhase === 2
                ? 'border-ink-danger shadow-[0_0_24px_rgba(255,170,160,0.35)]'
                : battle.isBoss
                  ? 'border-ink-warn shadow-[0_0_20px_rgba(234,200,117,0.28)]'
                  : 'border-border-strong'
            }`}
          >
            <span
              className={`jp-text text-3xl font-bold ${
                battle.enemyPhase === 2
                  ? 'text-ink-danger'
                  : battle.isBoss
                    ? 'text-ink-warn'
                    : 'text-ink-accent'
              }`}
            >
              {battle.isBoss ? region.glyph : battle.enemyJpName.slice(0, 1)}
            </span>
            {battle.isBoss && (
              <span className="absolute -bottom-2 rounded border border-ink-warn bg-bg-app px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-ink-warn">
                CHEFE · FASE {battle.enemyPhase}
              </span>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <h2 className="text-sm font-bold tracking-wide text-ink-primary">{battle.enemyName}</h2>
            <span className="jp-text text-xs text-ink-secondary">{battle.enemyJpName}</span>
          </div>

          {/* Enemy HP & Shield Bar */}
          <div className="mt-1.5 w-full max-w-sm">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-ink-danger">
                HP {battle.enemyHp} / {battle.enemyMaxHp}
              </span>
              <div className="flex items-center gap-2">
                {battle.enemyShield > 0 && (
                  <span className="inline-flex items-center gap-1 text-ink-info">
                    <Shield className="h-3 w-3" /> {battle.enemyShield}
                  </span>
                )}
                {battle.enemyVulnerableTurns > 0 && (
                  <span className="rounded border border-ink-warn/50 bg-bg-app/80 px-1.5 py-0.5 text-[10px] text-ink-warn">
                    VULNERÁVEL {battle.enemyVulnerableTurns}T (+35%)
                  </span>
                )}
              </div>
            </div>
            <div className="kd-progress-track h-2.5 w-full overflow-hidden rounded-sm border border-border-primary bg-bg-app">
              <div
                className={`kd-progress-fill h-full transition-all duration-300 ${
                  battle.enemyPhase === 2 ? 'bg-ink-danger' : 'bg-ink-accent'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Combat Status Strip: Combo, Fog, Last Event */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold ${
                battle.combo > 0 && (battle.combo + 1) % (battle.towerModifierId === 'iron-combo' ? 2 : 3) === 0
                  ? 'border-ink-warn bg-bg-app/90 text-ink-warn'
                  : 'border-border-primary bg-bg-app/85 text-ink-accent'
              }`}
            >
              <Flame className="h-3 w-3" />
              COMBO: {battle.combo}x
              {battle.combo > 0 &&
                (battle.combo + 1) % (battle.towerModifierId === 'iron-combo' ? 2 : 3) === 0 && (
                  <span className="ml-1 text-[10px]">[CRÍTICO PRÓXIMO!]</span>
                )}
            </span>

            {battle.enemyFogFurigana && (
              <span className="inline-flex items-center gap-1 rounded border border-ink-info/60 bg-bg-app/90 px-2 py-0.5 text-ink-info">
                <EyeOff className="h-3 w-3" />
                NÉVOA: sem furigana (+20% dano ao acertar)
              </span>
            )}

            {battle.lastPlayedQuizMode && (
              <span className="rounded border border-border-subtle bg-bg-app/80 px-2 py-0.5 text-ink-secondary">
                Último eco: <strong className="text-ink-primary">{formatQuizModePt(battle.lastPlayedQuizMode)}</strong>
              </span>
            )}
          </div>

          {last && (
            <div className="rounded border border-border-primary bg-bg-app/90 px-2 py-0.5 text-ink-primary">
              {last.isCorrect ? (
                <span>
                  {last.triggeredComboCrit && <strong className="mr-1 text-ink-warn">CRÍTICO!</strong>}
                  {last.triggeredResonance && <strong className="mr-1 text-ink-info">RESSONÂNCIA!</strong>}
                  {last.damageDealt > 0 && <span className="text-ink-accent">-{last.damageDealt} HP </span>}
                  {last.shieldGained > 0 && <span className="text-ink-info">+{last.shieldGained} Escudo </span>}
                  {last.hpHealed > 0 && <span className="text-ink-accent">+{last.hpHealed} HP </span>}
                  {last.cardsDrawn > 0 && <span className="text-ink-secondary">+{last.cardsDrawn} carta(s)</span>}
                </span>
              ) : (
                <span className="text-ink-danger">
                  Sinal falhou{last.comboProtectedByRelic ? ' · Combo protegido por Relíquia!' : ' · Combo 0x'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
