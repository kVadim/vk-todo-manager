import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

// Код Prisma «запись для update или delete не найдена».
const RECORD_NOT_FOUND = 'P2025';

// update и delete с where: { id, userId } бросают P2025, если записи нет
// или она чужая. Превращаем это в 404: чужой ресурс неотличим от
// несуществующего (spec 7.1).
export async function orNotFound<T>(
  query: Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === RECORD_NOT_FOUND
    ) {
      throw new NotFoundException(message);
    }

    throw error;
  }
}
