import fs from 'fs';
import path from 'path';
import React from 'react';
import * as ts from 'typescript';
import { SPACING } from '../src/theme/spacing';
import { COLORS } from '../src/theme/colors';
import { SUPPORTED_LANGUAGES, resources } from '../src/i18n';

jest.mock('react-native', () => jest.requireActual('react-native-web'));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('react-i18next', () => ({
  ...jest.requireActual<Record<string, unknown>>('react-i18next'),
  useTranslation: () => ({ i18n: { language: 'en' } }),
}));

const { renderToStaticMarkup } = jest.requireActual<{
  renderToStaticMarkup: (element: React.ReactElement) => string;
}>('react-dom/server');

function loadComponent<P>(relativeFilePath: string, exportName: string): React.ComponentType<P> {
  const fullPath = path.resolve(__dirname, relativeFilePath);
  const fileDir = path.dirname(fullPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2020,
    },
  });

  const localModule: { exports: Record<string, unknown> } = { exports: {} };
  const localRequire = (specifier: string): unknown => {
    if (specifier.startsWith('@/')) {
      return require(path.resolve(__dirname, '../src', specifier.slice(2)));
    }
    if (specifier.startsWith('.')) {
      return require(path.resolve(fileDir, specifier));
    }
    return require(specifier);
  };

  const fn = new Function('exports', 'require', 'module', 'React', outputText);
  fn(localModule.exports, localRequire, localModule, React);
  return localModule.exports[exportName] as React.ComponentType<P>;
}

function assertNoNestedHtmlButtons(html: string): void {
  const tokens = html.match(/<\/?button\b/gi) || [];
  let depth = 0;
  for (const token of tokens) {
    if (token.toLowerCase() === '<button') {
      depth += 1;
      if (depth > 1) {
        throw new Error(`Invalid HTML nesting: <button> appeared inside <button> in:\n${html}`);
      }
    } else {
      depth -= 1;
    }
  }
  expect(depth).toBe(0);
}

describe('Design Tokens & Accessibility Guardrails', () => {
  it('should enforce touch targets >= 48dp', () => {
    expect(SPACING.minTouchTarget).toBeGreaterThanOrEqual(48);
    expect(SPACING.largeTouchTarget).toBeGreaterThanOrEqual(48);
    expect(SPACING.giantVoiceButton).toBeGreaterThanOrEqual(48);
  });

  it('should define distinct color cues for artisan actions', () => {
    expect(COLORS.actionGreen).toBeDefined();
    expect(COLORS.actionAmber).toBeDefined();
    expect(COLORS.actionRed).toBeDefined();
    expect(COLORS.primary).toBeDefined();
  });

  it('should support all 11 Indian languages in i18n registry', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    const expected = ['en', 'hi', 'ta', 'te', 'kn', 'ml', 'mr', 'bn', 'gu', 'or', 'pa'];

    expected.forEach((lang) => {
      expect(codes).toContain(lang);
      expect(resources).toHaveProperty(lang);
    });
  });

  it('should render LanguageChip on web without nested <button> tags', () => {
    const LanguageChip = loadComponent<Record<string, unknown>>(
      '../src/components/LanguageChip.tsx',
      'LanguageChip'
    );
    const html = renderToStaticMarkup(
      React.createElement(LanguageChip, {
        code: 'ta',
        name: 'தமிழ்',
        englishName: 'Tamil',
        spokenPrompt: 'Vanakkam',
        isSelected: true,
        onPress: jest.fn(),
      })
    );
    assertNoNestedHtmlButtons(html);
    expect((html.match(/<button\b/gi) || []).length).toBe(2);
  });

  it('should render IconCard on web without nested <button> tags', () => {
    const IconCard = loadComponent<Record<string, unknown>>(
      '../src/components/IconCard.tsx',
      'IconCard'
    );
    const html = renderToStaticMarkup(
      React.createElement(IconCard, {
        icon: '🏺',
        title: 'Artisan',
        subtitle: 'I make crafts',
        badge: 'Makers',
        isSelected: true,
        speechPrompt: 'Artisan role',
        languageCode: 'en',
        onPress: jest.fn(),
      })
    );
    assertNoNestedHtmlButtons(html);
    expect((html.match(/<button\b/gi) || []).length).toBe(2);
  });

  it('should render StatusTimeline on web without nested <button> tags', () => {
    const StatusTimeline = loadComponent<Record<string, unknown>>(
      '../src/components/StatusTimeline.tsx',
      'StatusTimeline'
    );
    const html = renderToStaticMarkup(
      React.createElement(StatusTimeline, {
        currentStatus: 'in_production',
        onStepPress: jest.fn(),
        languageCode: 'en',
      })
    );
    assertNoNestedHtmlButtons(html);
    expect((html.match(/<button\b/gi) || []).length).toBeGreaterThan(0);
  });
});
