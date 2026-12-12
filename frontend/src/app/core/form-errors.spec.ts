import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { applyServerErrors } from './form-errors';

function validationError(
  details: { field: string; message: string }[],
): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      details,
    },
  });
}

// Ошибки сервера у полей формы (spec 9.3): у отключённого поля ошибку никто
// не увидит, поэтому она уходит в общий текст.
describe('applyServerErrors', () => {
  it('puts a server error on an enabled field', () => {
    const form = new FormGroup({ title: new FormControl('') });

    const general = applyServerErrors(
      form,
      validationError([{ field: 'title', message: 'is used' }]),
    );

    expect(form.controls.title.errors).toEqual({ server: 'is used' });
    expect(general).toBeNull();
  });

  it('skips a disabled field and returns its message', () => {
    const form = new FormGroup({
      listId: new FormControl({ value: 1, disabled: true }),
    });

    const general = applyServerErrors(
      form,
      validationError([{ field: 'listId', message: 'list is wrong' }]),
    );

    expect(form.controls.listId.errors).toBeNull();
    expect(general).toBe('list is wrong');
  });
});
