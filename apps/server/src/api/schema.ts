/**
 * The subset of JSON Schema the API declares for its requests and responses. The same
 * objects validate requests at runtime and are published verbatim in the OpenAPI document.
 */
export interface Schema {
  readonly type?: 'object' | 'array' | 'string' | 'integer' | 'number' | 'boolean';
  readonly nullable?: boolean;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly items?: Schema;
  readonly enum?: readonly string[];
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly description?: string;
  readonly writeOnly?: boolean;
}

export const text = (maxLength = 512, minLength = 1): Schema => ({
  type: 'string',
  minLength,
  maxLength,
});
export const secret = (maxLength = 512): Schema => ({ ...text(maxLength), writeOnly: true });
export const flag: Schema = { type: 'boolean' };
export const count = (minimum = 0, maximum = Number.MAX_SAFE_INTEGER): Schema => ({
  type: 'integer',
  minimum,
  maximum,
});
export const oneOf = (...values: string[]): Schema => ({ type: 'string', enum: values });
export const list = (items: Schema, maxItems = 1_000, minItems = 0): Schema => ({
  type: 'array',
  items,
  maxItems,
  minItems,
});
export const nullable = (schema: Schema): Schema => ({ ...schema, nullable: true });
/** A closed object: unknown properties are rejected. Keys ending in `?` are optional. */
export function object(shape: Readonly<Record<string, Schema>>): Schema {
  const properties: Record<string, Schema> = {};
  const required: string[] = [];
  for (const [key, schema] of Object.entries(shape)) {
    const name = key.endsWith('?') ? key.slice(0, -1) : key;
    properties[name] = schema;
    if (name === key) required.push(name);
  }
  return { type: 'object', properties, required, additionalProperties: false };
}
/** An object whose properties are validated by the service that receives it. */
export const freeform: Schema = { type: 'object', additionalProperties: true };

/** Returns the first problem, as `path: reason`, or null. Values are never echoed. */
export function validate(schema: Schema, value: unknown, path = 'body'): string | null {
  if (value === null) return schema.nullable ? null : `${path}: must not be null`;
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') return `${path}: must be a string`;
      if (schema.minLength !== undefined && value.length < schema.minLength)
        return `${path}: is too short`;
      if (schema.maxLength !== undefined && value.length > schema.maxLength)
        return `${path}: is too long`;
      if (schema.enum && !schema.enum.includes(value)) return `${path}: is not an allowed value`;
      return null;
    case 'integer':
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${path}: must be a number`;
      if (schema.type === 'integer' && !Number.isSafeInteger(value))
        return `${path}: must be an integer`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${path}: is too small`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${path}: is too large`;
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path}: must be a boolean`;
    case 'array': {
      if (!Array.isArray(value)) return `${path}: must be an array`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems)
        return `${path}: has too many items`;
      if (schema.minItems !== undefined && value.length < schema.minItems)
        return `${path}: has too few items`;
      if (!schema.items) return null;
      for (const [index, item] of value.entries()) {
        const problem = validate(schema.items, item, `${path}[${index}]`);
        if (problem) return problem;
      }
      return null;
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) return `${path}: must be an object`;
      const record = value as Record<string, unknown>;
      for (const key of schema.required ?? [])
        if (record[key] === undefined) return `${path}.${key}: is required`;
      for (const [key, item] of Object.entries(record)) {
        const property = schema.properties?.[key];
        if (!property) {
          if (schema.additionalProperties === false) return `${path}: has an unknown property`;
          continue;
        }
        const problem = validate(property, item, `${path}.${key}`);
        if (problem) return problem;
      }
      return null;
    }
    default:
      return null;
  }
}
