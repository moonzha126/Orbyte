import React from 'react';
import { Search } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export function Input({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}: InputProps) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="text-xs font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        className={`h-10 w-full rounded-[12px] border bg-white/58 dark:bg-[#0f172a] backdrop-blur-sm px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[inset_0_1px_3px_rgba(64,78,120,0.08)] dark:shadow-none transition-[border-color,background-color,box-shadow] duration-150 focus:bg-white/78 dark:focus:bg-[#19243c] focus:outline-none focus-visible:border-[var(--border-strong)] ${
          error
            ? 'border-[#d6336c] dark:border-[#ff718a]'
            : 'border-white/80 dark:border-[#293550] hover:border-[var(--border-strong)] dark:hover:border-[#45b8ff]/55'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-[#b51f55] dark:text-[#ffa6b8]" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-[var(--text-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}

export interface SearchInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  containerClassName?: string;
}

export function SearchInput({ containerClassName = '', className = '', ...props }: SearchInputProps) {
  return (
    <div className={`relative ${containerClassName}`}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        aria-hidden="true"
      />
      <input
        type="search"
        className={`h-10 w-full rounded-[12px] border border-white/80 dark:border-[#293550] bg-white/58 dark:bg-[#0f172a] backdrop-blur-sm pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[inset_0_1px_3px_rgba(64,78,120,0.08)] dark:shadow-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--border-strong)] dark:hover:border-[#45b8ff]/55 focus:bg-white/78 dark:focus:bg-[#19243c] focus:outline-none focus-visible:border-[var(--border-strong)] ${className}`}
        {...props}
      />
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  helperText?: string;
}

export function Select({
  label,
  options,
  helperText,
  id,
  className = '',
  ...props
}: SelectProps) {
  const selectId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={selectId}
          className="text-xs font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={`h-10 w-full rounded-[12px] border border-white/80 dark:border-[#293550] bg-white/58 dark:bg-[#0f172a] backdrop-blur-sm px-3 text-sm text-[var(--text-primary)] shadow-[inset_0_1px_3px_rgba(64,78,120,0.08)] dark:shadow-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--border-strong)] dark:hover:border-[#45b8ff]/55 focus:bg-white/78 dark:focus:bg-[#19243c] focus:outline-none focus-visible:border-[var(--border-strong)] ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className="bg-white text-[#1a2136] dark:bg-[#131b30] dark:text-[#f1f4ff]"
          >
            {opt.label}
          </option>
        ))}
      </select>
      {helperText ? (
        <p className="text-xs text-[var(--text-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export function Textarea({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}: TextareaProps) {
  const fieldId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={fieldId}
          className="text-xs font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
      ) : null}
      <textarea
        id={fieldId}
        aria-invalid={Boolean(error)}
        className={`min-h-[96px] w-full rounded-[12px] border bg-white/58 dark:bg-[#0f172a] backdrop-blur-sm p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[inset_0_1px_3px_rgba(64,78,120,0.08)] dark:shadow-none transition-[border-color,background-color,box-shadow] duration-150 focus:bg-white/78 dark:focus:bg-[#19243c] focus:outline-none focus-visible:border-[var(--border-strong)] ${
          error
            ? 'border-[#d6336c] dark:border-[#ff718a]'
            : 'border-white/80 dark:border-[#293550] hover:border-[var(--border-strong)] dark:hover:border-[#45b8ff]/55'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-[#b51f55] dark:text-[#ffa6b8]" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-[var(--text-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}
