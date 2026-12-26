// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminPage,
  Button,
  ButtonLink,
  Checkbox,
  ConfirmDialog,
  DataList,
  DataRow,
  DateTime,
  Field,
  FieldGroup,
  focusFirstError,
  IconButton,
  Notice,
  PageSection,
  PasswordInput,
  publishState,
  Repeater,
  Select,
  StatusBadge,
  Switch,
  TextArea,
  TextInput,
  ToastProvider,
  Toolbar,
  useToast,
  type PublishState,
} from '@/features/admin/ui';

let root: Root;
let page: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  /* jsdom knows the element but not its modal methods. This is the part of them the kit relies on. */
  let opener: Element | null = null;
  HTMLDialogElement.prototype.showModal = function showModal() {
    opener = document.activeElement;
    this.setAttribute('open', '');
    this.querySelector<HTMLElement>('input, button')?.focus();
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    if (opener instanceof HTMLElement) opener.focus();
    this.dispatchEvent(new Event('close'));
  };
  page = document.body.appendChild(document.createElement('div'));
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (node: ReactNode): void => act(() => root.render(node));

function find<Type extends HTMLElement = HTMLElement>(selector: string): Type {
  const element = page.querySelector<Type>(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
}

/** What assistive technology reads as the name of a button. */
function nameOf(element: Element): string {
  const spoken = element.cloneNode(true) as Element;
  for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return element.getAttribute('aria-label') ?? spoken.textContent.trim();
}

function button(name: string): HTMLButtonElement {
  const match = [...page.querySelectorAll('button')].find((candidate) => nameOf(candidate) === name);
  if (!match) throw new Error(`No button named "${name}"`);
  return match;
}

const press = (element: HTMLElement): void => act(() => element.click());

function type(element: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const prototype =
    element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, text);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const describedBy = (element: HTMLElement): string =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' | ');

describe('Field', () => {
  it('ties the label, the hint and the error to the control', () => {
    show(
      <Field label="Summary" hint="Shown in the list." error="Write at least one sentence.">
        <TextInput defaultValue="" />
      </Field>,
    );
    const input = find<HTMLInputElement>('input');
    expect(input.labels?.[0]?.textContent).toBe('Summary');
    expect(describedBy(input)).toBe('Shown in the list. | Write at least one sentence.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-required')).toBe('true');
  });

  it('says which fields may stay empty', () => {
    show(
      <Field label="Alias" optional>
        <TextInput defaultValue="" />
      </Field>,
    );
    expect(find<HTMLInputElement>('input').labels?.[0]?.textContent).toBe('Alias (optional)');
    expect(find('input').hasAttribute('aria-required')).toBe(false);
  });

  it('counts, warns in words, and never cuts the text off', () => {
    const text = 'x'.repeat(14);
    show(
      <Field label="Label" count={{ used: text.length, max: 10 }}>
        <TextArea value={text} />
      </Field>,
    );
    const area = find<HTMLTextAreaElement>('textarea');
    expect(area.value).toBe(text);
    expect(area.getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(area)).toBe('14 of 10, 4 too many');
    expect(find('[role=status]').textContent).toBe('Longer than allowed');
  });

  it('keeps the error of a group away from the fields inside it', () => {
    show(
      <FieldGroup label="Colours" error="Choose two different colours.">
        <TextInput aria-label="First colour" defaultValue="#ffffff" />
      </FieldGroup>,
    );
    expect(describedBy(find('fieldset'))).toBe('Choose two different colours.');
    expect(find('input').hasAttribute('aria-invalid')).toBe(false);
  });

  it('moves the keyboard to the first field with an error', () => {
    Element.prototype.scrollIntoView = vi.fn();
    show(
      <form>
        <Field label="Title">
          <TextInput name="title" defaultValue="Ledgerly" />
        </Field>
        <Field label="Address" error="Use lowercase letters.">
          <TextInput name="slug" defaultValue="Ledgerly" />
        </Field>
      </form>,
    );
    expect(focusFirstError(find('form'))).toBe(true);
    expect(document.activeElement).toBe(find('[name=slug]'));
    expect(focusFirstError(document.createElement('form'))).toBe(false);
  });
});

