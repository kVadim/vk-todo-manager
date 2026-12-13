import { registerDecorator, type ValidationOptions } from 'class-validator';

export function isWithinLength(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max;
}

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
