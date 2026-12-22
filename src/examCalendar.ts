export const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function dateKey(date: Date): string {
  return [date.getFullYear().toString().padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

export function dateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 'Choose date'
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function monthLayout(date: Date) {
  const first = new Date(date);
  first.setDate(1);
  const last = new Date(first);
  last.setMonth(first.getMonth() + 1, 0);
  return { offset: (first.getDay() + 6) % 7, count: last.getDate() };
}

export interface BindExamCalendarOptions {
  initialDate?: string;
  onApply?: (selectedDate: string) => void | Promise<void>;
}

export function bindExamCalendar(root: HTMLElement, options: BindExamCalendarOptions = {}) {
  const field = root.querySelector<HTMLButtonElement>('#ws-goal-date');
  const dialog = root.querySelector<HTMLDialogElement>('#ws-date-dialog');
  if (!dialog) return;
  if (!field && !options.onApply) return;

  const month = dialog.querySelector<HTMLElement>('[data-month]')!;
  const grid = dialog.querySelector<HTMLElement>('[data-days]')!;
  const summary = dialog.querySelector<HTMLElement>('[data-selected]')!;
  const apply = dialog.querySelector<HTMLButtonElement>('[data-apply]')!;
  let cursor = new Date();
  let selected = '';

  function draw(focusDay = false) {
    const { offset, count } = monthLayout(cursor);
    const today = dateKey(new Date());
    month.textContent = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    summary.textContent = dateLabel(selected);
    const date = new Date(cursor);
    grid.innerHTML = Array.from({ length: count }, (_, i) => {
      date.setDate(i + 1);
      const key = dateKey(date);
      return `<button type="button" data-day="${key}" aria-label="${dateLabel(key)}"
        aria-pressed="${key === selected}" ${key === today ? 'aria-current="date"' : ''}
        tabindex="${i + 1 === cursor.getDate() ? 0 : -1}" ${i === 0 ? `style="grid-column:${offset + 1}"` : ''}>${i + 1}</button>`;
    }).join('');
    if (focusDay) grid.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }

  function moveMonth(delta: number, focusDay = false) {
    const next = new Date(cursor);
    next.setMonth(next.getMonth() + delta, 1);
    if (next.getFullYear() < 1 || next.getFullYear() > 9999) return;
    next.setDate(Math.min(cursor.getDate(), monthLayout(next).count));
    cursor = next;
    draw(focusDay);
  }

  root.querySelectorAll('[data-change-exam-date]').forEach(trigger => {
    trigger.addEventListener('click', () => {
      const baseValue = field?.value || options.initialDate || '';
      cursor = new Date(`${baseValue}T00:00:00`);
      if (Number.isNaN(cursor.getTime())) cursor = new Date();
      selected = dateKey(cursor);
      dialog.showModal();
      draw(true);
    });
  });
  dialog.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button => {
    button.addEventListener('click', () => moveMonth(Number(button.dataset.step)));
  });
  grid.addEventListener('keydown', event => {
    const offset = (cursor.getDay() + 6) % 7;
    const steps: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -offset, End: 6 - offset,
    };
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      moveMonth((event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1), true);
    } else if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      const next = new Date(cursor);
      next.setDate(next.getDate() + steps[event.key]);
      if (next.getFullYear() < 1 || next.getFullYear() > 9999) return;
      cursor = next;
      draw(true);
    }
  });
  grid.addEventListener('click', event => {
    const day = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-day]')?.dataset.day;
    if (!day) return;
    selected = day;
    cursor = new Date(`${day}T00:00:00`);
    draw(true);
  });
  dialog.querySelector('[data-today]')?.addEventListener('click', () => {
    cursor = new Date();
    selected = dateKey(cursor);
    draw(true);
  });
  dialog.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());
  apply.addEventListener('click', () => {
    dialog.close();
    if (field) {
      field.value = selected;
      field.querySelector('span')!.textContent = dateLabel(selected);
      field.scrollIntoView({ block: 'center' });
      field.focus({ preventScroll: true });
    }
    if (options.onApply) {
      void options.onApply(selected);
    }
  });
}
