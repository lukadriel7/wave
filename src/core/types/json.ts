/**
 * A JSON primitive value.
 */
export type JsonPrimitive = string | number | boolean | null;

/**
 * Any value representable in JSON.
 */
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];

/**
 * A JSON object with string keys.
 */
export interface JsonObject {
  readonly [key: string]: JsonValue;
}
