/**
 * The interface is English only for now (decided 2026-11-28); other languages
 * can come later. Numbers and dates use this locale too, so a Dutch browser
 * doesn't get "8,7" next to English text. en-GB: day/month dates, "8.7", "256,831".
 *
 * To add a language later: add src/locales/<lang>.yml and format with
 * browser.i18n.getUILanguage() instead of this constant.
 */
export const UI_LOCALE = 'en-GB';
