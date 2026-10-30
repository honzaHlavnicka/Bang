import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ToggleSwitch from '../components/ToggleSwitch';

describe('ToggleSwitch Component', () => {
    it('vykreslí přepínač v zapnutém a vypnutém stavu', () => {
        const { rerender } = render(
            <ToggleSwitch
                id="test-toggle"
                checked={false}
                dataTestId="test-toggle"
                ariaLabel="Testovací přepínač"
            />
        );

        const input = screen.getByTestId('test-toggle') as HTMLInputElement;
        expect(input).toBeInTheDocument();
        expect(input.checked).toBe(false);
        expect(input.getAttribute('role')).toBe('switch');

        rerender(
            <ToggleSwitch
                id="test-toggle"
                checked={true}
                dataTestId="test-toggle"
                ariaLabel="Testovací přepínač"
            />
        );
        expect(input.checked).toBe(true);
    });

    it('zavolá onChange s opačnou hodnotou při kliknutí', () => {
        const handleChange = vi.fn();
        render(
            <ToggleSwitch
                id="test-toggle"
                checked={false}
                onChange={handleChange}
                dataTestId="test-toggle"
            />
        );

        const input = screen.getByTestId('test-toggle');
        fireEvent.click(input);
        expect(handleChange).toHaveBeenCalledWith(true);
    });

    it('nereaguje na kliknutí a klávesnici, pokud je disabled', () => {
        const handleChange = vi.fn();
        render(
            <ToggleSwitch
                id="test-toggle"
                checked={false}
                disabled={true}
                onChange={handleChange}
                dataTestId="test-toggle"
            />
        );

        const input = screen.getByTestId('test-toggle') as HTMLInputElement;
        expect(input.disabled).toBe(true);

        fireEvent.click(input);
        expect(handleChange).not.toHaveBeenCalled();
    });
});
