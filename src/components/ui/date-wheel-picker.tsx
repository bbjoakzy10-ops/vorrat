'use client'

import { useEffect, useRef, useState, type RefObject, type UIEvent } from 'react'
import { X } from 'lucide-react'

type DateParts = {
  day: number
  month: number
  year: number
}

type WheelOption = {
  value: number
  label: string
}

type WheelColumnProps = {
  title: string
  ariaLabel: string
  options: WheelOption[]
  selectedIndex: number
  disabled: boolean
  listRef: RefObject<HTMLDivElement | null>
  onSelect: (index: number) => void
  onScroll: (event: UIEvent<HTMLDivElement>) => void
}

const ROW_HEIGHT = 42
const VISIBLE_ROWS = 5
const WHEEL_PADDING = (ROW_HEIGHT * (VISIBLE_ROWS - 1)) / 2

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]

function todayParts(): DateParts {
  const today = new Date()
  return {
    day: today.getDate(),
    month: today.getMonth() + 1,
    year: today.getFullYear(),
  }
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

function parseDate(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    return null
  }

  return { day, month, year }
}

function toIsoDate(parts: DateParts) {
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function formatDate(parts: DateParts) {
  return `${String(parts.day).padStart(2, '0')}. ${MONTHS[parts.month - 1]} ${parts.year}`
}

function WheelColumn({
  title,
  ariaLabel,
  options,
  selectedIndex,
  disabled,
  listRef,
  onSelect,
  onScroll,
}: WheelColumnProps) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[#818B7F]">
        {title}
      </p>

      <div className="relative overflow-hidden rounded-xl border border-[#E2E6DC] bg-[#F7F8F2]">
        <div className="pointer-events-none absolute inset-x-1 top-[84px] z-0 h-[42px] rounded-lg border border-[#D8E2D3] bg-[#EAF0E6]" />

        <div
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          aria-disabled={disabled}
          onScroll={onScroll}
          className="relative z-10 h-[210px] overflow-y-auto overscroll-contain [scrollbar-width:none] [scroll-snap-type:y_mandatory] [&::-webkit-scrollbar]:hidden"
          style={{
            paddingBlock: WHEEL_PADDING,
            WebkitOverflowScrolling: 'touch',
            scrollBehavior: 'auto',
          }}
        >
          {options.map((option, index) => {
            const selected = index === selectedIndex

            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={disabled}
                onClick={() => onSelect(index)}
                className={`block h-[42px] w-full snap-center px-1 text-center text-sm transition-colors disabled:cursor-not-allowed ${
                  selected
                    ? 'font-semibold text-[#294735]'
                    : 'font-medium text-[#899287] hover:text-[#52634F]'
                }`}
              >
                <span className="block truncate">{option.label}</span>
              </button>
            )
          })}
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[62px] bg-gradient-to-b from-[#F7F8F2] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[62px] bg-gradient-to-t from-[#F7F8F2] to-transparent" />
      </div>
    </div>
  )
}

