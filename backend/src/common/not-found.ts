import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

// Код Prisma «запись для update или delete не найдена».
export const RECORD_NOT_FOUND = 'P2025';
// Код Prisma «внешний ключ ссылается на несуществующую запись».
export const FOREIGN_KEY_FAILED = 'P2003';

// update и delete с where: { id, userId } бросают P2025, если записи нет
// или она чужая. Превращаем это в 404: чужой ресурс неотличим от
// несуществующего (spec 7.1). codes — какие коды Prisma считать «не
// найдено»; create передаёт P2003: родителя удалили между проверкой и
// вставкой.
export async function orNotFound<T>(
  query: Promise<T>,
  message: string,
  codes: readonly string[] = [RECORD_NOT_FOUND],
): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      codes.includes(error.code)
    ) {
      throw new NotFoundException(message);
    }

    throw error;
  }
}
