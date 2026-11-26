import { formatIntelligentTranscript, CRAFT_TERMS } from '../src/services/voiceTextFormatter';

describe('Intelligent Voice-to-Text Formatting Engine', () => {
  it('formats raw English speech with proper capitalization and terminal full stop', () => {
    const raw = 'this is a handmade terracotta pot made with natural river clay';
    const formatted = formatIntelligentTranscript(raw, 'en');
    expect(formatted).toContain('Terracotta');
    expect(formatted.endsWith('.')).toBe(true);
    expect(formatted.charAt(0)).toBe('T');
  });

  it('adds commas before connecting clauses when joining multiple phrases in English', () => {
    const raw = 'this dhokra bell metal figurine was cast using lost wax technique and it took four days to finish';
    const formatted = formatIntelligentTranscript(raw, 'en');
    expect(formatted).toContain('Dhokra');
    expect(formatted).toContain(',');
    expect(formatted.endsWith('.')).toBe(true);
  });

  it('formats Hindi speech with authentic craft terms and danda (।)', () => {
    const raw = 'यह शुद्ध तसर रेशम पर प्राकृतिक रंगों से बनाई गई मधुबनी पेंटिंग है';
    const formatted = formatIntelligentTranscript(raw, 'hi');
    expect(formatted).toContain('है।');
    expect(formatted.endsWith('।')).toBe(true);
  });

  it('formats Tamil speech with terminal full stops and preserves Tamil craft context', () => {
    const raw = 'இது தூய பட்டு மற்றும் இயற்கை வண்ணங்களால் நெய்யப்பட்ட காஞ்சிபுரம் பட்டு சேலை ஆகும்';
    const formatted = formatIntelligentTranscript(raw, 'ta');
    expect(formatted).toContain('ஆகும்.');
    expect(formatted.endsWith('.')).toBe(true);
  });

  it('preserves dimensions, numbers and weights without corruption', () => {
    const raw = 'the dimensions are 25x15x10 cm and the total weight is 1.5 kg';
    const formatted = formatIntelligentTranscript(raw, 'en');
    expect(formatted).toContain('25x15x10 cm');
    expect(formatted).toContain('1.5 kg');
  });

  it('preserves all master craft vocabulary list', () => {
    expect(CRAFT_TERMS).toContain('Terracotta');
    expect(CRAFT_TERMS).toContain('Dhokra');
    expect(CRAFT_TERMS).toContain('Kalamkari');
    expect(CRAFT_TERMS).toContain('Channapatna');
    expect(CRAFT_TERMS).toContain('Madhubani');
  });
});
