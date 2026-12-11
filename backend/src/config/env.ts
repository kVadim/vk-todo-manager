import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

// Адрес вида http://localhost:4200/...: без проверки домена верхнего уровня,
// но обязательно с протоколом http или https.
const URL_OPTIONS = {
  require_tld: false,
  require_protocol: true,
  protocols: ['http', 'https'],
};

// Переменные окружения, которые бэкенд проверяет при старте (spec 11).
export class EnvironmentVariables {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  // Адрес фронтенда: сюда бэкенд вернёт пользователя после входа, с ним
  // сверяется Origin изменяющих запросов (spec 7.1) и WebSocket (F5).
  @IsUrl(URL_OPTIONS)
  FRONTEND_URL: string;

  // Путь к базе SQLite, например file:./dev.db.
  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  // Подписывает cookie сессии и cookie состояния входа (spec 6).
  @IsString()
  @MinLength(32)
  JWT_SECRET: string;

  // OAuth-клиент Google (spec 6, 11).
  @IsString()
  @IsNotEmpty()
  GOOGLE_CLIENT_ID: string;

  @IsString()
  @IsNotEmpty()
  GOOGLE_CLIENT_SECRET: string;

  @IsUrl(URL_OPTIONS)
  GOOGLE_CALLBACK_URL: string;

  // OAuth App на GitHub (spec 6, 11).
  @IsString()
  @IsNotEmpty()
  GITHUB_CLIENT_ID: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_CLIENT_SECRET: string;

  @IsUrl(URL_OPTIONS)
  GITHUB_CALLBACK_URL: string;

  // true включает POST /api/auth/test-login, но только не в production.
  // Сам флаг читает test-login.condition.ts, здесь — только проверка значения.
  @IsOptional()
  @IsIn(['true', 'false'])
  AUTH_TEST_LOGIN?: string;

  // production включает флаг Secure у cookie и выключает тестовый вход.
  // Список закрыт: опечатка вроде prod иначе оставила бы тестовый вход
  // включённым.
  @IsOptional()
  @IsIn(['development', 'test', 'production'])
  NODE_ENV?: string;
}

// Проверка для ConfigModule: если переменных не хватает или они неверны,
// приложение не стартует и печатает, что именно не так.
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(env);

  if (errors.length > 0) {
    const lines = errors.map((error) => {
      const problems = Object.values(error.constraints ?? {}).join(', ');
      return `- ${error.property}: ${problems}`;
    });
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }

  return env;
}
