// Формат ошибки API (spec 7.2). В шаге 14 эти типы переедут в shared/,
// чтобы фронтенд пользовался теми же.

// Коды из spec 7.2. Для редких статусов вне таблицы (например, 413)
// filter отдаёт имя статуса, поэтому тип допускает и другие строки.
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

// Ошибка одного поля: фронтенд показывает её под этим полем формы.
export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiError {
  statusCode: number;
  error: ApiErrorCode | (string & {});
  message: string;
  // Только у ошибок валидации.
  details?: ApiErrorDetail[];
}