export default function DateWheelPicker({
  value,
  onChange,
  min,
  disabled = false,
  required = false,
  onClear,
  clearLabel = 'Datum entfernen',
}: {
  value: string
  onChange: (value: string) => void
  min?: string
  disabled?: boolean
  required?: boolean
  onClear?: () => void
  clearLabel?: string
}) {
  const [parts, setParts] = useState<DateParts>(() => parseDate(value) ?? todayParts())

  const dayRef = useRef<HTMLDivElement>(null)
  const monthRef = useRef<HTMLDivElement>(null)
  const yearRef = useRef<HTMLDivElement>(null)
  const isSyncingRef = useRef(false)
  const lastEmittedValueRef = useRef<string | null>(null)

  const currentYear = new Date().getFullYear()
  const firstYear = Math.min(currentYear - 10, parts.year)
  const lastYear = Math.max(currentYear + 25, parts.year)

  const dayOptions: WheelOption[] = Array.from(
    { length: daysInMonth(parts.year, parts.month) },
    (_, index) => ({ value: index + 1, label: String(index + 1).padStart(2, '0') })
  )
  const monthOptions: WheelOption[] = MONTHS.map((month, index) => ({
    value: index + 1,
    label: month,
  }))
  const yearOptions: WheelOption[] = Array.from(
    { length: lastYear - firstYear + 1 },
    (_, index) => ({ value: firstYear + index, label: String(firstYear + index) })
  )

  function scrollToParts(next: DateParts, columns: Array<'day' | 'month' | 'year'> = ['day', 'month', 'year']) {
    isSyncingRef.current = true

    window.requestAnimationFrame(() => {
      if (columns.includes('day')) {
        dayRef.current?.scrollTo({ top: (next.day - 1) * ROW_HEIGHT })
      }
      if (columns.includes('month')) {
        monthRef.current?.scrollTo({ top: (next.month - 1) * ROW_HEIGHT })
      }
      if (columns.includes('year')) {
        yearRef.current?.scrollTo({ top: (next.year - firstYear) * ROW_HEIGHT })
      }

      window.requestAnimationFrame(() => {
        isSyncingRef.current = false
      })
    })
  }

  useEffect(() => {
    if (lastEmittedValueRef.current === value) {
      lastEmittedValueRef.current = null
      return
    }

    const next = parseDate(value) ?? todayParts()
    setParts(next)
    scrollToParts(next)
    // The refs and year range are intentionally read only when the external
    // value changes, not on every wheel movement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function applyPart(part: keyof DateParts, nextValue: number) {
    const rawCandidate: DateParts = {
      ...parts,
      [part]: nextValue,
    }
    const clampedDay = Math.min(
      rawCandidate.day,
      daysInMonth(rawCandidate.year, rawCandidate.month)
    )
    const dayWasClamped = clampedDay !== rawCandidate.day
    const candidate: DateParts = {
      ...rawCandidate,
      day: clampedDay,
    }

    const minimum = min ? parseDate(min) : null
    let next = candidate
    let clampedToMinimum = false

    if (minimum && toIsoDate(candidate) < toIsoDate(minimum)) {
      next = minimum
      clampedToMinimum = true
    }

    setParts(next)
    const nextIso = toIsoDate(next)

    if (nextIso !== value) {
      lastEmittedValueRef.current = nextIso
      onChange(nextIso)
    }

    if (clampedToMinimum) {
      scrollToParts(next)
    } else if (dayWasClamped) {
      scrollToParts(next, ['day'])
    }
  }

  function handleScroll(part: keyof DateParts, event: UIEvent<HTMLDivElement>) {
    if (isSyncingRef.current || disabled) return

    const index = Math.round(event.currentTarget.scrollTop / ROW_HEIGHT)
    const optionCount = part === 'day'
      ? dayOptions.length
      : part === 'month'
        ? monthOptions.length
        : yearOptions.length
    const safeIndex = Math.max(0, Math.min(index, optionCount - 1))
    const options = part === 'day'
      ? dayOptions
      : part === 'month'
        ? monthOptions
        : yearOptions

    if (options[safeIndex]?.value !== parts[part]) {
      applyPart(part, options[safeIndex].value)
    }
  }

  const dayIndex = dayOptions.findIndex(option => option.value === parts.day)
  const monthIndex = parts.month - 1
  const yearIndex = parts.year - firstYear

  return (
    <div className={`rounded-2xl border border-[#E1E5DA] bg-[#FBFCF8] p-3 ${disabled ? 'opacity-55' : ''}`}>
      <div className="grid grid-cols-[0.82fr_1.42fr_1fr] gap-2">
        <WheelColumn
          title="Tag"
          ariaLabel="Tag auswählen"
          options={dayOptions}
          selectedIndex={dayIndex}
          disabled={disabled}
          listRef={dayRef}
          onSelect={index => applyPart('day', dayOptions[index].value)}
          onScroll={event => handleScroll('day', event)}
        />
        <WheelColumn
          title="Monat"
          ariaLabel="Monat auswählen"
          options={monthOptions}
          selectedIndex={monthIndex}
          disabled={disabled}
          listRef={monthRef}
          onSelect={index => applyPart('month', monthOptions[index].value)}
          onScroll={event => handleScroll('month', event)}
        />
        <WheelColumn
          title="Jahr"
          ariaLabel="Jahr auswählen"
          options={yearOptions}
          selectedIndex={yearIndex}
          disabled={disabled}
          listRef={yearRef}
          onSelect={index => applyPart('year', yearOptions[index].value)}
          onScroll={event => handleScroll('year', event)}
        />
      </div>

      <div className="mt-3 flex min-h-9 items-center justify-between gap-3 border-t border-[#E7EAE2] px-1 pt-3">
        <div className="min-w-0">
          <span className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#889184]">
            {value ? 'Ausgewählt' : 'Datum auswählen'}
          </span>
          <span className="block text-sm font-semibold tabular-nums text-[#294735]">
            {value ? formatDate(parts) : '—'}
          </span>
        </div>

        {value && onClear && !disabled && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#788276] transition-colors hover:bg-[#F0F2EB] hover:text-[#294735] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#82967A]"
            aria-label={clearLabel}
            title={clearLabel}
          >
            <X size={14} strokeWidth={2} />
            Entfernen
          </button>
        )}
      </div>

      {required && !value && !disabled && (
        <p className="mt-1 px-1 text-xs text-[#8A6B4E]">
          Bitte Tag, Monat und Jahr auswählen.
        </p>
      )}
    </div>
  )
}