describe('controls', () => {
  it('repeats the text of a growing field, so that its height follows', () => {
    const onValue = vi.fn();
    show(<TextArea aria-label="Story" value={'One\nTwo'} onValue={onValue} />);
    expect(find('textarea').parentElement?.dataset.text).toBe('One\nTwo');
    type(find<HTMLTextAreaElement>('textarea'), 'One\nTwo\nThree');
    expect(onValue).toHaveBeenCalledWith('One\nTwo\nThree');
  });

  it('gives back one of the offered values', () => {
    const onValue = vi.fn<(value: 'open' | 'closed') => void>();
    show(
      <Select
        aria-label="Status"
        value="open"
        options={[
          { value: 'open', label: 'Open' },
          { value: 'closed', label: 'Closed' },
        ]}
        onValue={onValue}
      />,
    );
    const select = find<HTMLSelectElement>('select');
    act(() => {
      select.value = 'closed';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onValue).toHaveBeenCalledWith('closed');
  });

  it('writes the state of a switch next to it', () => {
    const onValue = vi.fn();
    show(<Switch label="Count visits" hint="Totals only." checked={false} onValue={onValue} />);
    const control = find<HTMLInputElement>('[role=switch]');
    expect(control.labels?.[0]?.textContent).toBe('Count visits');
    expect(describedBy(control)).toBe('Totals only.');
    expect(page.textContent).toContain('Off');
    press(control);
    expect(onValue).toHaveBeenCalledWith(true);
  });

  it('reports a checkbox as a yes or no', () => {
    const onValue = vi.fn();
    show(<Checkbox label="Emphasise" checked={false} onValue={onValue} />);
    press(find('label'));
    expect(onValue).toHaveBeenCalledWith(true);
  });

  it('shows a password only on request and says what the button does', () => {
    show(<PasswordInput aria-label="Password" defaultValue="" />);
    expect(find<HTMLInputElement>('input').type).toBe('password');
    press(button('Show password'));
    expect(find<HTMLInputElement>('input').type).toBe('text');
    press(button('Hide password'));
    expect(find<HTMLInputElement>('input').type).toBe('password');
  });
});

describe('Button', () => {
  it('ignores presses while busy, but keeps the focus and says what is happening', () => {
    const onClick = vi.fn();
    const draw = (busy: boolean): void =>
      show(
        <Button busy={busy} busyLabel="Saving" onClick={onClick}>
          Save draft
        </Button>,
      );
    draw(false);
    const save = button('Save draft');
    save.focus();
    draw(true);
    press(save);
    expect(onClick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(save);
    expect(save.disabled).toBe(false);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(nameOf(save)).toBe('Saving');
  });

  it('does not submit a form unless told to, and never while busy', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const draw = (busy: boolean): void =>
      show(
        <form onSubmit={onSubmit}>
          <Button>Preview</Button>
          <Button type="submit" busy={busy}>
            Publish
          </Button>
        </form>,
      );
    draw(false);
    press(button('Preview'));
    expect(onSubmit).not.toHaveBeenCalled();
    press(button('Publish'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    draw(true);
    press(button('Working'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('states in words', () => {
  it.each<[PublishState, string]>([
    ['published', 'Published'],
    ['changed', 'Unpublished changes'],
    ['draft', 'Draft'],
    ['unpublished', 'Not published'],
  ])('names %s', (status, words) => {
    show(<StatusBadge status={status} />);
    expect(page.textContent).toBe(words);
  });

  it('derives the state from what is stored', () => {
    const text = { name: 'Ledgerly' };
    expect(publishState({ draft: null, published: text })).toBe('published');
    expect(publishState({ draft: text, published: text })).toBe('changed');
    expect(publishState({ draft: text, published: null })).toBe('draft');
    expect(publishState({ draft: text, published: null }, { singleton: true })).toBe('unpublished');
  });

  it('announces errors at once and everything else politely', () => {
    show(
      <>
        <Notice tone="error">Broken</Notice>
        <Notice tone="warning">Careful</Notice>
      </>,
    );
    expect(find('[role=alert]').textContent).toBe('Error: Broken');
    expect(find('[role=status]').textContent).toBe('Warning: Careful');
  });
});

describe('Repeater', () => {
  const changes = vi.fn<(items: string[]) => void>();
  let replace: (items: string[]) => void;

  function Languages({ start, min, max }: { start: string[]; min?: number; max?: number }) {
    const [items, setItems] = useState(start);
    replace = setItems;
    return (
      <Repeater
        label="Languages"
        noun="language"
        items={items}
        onChange={(next) => {
          changes(next);
          setItems(next);
        }}
        create={() => ''}
        nameOf={(item) => item}
        min={min}
        max={max}
        renderItem={(item, update, index) => (
          <TextInput aria-label={`Language ${index + 1}`} value={item} onValue={update} />
        )}
      />
    );
  }

  const values = (): string[] => [...page.querySelectorAll('input')].map((input) => input.value);
  const said = (): string => find('p[role=status]').textContent;

  beforeEach(() => changes.mockClear());

  it('adds an entry and lets the owner type at once', () => {
    show(<Languages start={['Telugu']} />);
    press(button('Add language'));
    expect(values()).toEqual(['Telugu', '']);
    const added = page.querySelectorAll('input')[1];
    expect(document.activeElement).toBe(added);
    type(added!, 'Hindi');
    expect(values()).toEqual(['Telugu', 'Hindi']);
    expect(changes).toHaveBeenLastCalledWith(['Telugu', 'Hindi']);
  });

  it('moves an entry together with its field and keeps the focus on the same button', () => {
    show(<Languages start={['Telugu', 'Hindi', 'English']} />);
    const english = page.querySelectorAll('input')[2];
    const up = button('Move English up');
    up.focus();
    press(up);
    expect(values()).toEqual(['Telugu', 'English', 'Hindi']);
    expect(page.querySelectorAll('input')[1]).toBe(english);
    expect(document.activeElement).toBe(button('Move English up'));
    expect(said()).toBe('English moved to position 2 of 3');

    press(button('Move English up'));
    expect(values()).toEqual(['English', 'Telugu', 'Hindi']);
    const first = button('Move English up');
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute('aria-disabled')).toBe('true');
    changes.mockClear();
    press(first);
    expect(changes).not.toHaveBeenCalled();
  });

  it('brings a removed entry back to its place', () => {
    show(<Languages start={['Telugu', 'Hindi', 'English']} />);
    press(button('Remove Hindi'));
    expect(values()).toEqual(['Telugu', 'English']);
    expect(said()).toBe('Hindi removed');
    expect(document.activeElement).toBe(button('Undo'));
    press(button('Undo'));
    expect(values()).toEqual(['Telugu', 'Hindi', 'English']);
    expect(document.activeElement).toBe(button('Remove Hindi'));
  });

  it('offers undo after removing the last entry, and forgets it after the next change', () => {
    show(<Languages start={['Telugu']} />);
    press(button('Remove Telugu'));
    expect(values()).toEqual([]);
    expect(button('Undo')).toBeDefined();
    press(button('Add language'));
    expect(() => button('Undo')).toThrow();
  });

  it('forgets a removed entry when the list is replaced from outside', () => {
    show(<Languages start={['Telugu', 'Hindi']} />);
    press(button('Remove Hindi'));
    act(() => replace(['Telugu', 'Hindi', 'English']));
    expect(values()).toEqual(['Telugu', 'Hindi', 'English']);
    expect(() => button('Undo')).toThrow();
  });

  it('respects the smallest and largest number of entries', () => {
    show(<Languages start={['Telugu', 'Hindi']} min={2} max={2} />);
    expect(() => button('Remove Hindi')).toThrow();
    expect(() => button('Add language')).toThrow();
    expect(page.textContent).toContain('All 2 places are used.');
  });
});

describe('lists and pages', () => {
  it('opens a row through one link and keeps its buttons apart from it', () => {
    show(
      <DataList label="Projects">
        <DataRow
          title="Ledgerly"
          href="/admin/content/project/ledgerly"
          status={<StatusBadge status="draft" />}
          meta={<DateTime value="2026-12-26T08:35:00Z" />}
          actions={<IconButton label="Move Ledgerly up" icon="up" />}
        />
        <DataRow title="Something without a page" />
      </DataList>,
    );
    expect(find('ul').getAttribute('aria-label')).toBe('Projects');
    expect(page.querySelectorAll('li')).toHaveLength(2);
    const [link, ...others] = page.querySelectorAll('a');
    expect(others).toHaveLength(0);
    expect(link?.textContent).toBe('Ledgerly');
    expect(link?.getAttribute('href')).toBe('/admin/content/project/ledgerly');
    expect(link?.contains(button('Move Ledgerly up'))).toBe(false);
    expect(find('li').textContent).toContain('Draft');
  });

  it('writes a moment for people and for software, and admits when there is none', () => {
    show(<DateTime value="2026-12-26T08:35:00Z" />);
    expect(find('time').textContent).toBe('26 Dec 2026, 14:05');
    expect(find('time').getAttribute('datetime')).toBe('2026-12-26T08:35:00.000Z');
    show(<DateTime value="never" />);
    expect(page.querySelector('time')).toBeNull();
    expect(page.textContent).toBe('Unknown time');
  });

  it('has one heading, a way back and a named group of actions', () => {
    show(
      <AdminPage title="Ledgerly" back={{ href: '/admin/content/project', label: 'Projects' }}>
        <PageSection title="Basics">Fields</PageSection>
        <Toolbar label="Project actions" status="Saved at 14:05">
          <Button>Save draft</Button>
        </Toolbar>
      </AdminPage>,
    );
    expect([...page.querySelectorAll('h1, h2')].map((heading) => heading.textContent)).toEqual([
      'Ledgerly',
      'Basics',
    ]);
    expect(find('a').textContent).toBe('Projects');
    const actions = find('[role=group]');
    expect(actions.getAttribute('aria-label')).toBe('Project actions');
    expect(actions.contains(button('Save draft'))).toBe(true);
  });

  it('says when a link opens beside the dashboard', () => {
    show(
      <ButtonLink href="/projects/ledgerly" newTab>
        View page
      </ButtonLink>,
    );
    expect(find('a').textContent).toBe('View page (opens in a new tab)');
    expect(find('a').getAttribute('target')).toBe('_blank');
    expect(find('a').getAttribute('rel')).toBe('noopener');
  });
});

describe('ConfirmDialog', () => {
  function Deleting({ onConfirm }: { onConfirm: () => Promise<void> }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Delete project</Button>
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          title="Delete Ledgerly?"
          confirmLabel="Delete for good"
          busyLabel="Deleting"
          typeToConfirm="Ledgerly"
          onConfirm={onConfirm}
        >
          <p>It disappears from the site.</p>
        </ConfirmDialog>
      </>
    );
  }

  it('needs the typed name, and Enter alone never confirms', async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    show(<Deleting onConfirm={onConfirm} />);
    const opener = button('Delete project');
    opener.focus();
    press(opener);
    const dialog = find<HTMLDialogElement>('dialog');
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(describedBy(dialog)).toBe('It disappears from the site.');
    expect(dialog.querySelector('form')).toBeNull();
    expect([...dialog.querySelectorAll('button')].map(nameOf)).toEqual(['Cancel', 'Delete for good']);

    press(button('Delete for good'));
    expect(onConfirm).not.toHaveBeenCalled();

    type(find<HTMLInputElement>('dialog input'), '  ledgerly ');
    await act(async () => button('Delete for good').click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('stays open and gives the reason when it did not work', async () => {
    show(<Deleting onConfirm={() => Promise.reject(new Error('connection string'))} />);
    press(button('Delete project'));
    type(find<HTMLInputElement>('dialog input'), 'Ledgerly');
    await act(async () => button('Delete for good').click());
    expect(find<HTMLDialogElement>('dialog').open).toBe(true);
    expect(find('dialog [role=alert]').textContent).toContain('Something went wrong');
    expect(page.textContent).not.toContain('connection string');

    press(button('Cancel'));
    press(button('Delete project'));
    expect(find<HTMLInputElement>('dialog input').value).toBe('');
    expect(page.querySelector('dialog [role=alert]')).toBeNull();
  });

  it('cannot be closed while the work is under way', async () => {
    let finish = (): void => undefined;
    show(<Deleting onConfirm={() => new Promise((resolve) => (finish = resolve))} />);
    press(button('Delete project'));
    type(find<HTMLInputElement>('dialog input'), 'Ledgerly');
    await act(async () => button('Delete for good').click());
    expect(button('Deleting').getAttribute('aria-disabled')).toBe('true');
    const cancel = new Event('cancel', { cancelable: true });
    act(() => find('dialog').dispatchEvent(cancel));
    expect(cancel.defaultPrevented).toBe(true);
    press(button('Cancel'));
    expect(find<HTMLDialogElement>('dialog').open).toBe(true);
    await act(async () => finish());
    expect(find<HTMLDialogElement>('dialog').open).toBe(false);
  });

  it('gives the focus to the page when the opener is gone', () => {
    function Row() {
      const [open, setOpen] = useState(true);
      return (
        <main id="main" tabIndex={-1}>
          <ConfirmDialog
            open={open}
            onClose={() => setOpen(false)}
            title="Delete the file?"
            confirmLabel="Delete file"
            onConfirm={() => undefined}
          >
            <p>Nobody can open it any more.</p>
          </ConfirmDialog>
        </main>
      );
    }
    show(<Row />);
    press(button('Cancel'));
    expect(document.activeElement).toBe(find('main'));
  });
});

describe('Toast', () => {
  function Sender() {
    const notify = useToast();
    return (
      <>
        <Button onClick={() => notify({ message: 'Draft saved', tone: 'success' })}>Save</Button>
        <Button onClick={() => notify({ message: 'Not saved', tone: 'error' })}>Fail</Button>
      </>
    );
  }
  const messages = (role: 'status' | 'alert'): string => find(`[role=${role}]`).textContent;

  beforeEach(() => {
    vi.useFakeTimers();
    show(
      <ToastProvider>
        <Sender />
      </ToastProvider>,
    );
  });

  it('has its regions in the page before the first message', () => {
    expect(messages('status')).toBe('');
    expect(messages('alert')).toBe('');
  });

  it('takes a success away after a while and keeps an error until it is dismissed', () => {
    press(button('Save'));
    press(button('Fail'));
    expect(messages('status')).toContain('Draft saved');
    expect(messages('alert')).toContain('Error: Not saved');
    act(() => vi.advanceTimersByTime(60_000));
    expect(messages('status')).toBe('');
    expect(messages('alert')).toContain('Not saved');
    press(button('Dismiss message'));
    expect(messages('alert')).toBe('');
  });

  it('gives the focus back to where it was when a message is dismissed', () => {
    press(button('Save'));
    act(() => button('Save').focus());
    act(() => button('Dismiss message').focus());
    press(button('Dismiss message'));
    expect(messages('status')).toBe('');
    expect(document.activeElement).toBe(button('Save'));
  });

  it('waits while somebody is reading', () => {
    press(button('Save'));
    act(() => button('Dismiss message').focus());
    act(() => vi.advanceTimersByTime(60_000));
    expect(messages('status')).toContain('Draft saved');
    act(() => button('Dismiss message').blur());
    act(() => vi.advanceTimersByTime(60_000));
    expect(messages('status')).toBe('');
  });
});
