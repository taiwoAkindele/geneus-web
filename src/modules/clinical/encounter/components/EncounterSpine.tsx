import { stepTone } from './stepTone';
import { stepsFor } from '../steps';
import type { EncounterState } from '../types';

/**
 * The encounter "spine" — its sections as a horizontal, scrollable row of step
 * chips. The section list is dynamic (the tail depends on the diagnosis plan).
 * Locked steps show a check, the current step is filled green, the rest muted.
 */
export const EncounterSpine = ({ enc }: { enc: EncounterState }) => (
  <div className="flex gap-2 overflow-x-auto px-5 py-3 md:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {stepsFor(enc.data).map((s, i) => {
      const locked = Boolean(enc.sig[s.key]);
      const skipped = enc.skipped.includes(s.key);
      const active = i === enc.activeIndex;

      const renderStepMarker = () => {
        if (locked) {
          return '✓';
        }

        if (skipped) {
          return '–';
        }

        return i + 1;
      };

      return (
        <span
          key={s.key}
          className={`flex flex-none items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${stepTone(
            locked,
            active,
            {
              locked: 'bg-brand-tint text-brand',
              active: 'bg-brand text-white',
              idle: 'bg-surface-muted text-ink-muted',
            },
          )}`}
        >
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold ${stepTone(
              locked,
              active,
              {
                locked: 'bg-brand text-white',
                active: 'bg-brand-accent-soft text-brand-on-accent',
                idle: 'bg-surface-high text-ink-muted',
              },
            )}`}
          >
            {renderStepMarker()}
          </span>
          {s.short}
        </span>
      );
    })}
  </div>
);
