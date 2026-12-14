import { useRef } from 'react';

type DateInputProps = {
    id: string;
    name: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
};

function formatDateInput(value: string) {
    const digits = value
        .replace(/\D/g, '')
        .slice(0, 8);

    if (digits.length <= 2) {
        return digits;
    }

    if (digits.length <= 4) {
        return (
            `${digits.slice(0, 2)}/` +
            digits.slice(2)
        );
    }

    return (
        `${digits.slice(0, 2)}/` +
        `${digits.slice(2, 4)}/` +
        digits.slice(4)
    );
}

export function dateTextToIso(
    value: string
): string | null {
    const match = value.match(
        /^(\d{2})\/(\d{2})\/(\d{4})$/
    );

    if (!match) {
        return null;
    }

    const [, day, month, year] = match;

    const dayNumber = Number(day);
    const monthNumber = Number(month);
    const yearNumber = Number(year);

    const date = new Date(
        yearNumber,
        monthNumber - 1,
        dayNumber
    );

    if (
        date.getFullYear() !== yearNumber ||
        date.getMonth() !== monthNumber - 1 ||
        date.getDate() !== dayNumber
    ) {
        return null;
    }

    return `${year}-${month}-${day}`;
}

export function isoToDateText(
    value: string
) {
    const match = value.match(
        /^(\d{4})-(\d{2})-(\d{2})$/
    );

    if (!match) {
        return '';
    }

    const [, year, month, day] = match;

    return `${day}/${month}/${year}`;
}

function DateInput({
                       id,
                       name,
                       label,
                       value,
                       onChange,
                   }: DateInputProps) {
    const pickerRef = useRef<HTMLInputElement>(null);

    const pickerValue = dateTextToIso(value) ?? '';

    function openCalendar() {
        const picker = pickerRef.current;

        if (!picker) {
            return;
        }

        try {
            if (
                typeof picker.showPicker ===
                'function'
            ) {
                picker.showPicker();
            } else {
                picker.click();
            }
        } catch {
            picker.click();
        }
    }

    return (
        <div className="date-time-field">
            <label htmlFor={id}>
                {label}
            </label>

            <div className="date-input-control">
                <input
                    id={id}
                    name={name}
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
                    placeholder="DD/MM/ÅÅÅÅ"
                    value={value}
                    onChange={changeEvent =>
                        onChange(
                            formatDateInput(
                                changeEvent.target.value
                            )
                        )
                    }
                />

                <button className="date-picker-button" type="button"
                    aria-label={
                        `Välj ${label.toLowerCase()}`
                    }
                    onClick={openCalendar}
                >
                    <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path
                            d="M7 3v3M17 3v3M4 9h16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        />

                        <rect
                            x="4"
                            y="5"
                            width="16"
                            height="16"
                            rx="2.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                        />

                        <path
                            d="M8 13h2M14 13h2M8 17h2M14 17h2"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>

                <input
                    ref={pickerRef}
                    className="native-date-picker"
                    type="date"
                    tabIndex={-1}
                    aria-hidden="true"
                    value={pickerValue}
                    onChange={changeEvent => {
                        const selectedDate =
                            changeEvent.target.value;

                        if (selectedDate) {
                            onChange(
                                isoToDateText(
                                    selectedDate
                                )
                            );
                        }
                    }}
                />
            </div>
        </div>
    );
}

export default DateInput;