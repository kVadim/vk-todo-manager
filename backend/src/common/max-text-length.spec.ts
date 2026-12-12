import { validate } from 'class-validator';
import { MaxTextLength, isWithinLength } from './max-text-length.js';

class Sample {
  @MaxTextLength(4)
  value: unknown;
}

const errorsFor = async (value: unknown): Promise<string[]> => {
  const sample = new Sample();
  sample.value = value;
  const errors = await validate(sample);

  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
};

// Длина по String.length, как у Validators.maxLength на фронтенде (spec 5).
describe('MaxTextLength', () => {
  it('accepts a string up to the limit', () => {
    expect(isWithinLength('', 4)).toBe(true);
    expect(isWithinLength('abcd', 4)).toBe(true);
  });

  it('counts an emoji as two UTF-16 units', () => {
    expect(isWithinLength('😀😀', 4)).toBe(true);
    expect(isWithinLength('😀😀a', 4)).toBe(false);
  });

  it.each([5, null, undefined, ['abc'], {}])(
    'rejects the non-string value %s',
    (value) => {
      expect(isWithinLength(value, 4)).toBe(false);
    },
  );

  it('reports the same message as @MaxLength', async () => {
    expect(await errorsFor('abcde')).toEqual([
      'value must be shorter than or equal to 4 characters',
    ]);
    expect(await errorsFor('abcd')).toEqual([]);
  });
});
