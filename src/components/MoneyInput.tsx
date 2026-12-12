import React, { useLayoutEffect, useRef } from 'react';
import { formatMoneyInput } from '../utils/validation';

interface MoneyInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'inputMode'
  > {
  value: string;
  onValueChange: (formattedValue: string) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
}

function countNonSpaceBefore(text: string, caretIndex: number): number {
  let count = 0;
  for (let i = 0; i < Math.min(caretIndex, text.length); i += 1) {
    if (text[i] !== ' ') count += 1;
  }
  return count;
}

function caretPosForNonSpaceCount(text: string, targetCount: number): number {
  if (targetCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== ' ') {
      seen += 1;
      if (seen === targetCount) return i + 1;
    }
  }
  return text.length;
}

export function MoneyInput({
  value,
  onValueChange,
  allowDecimal = false,
  allowNegative = false,
  onKeyDown,
  ...rest
}: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);

  const displayValue = formatMoneyInput(value, { allowDecimal, allowNegative });

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el && pendingCaretRef.current !== null && document.activeElement === el) {
      const nextPos = Math.max(0, Math.min(displayValue.length, pendingCaretRef.current));
      el.setSelectionRange(nextPos, nextPos);
      pendingCaretRef.current = null;
    }
  }, [displayValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const rawCaret = e.target.selectionStart ?? raw.length;
    const nonSpaceCount = countNonSpaceBefore(raw, rawCaret);
    const formatted = formatMoneyInput(raw, { allowDecimal, allowNegative });
    pendingCaretRef.current = caretPosForNonSpaceCount(formatted, nonSpaceCount);
    onValueChange(formatted);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (
      e.key === 'Backspace' &&
      inputRef.current &&
      inputRef.current.selectionStart !== null &&
      inputRef.current.selectionStart === inputRef.current.selectionEnd &&
      inputRef.current.selectionStart > 1 &&
      displayValue[inputRef.current.selectionStart - 1] === ' '
    ) {
      e.preventDefault();
      const caret = inputRef.current.selectionStart;
      const edited = displayValue.slice(0, caret - 2) + displayValue.slice(caret);
      const nonSpaceCount = countNonSpaceBefore(displayValue, caret - 2);
      const formatted = formatMoneyInput(edited, { allowDecimal, allowNegative });
      pendingCaretRef.current = caretPosForNonSpaceCount(formatted, nonSpaceCount);
      onValueChange(formatted);
      return;
    }
    onKeyDown?.(e);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={allowDecimal || allowNegative ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      {...rest}
    />
  );
}
