import { registerDecorator, type ValidationOptions } from 'class-validator';

// Длина по String.length (единицы UTF-16), как у Validators.maxLength в
// форме фронтенда. @MaxLength из class-validator считает эмодзи одним
// символом, и через API можно было сохранить текст, который форма потом
// не пропустит (spec 5).
export function isWithinLength(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max;
}

// Замена @MaxLength с тем же текстом ошибки.
export function MaxTextLength(
  max: number,
  options?: ValidationOptions,
): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'maxTextLength',
      target: target.constructor,
      propertyName: String(propertyName),
      constraints: [max],
      options: {
        message:
          '$property must be shorter than or equal to $constraint1 characters',
        ...options,
      },
      validator: {
        validate: (value: unknown) => isWithinLength(value, max),
      },
    });
  };
}
