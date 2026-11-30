import { plainToInstance, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

// Переменные окружения, которые бэкенд проверяет при старте (spec 11).
// Пока только нужные в F0; переменные входа добавятся в F1.
export class EnvironmentVariables {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  // Адрес фронтенда: сюда бэкенд вернёт пользователя после входа (F1),
  // с ним сверяется Origin при подключении WebSocket (F5).
  @IsUrl({ require_tld: false })
  FRONTEND_URL: string;

  // Путь к базе SQLite, например file:./dev.db.
  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;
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
