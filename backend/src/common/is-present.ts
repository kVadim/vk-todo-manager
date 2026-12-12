// Условие для @ValidateIf(isPresent): поле можно не передавать, но null
// проверяется и не проходит. @IsOptional() пропустил бы null без проверок,
// и вместо 400 была бы ошибка базы (spec 7.3).
export function isPresent(_object: object, value: unknown): boolean {
  return value !== undefined;
}
