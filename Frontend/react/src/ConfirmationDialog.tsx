import { useEffect, useRef } from 'react';
import './ConfirmationDialog.css';

type ConfirmationDialogProps = {
    message: string;
    onClose: () => void;
};

function ConfirmationDialog({
                                message,
                                onClose,
                            }: ConfirmationDialogProps) {
    const closeButtonRef =
        useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!message) {
            return;
        }

        closeButtonRef.current?.focus();

        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow = 'hidden';

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener(
            'keydown',
            handleKeyDown
        );

        return () => {
            document.body.style.overflow =
                previousOverflow;

            window.removeEventListener(
                'keydown',
                handleKeyDown
            );
        };
    }, [message, onClose]);

    if (!message) {
        return null;
    }

    return (
        <div
            className="confirmation-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <section
                className="confirmation-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirmation-title"
                aria-describedby="confirmation-description"
            >
                <button
                    ref={closeButtonRef}
                    type="button"
                    className="confirmation-close"
                    aria-label="Stäng bekräftelsen"
                    onClick={onClose}
                >
                    ×
                </button>

                <div
                    className="confirmation-icon"
                    aria-hidden="true"
                >
                    ✓
                </div>

                <h2 id="confirmation-title">
                    Klart!
                </h2>

                <p id="confirmation-description">
                    {message}
                </p>

                <button
                    type="button"
                    className="primary-button confirmation-button"
                    onClick={onClose}
                >
                    Stäng
                </button>
            </section>
        </div>
    );
}

export default ConfirmationDialog;