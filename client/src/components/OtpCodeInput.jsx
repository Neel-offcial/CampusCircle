import React, { useRef } from 'react';
import { ClipboardPaste } from 'lucide-react';

/**
 * Extracts a 4–8 digit numeric verification code from typed or pasted email text.
 */
export function extractOtpDigits(rawText = '', maxLen = 6) {
  const str = String(rawText || '');
  const sixDigitMatch = str.match(/\b(\d{6})\b/);
  if (sixDigitMatch) return sixDigitMatch[1].slice(0, maxLen);
  const multiDigitMatch = str.match(/\d{4,8}/);
  if (multiDigitMatch) return multiDigitMatch[0].slice(0, maxLen);
  return str.replace(/[^0-9]/g, '').slice(0, maxLen);
}

/**
 * Shared OTP input supporting OS keyboard autofill (autocomplete="one-time-code"),
 * smart paste extraction from full email snippets, and a 1-tap Paste button.
 */
export default function OtpCodeInput({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  maxLength = 6,
  placeholder = '000000',
  className = '',
  onPasteError
}) {
  const inputRef = useRef(null);

  const handlePasteEvent = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    const extracted = extractOtpDigits(pasted, maxLength);
    if (extracted) {
      e.preventDefault();
      onChange(extracted);
    }
  };

  const handleClipboardButton = async () => {
    try {
      if (!navigator?.clipboard?.readText) {
        inputRef.current?.focus();
        onPasteError?.('Tap inside the box and long-press Paste to insert your OTP.');
        return;
      }
      const clipText = await navigator.clipboard.readText();
      const extracted = extractOtpDigits(clipText, maxLength);
      if (extracted) {
        onChange(extracted);
      } else {
        inputRef.current?.focus();
        onPasteError?.('No 6-digit OTP found in your clipboard.');
      }
    } catch {
      inputRef.current?.focus();
      onPasteError?.('Clipboard permission needed — tap the input and paste manually.');
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        ref={inputRef}
        type="text"
        name="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        required
        autoFocus={autoFocus}
        maxLength={maxLength}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(extractOtpDigits(e.target.value, maxLength))}
        onPaste={handlePasteEvent}
        placeholder={placeholder}
        className={`w-full pr-20 ${className}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={handleClipboardButton}
        title="Paste OTP from clipboard"
        className="absolute right-2 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold flex items-center gap-1 transition-colors disabled:opacity-40"
      >
        <ClipboardPaste size={12} />
        <span>Paste</span>
      </button>
    </div>
  );
}
