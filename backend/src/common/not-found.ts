import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

export const RECORD_NOT_FOUND = 'P2025';
export const FOREIGN_KEY_FAILED = 'P2003';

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
