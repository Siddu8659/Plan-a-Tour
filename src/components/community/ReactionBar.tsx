import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export interface ReactionBarProps {
  reactions: Record<string, number> | undefined;
  myReaction: string | null | undefined;
  onReact: (reaction: string) => void;
  compact?: boolean;
  disabled?: boolean;
  types?: string[];
}

const DEFAULT_TYPES = ['like','love','insightful','funny','wow'];

export const ReactionBar: React.FC<ReactionBarProps> = ({ reactions = {}, myReaction, onReact, compact, disabled, types = DEFAULT_TYPES }) => {
  return (
    <div className={cn('flex flex-wrap gap-1', compact && 'text-xs')}
      role="group" aria-label="Reactions">
      {types.map(t => {
        const count = reactions[t] || 0;
        const active = myReaction === t;
        return (
          <Button
            key={t}
            type="button"
            size={compact ? 'sm' : 'sm'}
            variant={active ? 'default' : 'outline'}
            className={cn('h-7 px-2 rounded-full transition-colors', active && 'ring-2 ring-primary/50')}
            aria-pressed={active}
            aria-label={`${t} reaction (${count})`}
            disabled={disabled}
            onClick={() => onReact(t)}>
            <span className="capitalize">{t}</span>
            {count > 0 && <span className="ml-1 text-muted-foreground">{count}</span>}
          </Button>
        );
      })}
    </div>
  );
};
