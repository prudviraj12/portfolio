'use client';
import type { ReactNode } from 'react';
import {
  ButtonLink,
  Checkbox,
  Field,
  FieldGroup,
  Repeater,
  Select,
  TextArea,
  TextInput,
  type SelectOption,
} from '../ui';
import styles from './editor.module.css';

// Subset of Zod's exported JSON Schema used by the dashboard. Linking the controls
// to the server schema keeps optionality, length hints and ordered list limits in sync.
export interface Shape {
  type?: string;
  anyOf?: Shape[];
  properties?: Record<string, Shape>;
  prefixItems?: Shape[];
  items?: Shape;
  enum?: string[];
  format?: string;
  minItems?: number;
  maxItems?: number;
  maxLength?: number;
}
export type Choices = Record<string, SelectOption[]>;
export function blank(schema: Shape): unknown {
  if (schema.anyOf) return null;
  if (schema.properties)
    return Object.fromEntries(Object.entries(schema.properties).map(([key, s]) => [key, blank(s)]));
  if (schema.prefixItems) return ['#F5F5F7', '#080808'];
  if (schema.items) return Array.from({ length: schema.minItems ?? 0 }, () => blank(schema.items!));
  if (schema.type === 'boolean') return false;
  return schema.enum?.[0] ?? '';
}
const names: Record<string, string> = {
  assetId: 'Certificate file',
  alt: 'Accessible description',
  seo: 'Search preview',
  related: 'Related skills',
  openTo: 'Opportunities',
  items: 'Skills',
  slug: 'Address',
  id: 'Identifier',
  actionHref: 'Action link',
  url: 'URL',
};
const nouns: Record<string, string> = {
  body: 'paragraph',
  related: 'related skill',
  stack: 'technology',
  flow: 'step',
  openTo: 'opportunity',
  statement: 'line',
  story: 'chapter',
  items: 'skill',
};
function title(key: string) {
  return (
    names[key] ?? key.charAt(0).toUpperCase() + key.slice(1).replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase())
  );
}
interface Props {
  schema: Shape;
  value: unknown;
  onChange: (value: unknown) => void;
  errors: Readonly<Record<string, string>>;
  choices: Choices;
  isNew: boolean;
  path?: string;
  label?: string;
}
export function Fields(props: Props): ReactNode {
  const { schema, value, onChange, errors, choices, isNew, path = '' } = props;
  const key =
    path
      .replace(/\.\d+$/, '')
      .split('.')
      .at(-1) ?? '';
  const label = props.label ?? title(key);
  const error = errors[path];
  const shape = schema.anyOf?.[0] ?? schema;
  const optional = Boolean(schema.anyOf);
  if (shape.properties) {
    const data = (value ?? {}) as Record<string, unknown>;
    const fields = Object.entries(shape.properties).map(([field, fieldSchema]) => (
      <Fields
        key={field}
        {...props}
        label={title(field)}
        schema={fieldSchema}
        path={path ? path + '.' + field : field}
        value={data[field]}
        onChange={(next) => onChange({ ...data, [field]: next })}
      />
    ));
    return path && !/\.\d+$/.test(path) ? (
      <FieldGroup label={label} error={error} className={styles.group}>
        {fields}
      </FieldGroup>
    ) : (
      <div className={styles.stack}>{fields}</div>
    );
  }
  if (shape.type === 'array') {
    const item = shape.prefixItems?.[0] ?? shape.items!;
    const noun = nouns[key] ?? label.toLowerCase().replace(/s$/, '');
    return (
      <Repeater<unknown>
        label={label}
        noun={noun}
        error={error}
        items={Array.isArray(value) ? value : []}
        create={() => blank(item)}
        min={shape.minItems ?? 0}
        max={shape.maxItems ?? Infinity}
        layout={item.properties ? 'block' : 'line'}
        onChange={onChange}
        hint={
          key === 'certificates'
            ? 'Upload in Files first. Publishing the event makes attached files public.'
            : undefined
        }
        nameOf={(v) => {
          const row = v as Record<string, unknown>;
          return String(row?.name ?? row?.title ?? row?.alt ?? '');
        }}
        renderItem={(v, update, index) => (
          <Fields
            {...props}
            schema={item}
            value={v}
            path={path + '.' + index}
            onChange={update}
            label={title(noun) + ' ' + (index + 1)}
          />
        )}
      />
    );
  }
  if (shape.type === 'boolean') return <Checkbox label={label} checked={value === true} onValue={onChange} />;
  const text = String(value ?? '');
  const change = (v: string) =>
    onChange(v === '' && optional ? null : shape.type === 'integer' && v ? Number(v) : v);
  const options = shape.enum?.map((v) => ({ label: title(v), value: v })) ?? choices[key];
  const count = shape.maxLength && shape.maxLength >= 40 ? { used: text.length, max: shape.maxLength } : null;
  const hint =
    key === 'slug'
      ? 'Lowercase letters, digits and hyphens. The address stays fixed once saved.'
      : key === 'graduationDate'
        ? 'The countdown starts when you publish an exact date.'
        : path === 'repository.url'
          ? 'Verify public access while signed out before linking.'
          : undefined;
  return (
    <Field label={label} error={error} optional={optional} hint={hint} {...(count ? { count } : {})}>
      {options ? (
        <Select
          value={text}
          onValue={change}
          options={[
            { label: optional ? 'None' : 'Choose…', value: '' },
            ...options,
            ...(text && !options.some((o) => o.value === text)
              ? [{ label: text + ' (missing)', value: text }]
              : []),
          ]}
        />
      ) : (shape.maxLength ?? 0) > 80 && !shape.format ? (
        <TextArea value={text} onValue={change} rows={(shape.maxLength ?? 0) > 160 ? 3 : 2} />
      ) : (
        <TextInput
          value={text}
          onValue={change}
          readOnly={key === 'slug' && !isNew}
          type={
            key === 'colours'
              ? 'color'
              : shape.format === 'date'
                ? 'date'
                : shape.type === 'integer'
                  ? 'number'
                  : 'text'
          }
        />
      )}
      {key === 'assetId' && text && (
        <ButtonLink href={'/api/assets/' + encodeURIComponent(text)} newTab>
          View file
        </ButtonLink>
      )}
    </Field>
  );
}
