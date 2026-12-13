import { useMemo } from 'react';

import { useLanguage } from '@/hooks/use-language';
import { cn } from '@/lib/utils';
import { getHomeCurrencyOptions } from '@/utils/workspace';

interface CurrencySelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

/** A native select (accessible and keyboard friendly) styled like `Input`. */
export function CurrencySelect({ id, value, onChange, disabled, className }: CurrencySelectProps) {
  const { language } = useLanguage();
  const options = useMemo(() => getHomeCurrencyOptions(value, language), [value, language]);

  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 md:text-sm',
        className,
      )}
    >
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          className="bg-popover text-popover-foreground"
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}
