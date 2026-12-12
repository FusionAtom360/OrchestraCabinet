import { contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#DAAA00', '#DAAA00')).toBeCloseTo(1, 5);
  });

  it('is symmetric and accepts lower-case and short hex', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#0c2340', '#ffffff')).toBeCloseTo(
      contrastRatio('#FFFFFF', '#0C2340'),
      10,
    );
  });

  it('shows brand navy passes AA on white and brand gold fails it', () => {
    expect(contrastRatio('#0C2340', '#FFFFFF')).toBeGreaterThan(4.5);
    expect(contrastRatio('#DAAA00', '#FFFFFF')).toBeLessThan(3);
  });

  it('shows brand gold passes AA on navy', () => {
    expect(contrastRatio('#DAAA00', '#0C2340')).toBeGreaterThan(4.5);
  });

  it('rejects a value that is not a hex colour', () => {
    expect(() => contrastRatio('navy', '#FFFFFF')).toThrow(/hex/i);
  });
});
