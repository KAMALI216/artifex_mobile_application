/**
 * Locale formatting utilities for Currency and Dates.
 */

export function formatCurrency(amount: number, locale = 'en-IN'): string {
  if (typeof amount !== 'number' || isNaN(amount)) {
    return '₹0.00';
  }

  try {
    return new Intl.NumberFormat(locale === 'en' ? 'en-IN' : locale, {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    // Fallback standard INR formatting
    const parts = amount.toFixed(2).split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1];

    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    if (otherNumbers !== '') {
      integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
    } else {
      integerPart = lastThree;
    }

    return `₹${integerPart}.${decimalPart}`;
  }
}

export function formatDate(dateInput: string | Date | number, locale = 'en-IN'): string {
  try {
    const d = new Date(dateInput);
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-IN' : locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return String(dateInput);
  }
}
