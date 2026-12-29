import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BookPayload } from '../../models/book.model';

@Component({
  selector: 'app-book-form',
  imports: [FormsModule],
  templateUrl: './book-form.component.html',
  styles: [':host { display: contents; }'],
})
export class BookFormComponent {
  readonly editingId = input.required<number | null>();
  readonly formData = input.required<BookPayload>();
  readonly knownGenres = input.required<string[]>();
  readonly saving = input.required<boolean>();

  readonly formChange = output<BookPayload>();
  readonly submitForm = output<void>();
  readonly startCreate = output<void>();

  updateField(field: keyof BookPayload, value: string): void {
    this.formChange.emit({
      ...this.formData(),
      [field]: value,
    });
  }
}
